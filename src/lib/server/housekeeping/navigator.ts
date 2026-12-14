import { sql } from 'kysely';
import { db } from '../database';

/**
 * Housekeeping → Navigator: what the in-game navigator shows.
 *
 * - Room categories (`navigator_flatcats`), the ones players file their rooms under. `caption_save` is the key the
 *   client keeps each player's list mode under, so it is made once from the caption and never changed.
 * - Featured lists (`navigator_publiccats`), each a list of rooms (`navigator_publics`).
 *
 * The emulator reads these tables at start and on a navigator reload, which the page asks for after every change; a
 * room itself is never touched. A category with rooms in it, or a list with rooms in it, is never deleted, in the same
 * statement as the check, so a room that moves in meanwhile keeps its category.
 */

export const LIMITS = { caption: 100, captionSave: 32, listName: 32, maxUsers: 500, rank: 255, order: 9999 } as const;

export interface Category {
	id: number;
	caption: string;
	key: string;
	minRank: number;
	canTrade: boolean;
	maxUsers: number;
	official: boolean;
	thumbnails: boolean;
	order: number;
	rooms: number;
}

export interface FeaturedList {
	id: number;
	name: string;
	visible: boolean;
	order: number;
	rooms: { id: number; name: string | null; visible: boolean }[];
}

export const navigatorOverview = async () => {
	const [categories, orphans, lists, featured] = await Promise.all([
		sql<{ id: number; caption: string; caption_save: string; min_rank: number; can_trade: string; max_user_count: number; public: string; list_type: number; order_num: number; rooms: number }>`
			SELECT c.id, c.caption, c.caption_save, c.min_rank, c.can_trade, c.max_user_count, c.public, c.list_type, c.order_num,
				(SELECT COUNT(*) FROM rooms r WHERE r.category = c.id) AS rooms
			FROM navigator_flatcats c ORDER BY c.order_num, c.id`.execute(db()),
		sql<{ category: number; rooms: number }>`
			SELECT r.category, COUNT(*) AS rooms FROM rooms r LEFT JOIN navigator_flatcats c ON c.id = r.category
			WHERE c.id IS NULL GROUP BY r.category ORDER BY r.category`.execute(db()),
		sql<{ id: number; name: string; visible: string; order_num: number }>`SELECT id, name, visible, order_num FROM navigator_publiccats ORDER BY order_num, id`.execute(db()),
		sql<{ list: number; room_id: number; visible: string; name: string | null }>`
			SELECT p.public_cat_id AS list, p.room_id, p.visible, r.name FROM navigator_publics p LEFT JOIN rooms r ON r.id = p.room_id
			ORDER BY p.public_cat_id, p.room_id`.execute(db())
	]);
	return {
		categories: categories.rows.map(
			(c): Category => ({
				id: Number(c.id),
				caption: c.caption,
				key: c.caption_save,
				minRank: Number(c.min_rank),
				canTrade: String(c.can_trade) === '1',
				maxUsers: Number(c.max_user_count),
				official: String(c.public) === '1',
				thumbnails: Number(c.list_type) === 1,
				order: Number(c.order_num),
				rooms: Number(c.rooms)
			})
		),
		/** Rooms filed under a category that no longer exists: the navigator hides them. */
		orphans: orphans.rows.map((o) => ({ category: Number(o.category), rooms: Number(o.rooms) })),
		lists: lists.rows.map(
			(l): FeaturedList => ({
				id: Number(l.id),
				name: l.name,
				visible: String(l.visible) === '1',
				order: Number(l.order_num),
				rooms: featured.rows
					.filter((r) => Number(r.list) === Number(l.id))
					.map((r) => ({ id: Number(r.room_id), name: r.name, visible: String(r.visible) === '1' }))
			})
		)
	};
};

const flag = (form: FormData, name: string) => ['on', '1', 'true'].includes(String(form.get(name) ?? ''));
const int = (form: FormData, name: string, min: number, max: number) => {
	const value = Number(String(form.get(name) ?? '').trim());
	return Number.isInteger(value) && value >= min && value <= max ? value : null;
};

/** The key a new category is saved under: its caption in lower case, letters, digits and _ only. */
export const captionKey = (caption: string) =>
	caption
		.normalize('NFKD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '_')
		.replace(/^_+|_+$/g, '')
		.slice(0, LIMITS.captionSave) || 'category';

export type CategoryInput = Omit<Category, 'id' | 'key' | 'rooms'>;

/** Checks a category form; the category, or what is wrong with it (a text for staff). */
export const readCategory = (form: FormData): CategoryInput | string => {
	const caption = String(form.get('caption') ?? '').trim().normalize('NFC');
	const minRank = int(form, 'min_rank', 0, LIMITS.rank);
	const maxUsers = int(form, 'max_users', 1, LIMITS.maxUsers);
	const order = int(form, 'order', -LIMITS.order, LIMITS.order);
	if (caption.length < 1 || caption.length > LIMITS.caption) return 'A caption has 1 to 100 characters.';
	if (minRank === null) return 'The lowest rank is a number from 0 to 255.';
	if (maxUsers === null) return 'A room in this category holds 1 to 500 players.';
	if (order === null) return 'The order is a whole number.';
	return { caption, minRank, maxUsers, order, canTrade: flag(form, 'can_trade'), official: flag(form, 'official'), thumbnails: flag(form, 'thumbnails') };
};

/** Saves a category: a new one (id null) gets a key from its caption, one that differs from every other key. */
export const saveCategory = async (id: number | null, c: CategoryInput): Promise<number | null> => {
	const values = { caption: c.caption, min_rank: c.minRank, can_trade: c.canTrade ? '1' : '0', max_user_count: c.maxUsers, public: c.official ? '1' : '0', list_type: c.thumbnails ? 1 : 0, order_num: c.order } as const;
	if (id !== null) {
		const result = await db().updateTable('navigator_flatcats').set(values).where('id', '=', id).executeTakeFirst();
		if (Number(result.numUpdatedRows) > 0) return id;
		const found = await db().selectFrom('navigator_flatcats').select('id').where('id', '=', id).executeTakeFirst();
		return found ? id : null;
	}
	const base = captionKey(c.caption);
	const taken = new Set((await db().selectFrom('navigator_flatcats').select('caption_save').where('caption_save', 'like', `${base}%`).execute()).map((r) => r.caption_save));
	let key = base;
	for (let n = 2; taken.has(key); n++) key = `${base.slice(0, LIMITS.captionSave - String(n).length - 1)}_${n}`;
	const result = await db()
		.insertInto('navigator_flatcats')
		.values({ ...values, caption_save: key })
		.executeTakeFirst();
	return Number(result.insertId);
};

export const deleteCategory = async (id: number): Promise<'ok' | 'missing' | 'inUse'> => {
	const result = await sql`DELETE FROM navigator_flatcats WHERE id = ${id} AND NOT EXISTS (SELECT 1 FROM rooms WHERE category = ${id})`.execute(db());
	if (Number(result.numAffectedRows ?? 0) > 0) return 'ok';
	const found = await db().selectFrom('navigator_flatcats').select('id').where('id', '=', id).executeTakeFirst();
	return found ? 'inUse' : 'missing';
};

export const readList = (form: FormData): { name: string; visible: boolean; order: number } | string => {
	const name = String(form.get('name') ?? '').trim().normalize('NFC');
	const order = int(form, 'order', -LIMITS.order, LIMITS.order);
	if (name.length < 1 || name.length > LIMITS.listName) return 'A list name has 1 to 32 characters.';
	if (order === null) return 'The order is a whole number.';
	return { name, visible: flag(form, 'visible'), order };
};

export const saveList = async (id: number | null, list: { name: string; visible: boolean; order: number }): Promise<number | null> => {
	const values = { name: list.name, visible: list.visible ? '1' : '0', order_num: list.order } as const;
	if (id === null) return Number((await db().insertInto('navigator_publiccats').values(values).executeTakeFirst()).insertId);
	await db().updateTable('navigator_publiccats').set(values).where('id', '=', id).execute();
	return (await db().selectFrom('navigator_publiccats').select('id').where('id', '=', id).executeTakeFirst()) ? id : null;
};

export const deleteList = async (id: number): Promise<'ok' | 'missing' | 'notEmpty'> => {
	const result = await sql`DELETE FROM navigator_publiccats WHERE id = ${id} AND NOT EXISTS (SELECT 1 FROM navigator_publics WHERE public_cat_id = ${id})`.execute(db());
	if (Number(result.numAffectedRows ?? 0) > 0) return 'ok';
	return (await db().selectFrom('navigator_publiccats').select('id').where('id', '=', id).executeTakeFirst()) ? 'notEmpty' : 'missing';
};

export const addListRoom = async (listId: number, roomId: number): Promise<'ok' | 'noList' | 'noRoom' | 'duplicate'> => {
	const [list, room, dup] = await Promise.all([
		db().selectFrom('navigator_publiccats').select('id').where('id', '=', listId).executeTakeFirst(),
		sql<{ id: number }>`SELECT id FROM rooms WHERE id = ${roomId}`.execute(db()).then((r) => r.rows[0]),
		db().selectFrom('navigator_publics').select('room_id').where('public_cat_id', '=', listId).where('room_id', '=', roomId).executeTakeFirst()
	]);
	if (!list) return 'noList';
	if (!room) return 'noRoom';
	if (dup) return 'duplicate';
	await db().insertInto('navigator_publics').values({ public_cat_id: listId, room_id: roomId, visible: '1' }).execute();
	return 'ok';
};

export const setListRoomVisible = async (listId: number, roomId: number, visible: boolean): Promise<boolean> => {
	await db()
		.updateTable('navigator_publics')
		.set({ visible: visible ? '1' : '0' })
		.where('public_cat_id', '=', listId)
		.where('room_id', '=', roomId)
		.execute();
	return !!(await db().selectFrom('navigator_publics').select('room_id').where('public_cat_id', '=', listId).where('room_id', '=', roomId).executeTakeFirst());
};

export const removeListRoom = async (listId: number, roomId: number): Promise<boolean> =>
	Number((await db().deleteFrom('navigator_publics').where('public_cat_id', '=', listId).where('room_id', '=', roomId).executeTakeFirst()).numDeletedRows) > 0;
