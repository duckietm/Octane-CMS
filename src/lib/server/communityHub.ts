import { notStaff } from './rankings';
import { sql } from 'kysely';
import { memo } from './memo';
import { db } from './database';
import { settings } from './settings';
import { shownOnline } from './hiddenOnline';

/** The community front page: player and news search, busy rooms and the top five by achievement points. */

const escapeLike = (value: string) => value.replace(/[\\%_]/g, (char) => `\\${char}`);

export const searchCommunity = async (query: string) => {
	const text = query.trim().slice(0, 50);

	if (text.length < 2) return null;

	const [users, articles] = await Promise.all([
		db().selectFrom('users').select(['username', 'look', 'motto', 'online']).where('username', 'like', `${escapeLike(text)}%`).orderBy('online', 'desc').orderBy('username').limit(12).execute(),
		db()
			.selectFrom('website_articles')
			.select(['slug', 'title', 'short_story', 'image'])
			.where('deleted_at', 'is', null)
			.where((eb) => eb.or([eb('title', 'like', `%${escapeLike(text)}%`), eb('short_story', 'like', `%${escapeLike(text)}%`)]))
			.orderBy('id', 'desc')
			.limit(8)
			.execute()
	]);

	return {
		text,
		users: users.map((row) => ({ username: row.username, look: row.look, motto: row.motto, online: shownOnline(row.username, row.online) })),
		articles: articles.map((row) => ({ slug: row.slug, title: row.title, shortStory: row.short_story, image: row.image }))
	};
};

/** Rooms with players in them now, fullest first (invisible rooms left out). */
export const busyRooms = (limit = 5) =>
	memo(`busy-rooms:${limit}`, 30_000, async () =>
	(
		await sql<{ id: number; name: string; description: string; users: number; users_max: number; owner_name: string }>`
			SELECT id, name, description, users, users_max, owner_name FROM rooms WHERE users > 0 AND state <> 'invisible' ORDER BY users DESC, id LIMIT ${limit}`.execute(db())
	).rows.map((row) => ({ id: row.id, name: row.name, description: row.description, users: Number(row.users), max: Number(row.users_max), owner: row.owner_name })));

let topCache: { at: number; rows: { username: string; look: string; online: boolean; score: number }[] } | null = null;

/** The five players with the most achievement points, staff left out (as the leaderboards); kept a minute. */
export const topAchievers = async () => {
	if (topCache && Date.now() - topCache.at < 60_000) return topCache.rows;

	const minStaff = Number((await settings()).get('min_staff_rank')) || 4;
	const rows = await db()
		.selectFrom('users_settings as s')
		.innerJoin('users as u', 'u.id', 's.user_id')
		.select(['u.username', 'u.look', 'u.online', 's.achievement_score'])
		.where(notStaff('s.user_id', minStaff))
		.orderBy('s.achievement_score', 'desc')
		.limit(5)
		.execute();

	topCache = { at: Date.now(), rows: rows.map((row) => ({ username: row.username, look: row.look, online: shownOnline(row.username, row.online), score: Number(row.achievement_score) })) };
	return topCache.rows;
};

/**
 * The hotel in numbers for a front page (players, rooms, rooms with players in them, photos) and its newest players;
 * kept a minute. A table the emulator does not have counts as 0.
 */
export const hotelOverview = () =>
	memo('hotel-overview', 60_000, async () => {
		const count = (query: Promise<{ n: number | string }[]>) => query.then((rows) => Number(rows[0]?.n ?? 0)).catch(() => 0);
		const [players, rooms, activeRooms, photos, newest, newThisWeek] = await Promise.all([
			count(sql<{ n: number }>`SELECT COUNT(*) AS n FROM users`.execute(db()).then((result) => result.rows)),
			count(sql<{ n: number }>`SELECT COUNT(*) AS n FROM rooms`.execute(db()).then((result) => result.rows)),
			count(sql<{ n: number }>`SELECT COUNT(*) AS n FROM rooms WHERE users > 0 AND state <> 'invisible'`.execute(db()).then((result) => result.rows)),
			count(sql<{ n: number }>`SELECT COUNT(*) AS n FROM camera_web WHERE visible = 1`.execute(db()).then((result) => result.rows)),
			db()
				.selectFrom('users')
				.select(['username', 'look', 'account_created'])
				.orderBy('id', 'desc')
				.limit(5)
				.execute()
				.catch(() => []),
			count(sql<{ n: number }>`SELECT COUNT(*) AS n FROM users WHERE account_created >= UNIX_TIMESTAMP() - 7 * 86400`.execute(db()).then((result) => result.rows))
		]);
		return {
			players,
			rooms,
			activeRooms,
			photos,
			/** Players who joined in the last seven days. */
			newThisWeek,
			/** The latest players to check in, newest first (account_created: seconds). */
			newestPlayers: newest.map((row) => ({ username: row.username, look: row.look, joinedAt: Number(row.account_created) || 0 }))
		};
	});
