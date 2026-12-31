import { sql } from 'kysely';
import { db } from '../database';
import { onlineLastDay, type Point } from '../onlineHistory';
import { setting } from '../settings';

/**
 * Players → Online now: who is in the hotel right now (users.online, which the game keeps up to date), the busiest
 * rooms, and how today compares with the last day (the online sampler's history). Read-only. A player who hides
 * their online status (users_settings.hide_online) is listed, marked as hidden: staff see them, the website does not.
 */

const PER_PAGE = 50;

export interface OnlineView {
	/** everyone, or staff only (min_staff_rank and up). */
	show: 'all' | 'staff';
	search: string;
	page: number;
}

export const readOnlineView = (params: URLSearchParams): OnlineView => ({
	show: params.get('show') === 'staff' ? 'staff' : 'all',
	search: (params.get('q') ?? '').trim().slice(0, 50),
	page: Math.max(1, Math.min(10_000, Number.parseInt(params.get('page') ?? '1', 10) || 1))
});

/** The highest count of a series, and when; null without samples. */
export const peakOf = (points: Point[]): Point | null => points.reduce<Point | null>((best, point) => (best === null || point.value > best.value ? point : best), null);

/** Whether this emulator has users_settings.hide_online (not every one does); asked once. */
let hideColumn: Promise<boolean> | null = null;
const hasHideOnline = () =>
	(hideColumn ??= sql<{ n: number }>`SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'users_settings' AND column_name = 'hide_online'`
		.execute(db())
		.then((result) => Number(result.rows[0]?.n) > 0)
		.catch(() => false));

export const onlineNow = async (view: OnlineView) => {
	const minStaff = Number(await setting('min_staff_rank', '4')) || 4;
	const like = `%${view.search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
	const hidden = (await hasHideOnline()) ? sql`(SELECT hide_online FROM users_settings s WHERE s.user_id = u.id)` : sql`NULL`;
	const where = sql`u.online = '1' ${view.show === 'staff' ? sql`AND u.\`rank\` >= ${minStaff}` : sql``} ${view.search ? sql`AND u.username LIKE ${like}` : sql``}`;
	const [players, counts, rooms, day] = await Promise.all([
		sql<{ id: number; username: string; look: string; rank: number; rank_name: string | null; last_login: number; hidden: string | null }>`
			SELECT u.id, u.username, u.look, u.\`rank\`, p.rank_name, u.last_login, ${hidden} AS hidden
			FROM users u LEFT JOIN permission_ranks p ON p.id = u.\`rank\`
			WHERE ${where} ORDER BY u.\`rank\` DESC, u.last_login DESC, u.id LIMIT ${PER_PAGE + 1} OFFSET ${(view.page - 1) * PER_PAGE}`.execute(db()),
		sql<{ online: number; staff: number; rooms: number }>`
			SELECT (SELECT COUNT(*) FROM users WHERE online = '1') AS online,
				(SELECT COUNT(*) FROM users WHERE online = '1' AND \`rank\` >= ${minStaff}) AS staff,
				(SELECT COUNT(*) FROM rooms WHERE users > 0) AS rooms`.execute(db()),
		sql<{ id: number; name: string; users: number; users_max: number; owner: string | null; state: string }>`
			SELECT r.id, r.name, r.users, r.users_max, r.state, u.username AS owner FROM rooms r LEFT JOIN users u ON u.id = r.owner_id
			WHERE r.users > 0 ORDER BY r.users DESC, r.id LIMIT 10`.execute(db()),
		onlineLastDay().catch(() => [] as Point[])
	]);
	const c = counts.rows[0];
	const peak = peakOf(day);
	return {
		players: players.rows.slice(0, PER_PAGE).map((row) => ({
			id: row.id,
			username: row.username,
			look: row.look,
			rank: Number(row.rank),
			rankName: row.rank_name,
			staff: Number(row.rank) >= minStaff,
			since: Number(row.last_login) || null,
			hidden: row.hidden === '1'
		})),
		more: players.rows.length > PER_PAGE,
		stats: { online: Number(c?.online ?? 0), staff: Number(c?.staff ?? 0), rooms: Number(c?.rooms ?? 0), peak },
		rooms: rooms.rows.map((row) => ({ id: row.id, name: row.name, users: Number(row.users), max: Number(row.users_max), owner: row.owner, state: row.state })),
		day
	};
};
