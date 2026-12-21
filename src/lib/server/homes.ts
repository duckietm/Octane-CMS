import { sql } from 'kysely';
import { containsFilteredWord } from './auth/registration';
import { CURRENCY_TYPE, spendingTransaction, spendOffline, SpendError } from './currency';
import { db } from './database';
import { settings } from './settings';
import { tagsOf } from './userTags';
import { shownOnline } from './hiddenOnline';
import { storedUserName } from './userNames';

/**
 * Player homes (AtomCMS' HomeService): a page of stickers, notes, widgets and one background that its owner
 * arranges, a home shop paid with hotel currencies, a guestbook and ratings. Everything a request sends is checked
 * here against what the player owns; positions are clamped to the canvas and texts are kept as plain text.
 */
export const CANVAS = { width: 928, height: 1360 } as const;

export type HomeItemType = 's' | 'n' | 'w' | 'b';
export const HOME_ITEM_TYPES: HomeItemType[] = ['s', 'n', 'w', 'b'];

/** The widgets and what they show; the item's name picks the widget (as AtomCMS). */
export const WIDGETS = {
	'My Profile': 'profile',
	'My Friends': 'friends',
	'My Guestbook': 'guestbook',
	'My Badges': 'badges',
	'My Rooms': 'rooms',
	'My Groups': 'groups',
	'My Rating': 'rating'
} as const;

export type WidgetKind = (typeof WIDGETS)[keyof typeof WIDGETS];

export const widgetKind = (name: string): WidgetKind | null => (WIDGETS as Record<string, WidgetKind>)[name] ?? null;

/** Looks a note or widget may have (theme.css draws them). */
export const NOTE_THEMES = ['note', 'blue', 'green', 'pink', 'dark'] as const;
export const WIDGET_THEMES = ['default', 'blue', 'green', 'pink', 'dark'] as const;

/** Hotel currencies the home shop takes, by AtomCMS' currency_type. */
export const HOME_CURRENCIES: Record<number, keyof typeof CURRENCY_TYPE | 'credits'> = { [-1]: 'credits', 0: 'duckets', 5: 'diamonds', 101: 'points' };

export const NOTE_MAX = 500;
export const MESSAGE_MAX = 500;
const MAX_LAYOUT_ITEMS = 500;
const MAX_Z = 100_000;

export class HomeError extends Error {
	constructor(
		message: string,
		public readonly replacements: Record<string, string | number> = {}
	) {
		super(message);
	}
}

const defaultTheme = (type: string): string | null => (type === 'n' ? 'note' : type === 'w' ? 'default' : null);

/** Removes markup and control characters: notes and guestbook messages are plain text. */
export const plainText = (value: string, max: number): string =>
	value
		.replace(/<[^>]*>?/g, '')
		// eslint-disable-next-line no-control-regex
		.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
		.trim()
		.slice(0, max);

export interface HomeOwner {
	id: number;
	username: string;
	look: string;
	motto: string;
	online: boolean;
	memberSince: number;
}

export const homeOwner = async (username: string): Promise<HomeOwner | null> => {
	const row = await db().selectFrom('users').select(['id', 'username', 'look', 'motto', 'online', 'account_created']).where('username', '=', await storedUserName(username.slice(0, 50))).executeTakeFirst();

	return row ? { id: row.id, username: row.username, look: row.look, motto: row.motto, online: shownOnline(row.id, row.online), memberSince: row.account_created } : null;
};

/**
 * Gives a player who has no home items yet the first background and the profile widget, placed (AtomCMS'
 * CreateDefaultHome). The player row is locked so two first visits never give them twice.
 */
export const ensureDefaultHome = async (userId: number): Promise<void> => {
	const any = await db().selectFrom('user_home_items').select('id').where('user_id', '=', userId).limit(1).executeTakeFirst();

	if (any) return;

	await db()
		.transaction()
		.execute(async (trx) => {
			await trx.selectFrom('users').select('id').where('id', '=', userId).forUpdate().executeTakeFirst();

			if (await trx.selectFrom('user_home_items').select('id').where('user_id', '=', userId).limit(1).executeTakeFirst()) return;

			const background = await trx.selectFrom('home_items').select('id').where('type', '=', 'b').orderBy('id').limit(1).executeTakeFirst();
			const profile = await trx.selectFrom('home_items').select('id').where('type', '=', 'w').where('name', '=', 'My Profile').limit(1).executeTakeFirst();
			const stamp = new Date();
			const rows = [
				background ? { user_id: userId, home_item_id: background.id, x: 0, y: 0, z: 0, placed: 1, theme: null, created_at: stamp, updated_at: stamp } : null,
				profile ? { user_id: userId, home_item_id: profile.id, x: 300, y: 100, z: 1, placed: 1, theme: 'default', created_at: stamp, updated_at: stamp } : null
			].filter((row) => row !== null);

			if (rows.length > 0) await trx.insertInto('user_home_items').values(rows).execute();
		});
};

export interface PlacedItem {
	id: number;
	homeItemId: number;
	type: HomeItemType;
	name: string;
	image: string;
	x: number;
	y: number;
	z: number;
	reversed: boolean;
	theme: string | null;
	text: string;
	widget: WidgetKind | null;
}

const placedRow = (row: { id: number; home_item_id: number; type: HomeItemType; name: string; image: string; x: number; y: number; z: number; is_reversed: number; theme: string | null; extra_data: string | null }): PlacedItem => ({
	id: row.id,
	homeItemId: row.home_item_id,
	type: row.type,
	name: row.name,
	image: row.image,
	x: row.x,
	y: row.y,
	z: row.z,
	reversed: row.is_reversed === 1,
	theme: row.theme,
	text: row.type === 'n' ? (row.extra_data ?? '') : '',
	widget: row.type === 'w' ? widgetKind(row.name) : null
});

/** The placed items of a home; the background is apart. */
export const placedItems = async (ownerId: number): Promise<{ background: PlacedItem | null; items: PlacedItem[] }> => {
	const rows = await db()
		.selectFrom('user_home_items as u')
		.innerJoin('home_items as h', 'h.id', 'u.home_item_id')
		.select(['u.id', 'u.home_item_id', 'h.type', 'h.name', 'h.image', 'u.x', 'u.y', 'u.z', 'u.is_reversed', 'u.theme', 'u.extra_data'])
		.where('u.user_id', '=', ownerId)
		.where('u.placed', '=', 1)
		.orderBy('u.z')
		.orderBy('u.id')
		.limit(MAX_LAYOUT_ITEMS)
		.execute();
	const items = rows.map(placedRow);

	return { background: items.filter((item) => item.type === 'b').at(-1) ?? null, items: items.filter((item) => item.type !== 'b') };
};

export interface InventoryEntry {
	homeItemId: number;
	type: HomeItemType;
	name: string;
	image: string;
	ids: number[];
}

/** What the player owns but has not placed, one entry per kind of item. */
export const inventory = async (userId: number): Promise<InventoryEntry[]> => {
	const rows = await db()
		.selectFrom('user_home_items as u')
		.innerJoin('home_items as h', 'h.id', 'u.home_item_id')
		.select(['u.id', 'u.home_item_id', 'h.type', 'h.name', 'h.image'])
		.where('u.user_id', '=', userId)
		.where('u.placed', '=', 0)
		.orderBy('h.type')
		.orderBy('h.order')
		.orderBy('u.id')
		.limit(5000)
		.execute();
	const entries = new Map<number, InventoryEntry>();

	for (const row of rows) {
		const entry = entries.get(row.home_item_id) ?? { homeItemId: row.home_item_id, type: row.type, name: row.name, image: row.image, ids: [] };
		entry.ids.push(row.id);
		entries.set(row.home_item_id, entry);
	}

	return [...entries.values()];
};

export const shopCategories = async () => db().selectFrom('home_categories').select(['id', 'name', 'icon']).orderBy('order').orderBy('id').execute();

export interface ShopItem {
	id: number;
	type: HomeItemType;
	name: string;
	image: string;
	price: number;
	currency: number;
	left: number | null;
}

/** The items for sale in a sticker category, or of one type (notes, widgets, backgrounds). */
export const shopItems = async (filter: { category: number } | { type: HomeItemType }): Promise<ShopItem[]> => {
	let query = db().selectFrom('home_items').select(['id', 'type', 'name', 'image', 'price', 'currency_type', 'limit', 'total_bought']).where('enabled', '=', 1);

	query = 'category' in filter ? query.where('home_category_id', '=', filter.category).where('type', '=', 's') : query.where('type', '=', filter.type);

	const rows = await query.orderBy('order').orderBy('id').limit(1000).execute();

	return rows.map((row) => ({
		id: row.id,
		type: row.type,
		name: row.name,
		image: row.image,
		price: row.price,
		currency: row.currency_type,
		left: row.limit === null ? null : Math.max(0, row.limit - row.total_bought)
	}));
};

/** The player's hotel currencies by currency_type (-1 credits, 0 duckets, 5 diamonds, 101 points). */
export const homeBalances = async (userId: number): Promise<Record<string, number>> => {
	const user = await db().selectFrom('users').select('credits').where('id', '=', userId).executeTakeFirst();
	const rows = await db().selectFrom('users_currency').select(['type', 'amount']).where('user_id', '=', userId).where('type', 'in', [0, 5, 101]).execute();
	const balance: Record<string, number> = { '-1': user?.credits ?? 0, '0': 0, '5': 0, '101': 0 };

	for (const row of rows) balance[String(row.type)] = row.amount;

	return balance;
};

/**
 * Buys `quantity` of a home item (AtomCMS' HomeService::buyItem): the player must be offline (the emulator keeps the
 * balance of a player in the hotel and would write it back), the item enabled and within its limit, backgrounds and
 * widgets once. Player, item and currency rows are locked, so two purchases at once never spend the same balance.
 */
/** The most home items (stickers, notes, widgets, backgrounds) one player can own. */
export const MAX_OWNED_ITEMS = 2000;

export const buyHomeItem = async (userId: number, itemId: number, quantity: number): Promise<{ ids: number[]; item: ShopItem }> => {
	if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) throw new HomeError('You can buy between 1 and 100 at a time.');

	return spendingTransaction(userId, async (trx) => {
			// Locks the player first (spendOffline locks the same row again), then the item.
			const user = await trx.selectFrom('users').select(['id', 'online']).where('id', '=', userId).forUpdate().executeTakeFirst();
			const item = await trx.selectFrom('home_items').selectAll().where('id', '=', itemId).forUpdate().executeTakeFirst();

			if (!user || !item) throw new HomeError('This item is not available for purchase.');
			if (user.online !== '0') throw new HomeError('You must be offline to buy this item.');
			if (item.enabled !== 1) throw new HomeError('This item is not available for purchase.');
			if (item.limit !== null && item.total_bought >= item.limit) throw new HomeError('This item exceeded the purchase limit.');
			if (item.limit !== null && item.total_bought + quantity > item.limit) throw new HomeError("You can't buy more than :max of this item.", { max: item.limit - item.total_bought });
			if (!(item.currency_type in HOME_CURRENCIES)) throw new HomeError('This item is not available for purchase.');

			// At most MAX_OWNED_ITEMS per player (placed or not): a free item cannot fill the table without end.
			const owned = Number((await trx.selectFrom('user_home_items').select((eb) => eb.fn.countAll<number>().as('count')).where('user_id', '=', userId).executeTakeFirst())?.count ?? 0);
			if (owned + quantity > MAX_OWNED_ITEMS) throw new HomeError('You can own at most :max home items.', { max: MAX_OWNED_ITEMS });

			const once = item.type === 'b' || item.type === 'w';

			if (once && quantity > 1) throw new HomeError('You can buy this item only once.');
			if (once && (await trx.selectFrom('user_home_items').select('id').where('user_id', '=', userId).where('home_item_id', '=', item.id).executeTakeFirst())) {
				throw new HomeError('You already have this item in your inventory.');
			}

			try {
				await spendOffline(trx, userId, item.currency_type as -1 | 0 | 5 | 101, item.price * quantity);
			} catch (failure) {
				if (failure instanceof SpendError) {
					if (failure.reason === 'busy') throw new HomeError('Another purchase is still being made. Please try again in a moment.');
					throw failure.reason === 'online'
						? new HomeError('You must be offline to buy this item.')
						: new HomeError("You don't have enough :currency to buy this item.", { currency: HOME_CURRENCIES[item.currency_type] });
				}
				throw failure;
			}

			const stamp = new Date();
			const first = await trx
				.insertInto('user_home_items')
				.values(Array.from({ length: quantity }, () => ({ user_id: userId, home_item_id: item.id, theme: defaultTheme(item.type), created_at: stamp, updated_at: stamp })))
				.executeTakeFirst();

			await trx.updateTable('home_items').set((eb) => ({ total_bought: eb('total_bought', '+', quantity) })).where('id', '=', item.id).execute();

			// One multi-row INSERT under InnoDB's default lock mode gives consecutive ids.
			const firstId = Number(first.insertId);
			const ids = Array.from({ length: quantity }, (_, index) => firstId + index);

			return {
				ids,
				item: { id: item.id, type: item.type, name: item.name, image: item.image, price: item.price, currency: item.currency_type, left: item.limit === null ? null : item.limit - item.total_bought - quantity }
			};
		});
};

export interface LayoutItem {
	id: number;
	placed: boolean;
	x: number;
	y: number;
	z: number;
	reversed: boolean;
	theme: string | null;
	text: string;
}

export interface Layout {
	background: number | null;
	items: LayoutItem[];
}

const int = (value: unknown, min: number, max: number): number => {
	const number = Math.round(Number(value));
	return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : min;
};

/** Reads a layout the editor sent (JSON): unknown fields are dropped, numbers clamped, texts cut. Null if unusable. */
export const readLayout = (raw: string): Layout | null => {
	let value: unknown;

	try {
		value = JSON.parse(raw);
	} catch {
		return null;
	}

	if (typeof value !== 'object' || value === null || !Array.isArray((value as { items?: unknown }).items)) return null;

	const input = value as { background?: unknown; items: unknown[] };

	if (input.items.length > MAX_LAYOUT_ITEMS) return null;

	const seen = new Set<number>();
	const items: LayoutItem[] = [];

	for (const entry of input.items) {
		if (typeof entry !== 'object' || entry === null) return null;

		const item = entry as Record<string, unknown>;
		const id = Number(item.id);

		if (!Number.isSafeInteger(id) || id < 1 || seen.has(id)) return null;
		seen.add(id);

		items.push({
			id,
			placed: item.placed === true,
			x: int(item.x, 0, CANVAS.width - 10),
			y: int(item.y, 0, CANVAS.height - 10),
			z: int(item.z, 0, MAX_Z),
			reversed: item.reversed === true,
			theme: typeof item.theme === 'string' ? item.theme.slice(0, 15) : null,
			text: typeof item.text === 'string' ? plainText(item.text, NOTE_MAX) : ''
		});
	}

	const background = Number(input.background);

	return { background: Number.isSafeInteger(background) && background > 0 ? background : null, items };
};

const themeFor = (type: string, theme: string | null): string | null => {
	if (type === 'n') return theme !== null && (NOTE_THEMES as readonly string[]).includes(theme) ? theme : 'note';
	if (type === 'w') return theme !== null && (WIDGET_THEMES as readonly string[]).includes(theme) ? theme : 'default';
	return null;
};

/**
 * Saves the owner's arrangement (AtomCMS' saveItems): only their own items change; a background is swapped in only
 * when they own it; a note taken off the page loses its text. Notes are checked against the word filter.
 */
export const saveLayout = async (userId: number, layout: Layout): Promise<void> => {
	const filtered = layout.items.filter((item) => item.placed && item.text !== '');

	for (const item of filtered) {
		if (await containsFilteredWord(item.text)) throw new HomeError('You entered something that is not allowed on :hotel', { hotel: (await settings()).get('hotel_name') ?? '' });
	}

	await db()
		.transaction()
		.execute(async (trx) => {
			const ids = layout.items.map((item) => item.id);
			const owned =
				ids.length === 0
					? []
					: await trx
							.selectFrom('user_home_items as u')
							.innerJoin('home_items as h', 'h.id', 'u.home_item_id')
							.select(['u.id', 'h.type'])
							.where('u.user_id', '=', userId)
							.where('u.id', 'in', ids)
							.forUpdate()
							.execute();
			const types = new Map(owned.map((row) => [row.id, row.type]));
			const stamp = new Date();

			for (const item of layout.items) {
				const type = types.get(item.id);

				// Backgrounds are only swapped through `background` below.
				if (!type || type === 'b') continue;

				await trx
					.updateTable('user_home_items')
					.set(
						item.placed
							? { placed: 1, x: item.x, y: item.y, z: item.z, is_reversed: item.reversed ? 1 : 0, theme: themeFor(type, item.theme), extra_data: type === 'n' ? item.text : null, updated_at: stamp }
							: { placed: 0, x: 0, y: 0, z: 0, is_reversed: 0, theme: defaultTheme(type), extra_data: null, updated_at: stamp }
					)
					.where('id', '=', item.id)
					.where('user_id', '=', userId)
					.execute();
			}

			if (layout.background !== null) {
				const background = await trx
					.selectFrom('user_home_items as u')
					.innerJoin('home_items as h', 'h.id', 'u.home_item_id')
					.select('u.id')
					.where('u.id', '=', layout.background)
					.where('u.user_id', '=', userId)
					.where('h.type', '=', 'b')
					.executeTakeFirst();

				if (background) {
					await sql`UPDATE user_home_items u JOIN home_items h ON h.id = u.home_item_id SET u.placed = 0, u.updated_at = ${stamp} WHERE u.user_id = ${userId} AND h.type = 'b' AND u.placed = 1 AND u.id <> ${background.id}`.execute(trx);
					await trx.updateTable('user_home_items').set({ placed: 1, x: 0, y: 0, z: 0, updated_at: stamp }).where('id', '=', background.id).execute();
				}
			}
		});
};

export interface GuestbookMessage {
	id: number;
	username: string;
	look: string;
	online: boolean;
	content: string;
	createdAt: string | null;
	mayDelete: boolean;
}

export interface RatingStats {
	average: number;
	total: number;
	positive: number;
	mine: number | null;
}

export interface WidgetData {
	/** The owner's player tags (profile widget). */
	tags?: string[];
	rooms?: { id: number; name: string; description: string; state: string; users: number }[];
	badges?: { codes: string[]; page: number; pages: number };
	friends?: { users: { username: string; look: string; online: boolean }[]; page: number; pages: number };
	groups?: { id: number; name: string; badge: string }[];
	rating?: RatingStats;
	guestbook?: GuestbookMessage[];
}

const BADGES_PER_PAGE = 16;
const FRIENDS_PER_PAGE = 8;

const pages = (total: number, perPage: number) => Math.max(1, Math.ceil(total / perPage));
const pageIn = (page: number, total: number, perPage: number) => Math.max(1, Math.min(page, pages(total, perPage)));

/** The data of the widgets placed on this home (only those). */
export const widgetData = async (owner: HomeOwner, viewerId: number | null, kinds: Set<WidgetKind>, page: { badges: number; friends: number }): Promise<WidgetData> => {
	const data: WidgetData = {};

	if (kinds.has('profile')) data.tags = await tagsOf(owner.id);

	// Invisible rooms are left out, except for the owner.
	if (kinds.has('rooms')) {
		data.rooms = (
			await sql<{ id: number; name: string; description: string; state: string; users: number }>`SELECT id, name, description, state, users FROM rooms WHERE owner_id = ${owner.id} AND (state <> 'invisible' OR ${viewerId === owner.id}) ORDER BY id DESC LIMIT 50`.execute(db())
		).rows;
	}

	if (kinds.has('badges')) {
		const total = Number((await db().selectFrom('users_badges').select((eb) => eb.fn.countAll<number>().as('n')).where('user_id', '=', owner.id).executeTakeFirst())?.n ?? 0);
		const current = pageIn(page.badges, total, BADGES_PER_PAGE);
		const rows = await db()
			.selectFrom('users_badges')
			.select('badge_code')
			.where('user_id', '=', owner.id)
			.orderBy('slot_id', 'desc')
			.orderBy('id', 'desc')
			.limit(BADGES_PER_PAGE)
			.offset((current - 1) * BADGES_PER_PAGE)
			.execute();

		data.badges = { codes: rows.map((row) => row.badge_code), page: current, pages: pages(total, BADGES_PER_PAGE) };
	}

	if (kinds.has('friends')) {
		const total = Number((await db().selectFrom('messenger_friendships').select((eb) => eb.fn.countAll<number>().as('n')).where('user_one_id', '=', owner.id).executeTakeFirst())?.n ?? 0);
		const current = pageIn(page.friends, total, FRIENDS_PER_PAGE);
		const rows = await db()
			.selectFrom('messenger_friendships as f')
			.innerJoin('users as u', 'u.id', 'f.user_two_id')
			.select(['u.username', 'u.look', 'u.online'])
			.where('f.user_one_id', '=', owner.id)
			.orderBy('f.id', 'desc')
			.limit(FRIENDS_PER_PAGE)
			.offset((current - 1) * FRIENDS_PER_PAGE)
			.execute();

		data.friends = { users: rows.map((row) => ({ username: row.username, look: row.look, online: shownOnline(row.username, row.online) })), page: current, pages: pages(total, FRIENDS_PER_PAGE) };
	}

	if (kinds.has('groups')) {
		// An emulator database without groups (no guilds or guilds_members table) shows no groups instead of an error page.
		data.groups = await sql<{ id: number; name: string; badge: string }>`SELECT g.id, g.name, g.badge FROM guilds_members m JOIN guilds g ON g.id = m.guild_id WHERE m.user_id = ${owner.id} ORDER BY g.name LIMIT 50`
			.execute(db())
			.then((result) => result.rows)
			.catch((cause: unknown) => {
				if ((cause as { code?: string } | null)?.code === 'ER_NO_SUCH_TABLE') return [];
				throw cause;
			});
	}

	if (kinds.has('rating')) {
		const stats = await db()
			.selectFrom('user_home_ratings')
			.select((eb) => [eb.fn.avg<number>('rating').as('average'), eb.fn.countAll<number>().as('total'), sql<number>`SUM(rating >= 4)`.as('positive')])
			.where('rated_user_id', '=', owner.id)
			.executeTakeFirst();
		const mine = viewerId === null ? null : await db().selectFrom('user_home_ratings').select('rating').where('rated_user_id', '=', owner.id).where('user_id', '=', viewerId).executeTakeFirst();

		data.rating = { average: Math.round(Number(stats?.average ?? 0) * 10) / 10, total: Number(stats?.total ?? 0), positive: Number(stats?.positive ?? 0), mine: mine?.rating ?? null };
	}

	if (kinds.has('guestbook')) {
		const rows = await db()
			.selectFrom('user_home_messages as m')
			.innerJoin('users as u', 'u.id', 'm.user_id')
			.select(['m.id', 'm.user_id', 'm.content', 'm.created_at', 'u.username', 'u.look', 'u.online'])
			.where('m.recipient_user_id', '=', owner.id)
			.orderBy('m.id', 'desc')
			.limit(20)
			.execute();

		data.guestbook = rows.map((row) => ({
			id: row.id,
			username: row.username,
			look: row.look,
			online: shownOnline(row.username, row.online),
			content: row.content,
			createdAt: row.created_at ? new Date(row.created_at).toISOString() : null,
			mayDelete: viewerId !== null && (viewerId === owner.id || viewerId === row.user_id)
		}));
	}

	return data;
};

/** A guestbook message (AtomCMS' postMessage): not on one's own home, one a minute, plain text through the word filter. */
export const postMessage = async (authorId: number, ownerId: number, text: string): Promise<void> => {
	if (authorId === ownerId) throw new HomeError('You cannot post on your own guestbook.');

	const content = plainText(text, MESSAGE_MAX);

	if (content.length < 1) throw new HomeError('Write a message first.');
	if (await containsFilteredWord(content)) throw new HomeError('You entered something that is not allowed on :hotel', { hotel: (await settings()).get('hotel_name') ?? '' });

	// Only a home that shows a guestbook takes messages (else they would pile up unseen).
	const guestbook = await db()
		.selectFrom('user_home_items as u')
		.innerJoin('home_items as h', 'h.id', 'u.home_item_id')
		.select('u.id')
		.where('u.user_id', '=', ownerId)
		.where('u.placed', '=', 1)
		.where('h.type', '=', 'w')
		.where('h.name', '=', 'My Guestbook')
		.executeTakeFirst();
	if (!guestbook) throw new HomeError('This home has no guestbook.');

	await db()
		.transaction()
		.execute(async (trx) => {
			await trx.selectFrom('users').select('id').where('id', '=', authorId).forUpdate().executeTakeFirst();

			const recent = await trx.selectFrom('user_home_messages').select('id').where('user_id', '=', authorId).where('created_at', '>', new Date(Date.now() - 60_000)).executeTakeFirst();

			if (recent) throw new HomeError('You are sending messages too fast.');

			const stamp = new Date();
			await trx.insertInto('user_home_messages').values({ user_id: authorId, recipient_user_id: ownerId, content, created_at: stamp, updated_at: stamp }).execute();
		});
};

/** The home's owner or the message's author removes a guestbook message. */
export const deleteMessage = async (viewerId: number, ownerId: number, messageId: number): Promise<boolean> => {
	const result = await db()
		.deleteFrom('user_home_messages')
		.where('id', '=', messageId)
		.where('recipient_user_id', '=', ownerId)
		.where((eb) => eb.or([eb('recipient_user_id', '=', viewerId), eb('user_id', '=', viewerId)]))
		.executeTakeFirst();

	return Number(result.numDeletedRows) > 0;
};

/** Rates a home 1-5 stars (one rating per player and home, changed by rating again). */
export const rateHome = async (raterId: number, ownerId: number, rating: number): Promise<void> => {
	if (raterId === ownerId) throw new HomeError('You cannot rate your own home.');
	if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new HomeError('Choose 1 to 5 stars.');

	await sql`INSERT INTO user_home_ratings (user_id, rated_user_id, rating) VALUES (${raterId}, ${ownerId}, ${rating}) ON DUPLICATE KEY UPDATE rating = VALUES(rating)`.execute(db());
};
