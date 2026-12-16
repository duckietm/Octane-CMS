import { sql } from 'kysely';
import { db } from '../database';
import { RconError, RconOutcomeUnknownError, RconUnreachableError, sendCommand } from '../rcon';
import { isTopRank } from './users';

/**
 * Housekeeping → Rooms: every room, searchable, and what staff fix by hand.
 *
 * Reading is plain SQL. Every change goes through the running emulator (RCON `housekeeping`, room.*): the game keeps
 * a loaded room in memory and saves it back, so a change written to the database alone would be undone, and the
 * players inside would not see it. Through the emulator the room is updated live and saved at once, also with
 * players in it. Without the emulator, rooms can be read but not changed.
 *
 * RCON skips the game's rank guards (it acts as the system), so the website keeps them: a room whose owner stands at
 * or above the staff member's rank is left alone, unless they hold the top rank.
 */

export const PER_PAGE = 30;
export const TRADE_MODES = [0, 1, 2] as const;
/** The emulator's limits (Polaris' HousekeepingRoomSettingsInput). */
export const LIMITS = { name: 50, description: 250, usersMax: 200, tags: 2, tag: 15 } as const;

export type RoomState = 'open' | 'locked' | 'password' | 'invisible';
const STATES: readonly RoomState[] = ['open', 'locked', 'password', 'invisible'];
const asState = (value: string): RoomState => ((STATES as readonly string[]).includes(value) ? (value as RoomState) : 'open');

export interface RoomSearch {
	query: string;
	occupied: boolean;
	page: number;
}

export const readRoomSearch = (params: URLSearchParams): RoomSearch => ({
	query: (params.get('q') ?? '').trim().slice(0, 64),
	occupied: params.get('occupied') === '1',
	page: Math.max(1, Math.min(10_000, Number.parseInt(params.get('page') ?? '1', 10) || 1))
});

const likeContains = (text: string) => `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** One page of rooms: by id or by name or owner, the busiest first when only occupied ones are asked for. */
export const searchRooms = async ({ query, occupied, page }: RoomSearch) => {
	const conditions = [sql`1 = 1`];
	if (query) {
		const id = Number(query);
		const text = sql`(r.name LIKE ${likeContains(query)} OR r.owner_name LIKE ${likeContains(query)})`;
		conditions.push(Number.isInteger(id) && id > 0 ? sql`(r.id = ${id} OR ${text})` : text);
	}
	if (occupied) conditions.push(sql`r.users > 0`);
	const where = sql.join(conditions, sql` AND `);
	const order = occupied ? sql`r.users DESC, r.id DESC` : sql`r.id DESC`;
	const rows = await sql<{ id: number; name: string; owner_id: number; owner_name: string; users: number; users_max: number; state: string; category: string | null }>`
		SELECT r.id, r.name, r.owner_id, r.owner_name, r.users, r.users_max, r.state, c.caption AS category
		FROM rooms r LEFT JOIN navigator_flatcats c ON c.id = r.category
		WHERE ${where} ORDER BY ${order} LIMIT ${PER_PAGE + 1} OFFSET ${(page - 1) * PER_PAGE}`.execute(db());
	return {
		rows: rows.rows.slice(0, PER_PAGE).map((row) => ({
			id: Number(row.id),
			name: row.name,
			owner: { id: Number(row.owner_id), name: row.owner_name },
			users: Number(row.users),
			usersMax: Number(row.users_max),
			state: asState(row.state),
			category: row.category
		})),
		more: rows.rows.length > PER_PAGE
	};
};

/** Tags as the room stores them ("a;b"), or the other way round. */
export const parseTags = (stored: string | null | undefined): string[] => (stored ?? '').split(';').map((tag) => tag.trim()).filter(Boolean);

export const roomDetail = async (id: number) => {
	const row = (
		await sql<{
			id: number;
			name: string;
			description: string;
			owner_id: number;
			owner_name: string;
			owner_rank: number | null;
			users: number;
			users_max: number;
			state: string;
			category: number;
			score: number;
			tags: string;
			trade_mode: number;
			model: string;
			guild_id: number;
			is_public: string;
			is_staff_picked: string;
		}>`
			SELECT r.id, r.name, r.description, r.owner_id, r.owner_name, u.rank AS owner_rank, r.users, r.users_max, r.state, r.category,
				r.score, r.tags, r.trade_mode, r.model, r.guild_id, r.is_public, r.is_staff_picked
			FROM rooms r LEFT JOIN users u ON u.id = r.owner_id WHERE r.id = ${id} LIMIT 1`.execute(db())
	).rows[0];
	if (!row) return null;
	const [categories, group] = await Promise.all([
		sql<{ id: number; caption: string; min_rank: number }>`SELECT id, caption, min_rank FROM navigator_flatcats ORDER BY order_num, id`.execute(db()).then((r) => r.rows),
		row.guild_id > 0
			? sql<{ id: number; name: string }>`SELECT id, name FROM guilds WHERE id = ${row.guild_id}`
					.execute(db())
					.then((r) => r.rows[0] ?? null)
					.catch(() => null)
			: Promise.resolve(null)
	]);
	return {
		room: {
			id: Number(row.id),
			name: row.name,
			description: row.description ?? '',
			owner: { id: Number(row.owner_id), name: row.owner_name, rank: row.owner_rank === null ? null : Number(row.owner_rank) },
			users: Number(row.users),
			usersMax: Number(row.users_max),
			state: asState(row.state),
			category: Number(row.category),
			score: Number(row.score),
			tags: parseTags(row.tags),
			tradeMode: Number(row.trade_mode),
			model: row.model,
			public: row.is_public === '1',
			staffPicked: row.is_staff_picked === '1',
			group
		},
		categories: categories.map((c) => ({ id: Number(c.id), caption: c.caption, minRank: Number(c.min_rank) }))
	};
};

/**
 * Whether a staff member may change this room: an owner below their rank (or a room with no owner left), or anything
 * for the top rank.
 */
export const mayChangeRoom = async (staffRank: number, ownerRank: number | null): Promise<boolean> => ownerRank === null || ownerRank < staffRank || (await isTopRank(staffRank));

export interface RoomSettings {
	name: string;
	description: string;
	usersMax: number;
	category: number;
	tradeMode: number;
	tags: string[];
}

/** Checks a settings form; the result, or what is wrong with it (a text for staff). */
export const readRoomSettings = (form: FormData, categories: readonly number[]): RoomSettings | string => {
	const name = String(form.get('name') ?? '').trim();
	const description = String(form.get('description') ?? '').trim();
	const usersMax = Number(form.get('users_max'));
	const category = Number(form.get('category'));
	const tradeMode = Number(form.get('trade_mode'));
	const tags = [
		...new Set(
			String(form.get('tags') ?? '')
				.split(/[,;]/)
				.map((tag) => tag.trim())
				.filter(Boolean)
		)
	];
	if (name.length < 1 || name.length > LIMITS.name) return 'A room name has 1 to 50 characters.';
	if (description.length > LIMITS.description) return 'A description has at most 250 characters.';
	if (!Number.isInteger(usersMax) || usersMax < 1 || usersMax > LIMITS.usersMax) return 'A room holds 1 to 200 players.';
	if (!categories.includes(category)) return 'Choose a category from the list.';
	if (!(TRADE_MODES as readonly number[]).includes(tradeMode)) return 'Choose who may trade.';
	if (tags.length > LIMITS.tags || tags.some((tag) => tag.length > LIMITS.tag)) return 'At most two tags, each up to 15 characters.';
	return { name: name.normalize('NFC'), description: description.normalize('NFC'), usersMax, category, tradeMode, tags };
};

export type RoomAction =
	| { kind: 'settings'; settings: RoomSettings }
	| { kind: 'open' }
	| { kind: 'close' }
	| { kind: 'mute'; on: boolean }
	| { kind: 'kickAll' }
	| { kind: 'transfer'; ownerId: number }
	| { kind: 'delete' };

/** The emulator's command for an action (Polaris' RCON `housekeeping`, see its docs/rcon-housekeeping.md). */
export const roomCommand = (roomId: number, action: RoomAction): Record<string, unknown> => {
	switch (action.kind) {
		case 'settings':
			return {
				action: 'room.settings',
				room_id: roomId,
				name: action.settings.name,
				description: action.settings.description,
				users_max: action.settings.usersMax,
				category_id: action.settings.category,
				trade_mode: action.settings.tradeMode,
				tags: action.settings.tags
			};
		case 'open':
			return { action: 'room.open', room_id: roomId };
		case 'close':
			return { action: 'room.close', room_id: roomId };
		case 'mute':
			// Any minutes above 0 mute until unmuted: the emulator's value is not a timer.
			return { action: 'room.mute', room_id: roomId, minutes: action.on ? 1 : 0 };
		case 'kickAll':
			return { action: 'room.kick_all', room_id: roomId };
		case 'transfer':
			return { action: 'room.transfer', room_id: roomId, owner_id: action.ownerId };
		case 'delete':
			return { action: 'room.delete', room_id: roomId };
	}
};

export type RoomActionResult = { result: 'done' } | { result: 'unreachable' | 'unknown' } | { result: 'refused'; reason: string };

export const roomAction = async (roomId: number, action: RoomAction): Promise<RoomActionResult> => {
	try {
		const response = await sendCommand('housekeeping', roomCommand(roomId, action));
		return response.status === 0 ? { result: 'done' } : { result: 'refused', reason: String(response.message ?? '') };
	} catch (error) {
		if (error instanceof RconUnreachableError) return { result: 'unreachable' };
		if (error instanceof RconOutcomeUnknownError) return { result: 'unknown' };
		if (error instanceof RconError) return { result: 'refused', reason: error.message };
		return { result: 'unreachable' };
	}
};

/** What staff are told when the emulator says no, by its error key. */
export const refusalText = (reason: string): string =>
	reason.includes('room_not_found')
		? 'The emulator does not know this room any more.'
		: reason.includes('new_owner_not_found')
			? 'That player does not exist.'
			: reason.includes('invalid_category')
				? 'The emulator does not know that category. Reload the page.'
				: 'The emulator refused the change.';
