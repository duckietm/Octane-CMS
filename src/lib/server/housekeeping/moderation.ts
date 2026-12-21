import { sql } from 'kysely';
import { db, now } from '../database';
import { storedUserName } from '../userNames';

/**
 * Housekeeping moderation: the ban list, room and private chat logs, the command log and camera photos. Everything
 * here reads Polaris' own tables; lifting a ban goes through the same path as the player page.
 */
export const PER_PAGE = 50;

const escapeLike = (value: string) => value.replace(/[\\%_]/g, (char) => `\\${char}`);

export const pageOf = (value: string | null) => Math.max(1, Math.min(100_000, Number.parseInt(value ?? '1', 10) || 1));

/** A player's id by name, typed in any case (storedUserName), or null. */
const userIdByName = async (name: string) =>
	name ? ((await db().selectFrom('users').select('id').where('username', '=', await storedUserName(name.slice(0, 50))).executeTakeFirst())?.id ?? -1) : null;

/** "2026-11-30T14:00" from an <input type="datetime-local"> to a unix time, or null. */
export const unixFrom = (value: string | null): number | null => {
	if (!value) return null;
	const time = new Date(value).getTime();
	return Number.isNaN(time) ? null : Math.floor(time / 1000);
};

// ---------------------------------------------------------------- bans

export type BanFilter = 'active' | 'expired' | 'all';

export const banList = async (filter: BanFilter, search: string, page: number) => {
	let query = db().selectFrom('bans as b').leftJoin('users as u', 'u.id', 'b.user_id').leftJoin('users as s', 's.id', 'b.user_staff_id');

	if (filter === 'active') query = query.where('b.ban_expire', '>', now());
	if (filter === 'expired') query = query.where('b.ban_expire', '<=', now());
	if (search) {
		const like = `${escapeLike(search)}%`;
		query = query.where((eb) => eb.or([eb('u.username', 'like', like), eb('b.ip', 'like', like), eb('b.ban_reason', 'like', `%${escapeLike(search)}%`)]));
	}

	const rows = await query
		.select(['b.id', 'b.user_id', 'u.username', 'u.rank', 'b.ip', 'b.type', 'b.ban_reason', 'b.timestamp', 'b.ban_expire', 's.username as staff'])
		.orderBy('b.id', 'desc')
		.limit(PER_PAGE + 1)
		.offset((page - 1) * PER_PAGE)
		.execute();

	return { rows: rows.slice(0, PER_PAGE).map((row) => ({ ...row, active: row.ban_expire > now() })), more: rows.length > PER_PAGE };
};

export const banById = (id: number) => db().selectFrom('bans').select(['id', 'user_id', 'ban_expire']).where('id', '=', id).executeTakeFirst();

/** Ends one ban row now (used after the player's bans were lifted, for a row the emulator does not know, such as an IP ban). */
export const endBanRow = (id: number) => db().updateTable('bans').set({ ban_expire: now() }).where('id', '=', id).where('ban_expire', '>', now()).execute();

// ---------------------------------------------------------------- chat logs

export interface ChatFilter {
	player: string;
	room: number | null;
	text: string;
	from: number | null;
	to: number | null;
}

export const readChatFilter = (url: URL): ChatFilter => ({
	player: (url.searchParams.get('player') ?? '').trim().slice(0, 50),
	room: Number.parseInt(url.searchParams.get('room') ?? '', 10) || null,
	text: (url.searchParams.get('text') ?? '').trim().slice(0, 100),
	from: unixFrom(url.searchParams.get('from')),
	to: unixFrom(url.searchParams.get('to'))
});

export const roomChat = async (filter: ChatFilter, page: number) => {
	const playerId = await userIdByName(filter.player);
	// user_to_id 0 is "said to the room" (Polaris' system user has id 0, so it is not joined).
	let query = db()
		.selectFrom('chatlogs_room as c')
		.leftJoin('users as f', 'f.id', 'c.user_from_id')
		.leftJoin('users as t', (join) => join.onRef('t.id', '=', 'c.user_to_id').on('c.user_to_id', '>', 0));

	if (playerId !== null) query = query.where((eb) => eb.or([eb('c.user_from_id', '=', playerId), eb('c.user_to_id', '=', playerId)]));
	if (filter.room) query = query.where('c.room_id', '=', filter.room);
	if (filter.text) query = query.where('c.message', 'like', `%${escapeLike(filter.text)}%`);
	if (filter.from !== null) query = query.where('c.timestamp', '>=', filter.from);
	if (filter.to !== null) query = query.where('c.timestamp', '<=', filter.to);

	const rows = await query
		.select(['c.id', 'c.room_id', 'c.message', 'c.timestamp', 'f.username as from_name', 't.username as to_name', sql<string | null>`(SELECT name FROM rooms WHERE rooms.id = c.room_id)`.as('room_name')])
		.orderBy('c.id', 'desc')
		.limit(PER_PAGE + 1)
		.offset((page - 1) * PER_PAGE)
		.execute();

	return { rows: rows.slice(0, PER_PAGE), more: rows.length > PER_PAGE };
};

/**
 * Private messages; only with a player name (a conversation, not a browse through everyone's messages). With
 * `belowRank`, only conversations in which both players have a lower rank: staff do not read the messages of their
 * peers or of the ranks above them (null: the owner, who reads all).
 */
export const privateChat = async (filter: ChatFilter, page: number, belowRank: number | null = null) => {
	const player = filter.player ? await db().selectFrom('users').select(['id', 'rank']).where('username', '=', await storedUserName(filter.player)).executeTakeFirst() : undefined;

	if (!filter.player) return { rows: [], more: false, needsPlayer: true, higherRank: false };
	if (!player) return { rows: [], more: false, needsPlayer: false, higherRank: false };
	if (belowRank !== null && player.rank >= belowRank) return { rows: [], more: false, needsPlayer: false, higherRank: true };

	const playerId = player.id;
	let query = db()
		.selectFrom('chatlogs_private as c')
		.leftJoin('users as f', 'f.id', 'c.user_from_id')
		.leftJoin('users as t', 't.id', 'c.user_to_id')
		.where((eb) => eb.or([eb('c.user_from_id', '=', playerId), eb('c.user_to_id', '=', playerId)]));

	if (belowRank !== null) query = query.where(sql<boolean>`COALESCE(f.rank, 0) < ${belowRank} AND COALESCE(t.rank, 0) < ${belowRank}`);

	if (filter.text) query = query.where('c.message', 'like', `%${escapeLike(filter.text)}%`);
	if (filter.from !== null) query = query.where('c.timestamp', '>=', filter.from);
	if (filter.to !== null) query = query.where('c.timestamp', '<=', filter.to);

	const rows = await query
		.select(['c.id', 'c.message', 'c.timestamp', 'f.username as from_name', 't.username as to_name'])
		.orderBy('c.id', 'desc')
		.limit(PER_PAGE + 1)
		.offset((page - 1) * PER_PAGE)
		.execute();

	return { rows: rows.slice(0, PER_PAGE), more: rows.length > PER_PAGE, needsPlayer: false, higherRank: false };
};

// ---------------------------------------------------------------- command log

export const commandLog = async (player: string, command: string, page: number) => {
	const playerId = await userIdByName(player);
	let query = db().selectFrom('commandlogs as c').leftJoin('users as u', 'u.id', 'c.user_id');

	if (playerId !== null) query = query.where('c.user_id', '=', playerId);
	if (command) query = query.where('c.command', 'like', `%${escapeLike(command)}%`);

	const rows = await query
		.select(['c.id', 'c.timestamp', 'c.command', 'c.params', 'c.succes', 'u.username'])
		.orderBy('c.id', 'desc')
		.limit(PER_PAGE + 1)
		.offset((page - 1) * PER_PAGE)
		.execute();

	return { rows: rows.slice(0, PER_PAGE), more: rows.length > PER_PAGE };
};

// ---------------------------------------------------------------- camera photos

export type PhotoFilter = 'visible' | 'hidden' | 'all';

export const photoList = async (filter: PhotoFilter, player: string, page: number, perPage = 24) => {
	const playerId = await userIdByName(player);
	let query = db().selectFrom('camera_web as c').leftJoin('users as u', 'u.id', 'c.user_id');

	if (filter === 'visible') query = query.where('c.visible', '=', 1);
	if (filter === 'hidden') query = query.where('c.visible', '=', 0);
	if (playerId !== null) query = query.where('c.user_id', '=', playerId);

	const rows = await query
		.select(['c.id', 'c.url', 'c.timestamp', 'c.room_id', 'c.visible', 'u.username'])
		.orderBy('c.id', 'desc')
		.limit(perPage + 1)
		.offset((page - 1) * perPage)
		.execute();

	// Only web addresses are shown as images and links (the emulator writes them; anything else is left out).
	return { rows: rows.slice(0, perPage).map((row) => ({ ...row, url: /^(https?:\/\/|\/)[^\s"'<>]*$/.test(row.url) ? row.url : '' })), more: rows.length > perPage };
};

export const setPhotoVisible = (id: number, visible: boolean) => db().updateTable('camera_web').set({ visible: visible ? 1 : 0 }).where('id', '=', id).executeTakeFirst();

/** Removes the photo from the website and the player's photo list (the image file on the camera server stays). */
export const deletePhoto = (id: number) => db().deleteFrom('camera_web').where('id', '=', id).executeTakeFirst();
