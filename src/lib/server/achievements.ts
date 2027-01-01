import { notStaff } from './rankings';
import { sql } from 'kysely';
import { db } from './database';
import { readExternalTexts } from './drawnBadges';
import { memo } from './memo';
import { isTruthy, settings } from './settings';

/**
 * Achievements on the website (/community/achievements): the emulator's achievements (table achievements, a row per
 * level) and each player's progress (users_achievements; the level follows from the progress, as in the emulator:
 * the highest level whose progress_needed is reached). Names and descriptions come from the client's
 * ExternalTexts.json (badge_name_ACH_<name><level>), else from the achievement's own name.
 */

export const CATEGORIES = ['identity', 'explore', 'music', 'social', 'games', 'room_builder', 'pets', 'tools', 'events'] as const;
export type Category = (typeof CATEGORIES)[number];

interface Level {
	level: number;
	needed: number;
	points: number;
}

interface Definition {
	name: string;
	category: Category;
	levels: Level[];
}

export interface PlayerAchievement {
	name: string;
	category: Category;
	title: string;
	description: string;
	/** The level reached (0 = not started), of maxLevel. */
	level: number;
	maxLevel: number;
	progress: number;
	/** Progress of the level reached and of the next one (null at the last level). */
	from: number;
	next: number | null;
	badge: string;
	/** Score earned with it so far, and what the next level adds. */
	points: number;
	nextPoints: number;
}

/** The achievements by name, levels in order (kept five minutes; an emulator without the table has none). */
const catalog = (): Promise<Definition[]> =>
	memo('achievements:catalog', 5 * 60_000, async () => {
		const rows = await db().selectFrom('achievements').select(['name', 'category', 'level', 'points', 'progress_needed']).orderBy('name').orderBy('level').execute().catch(() => []);
		const byName = new Map<string, Definition>();
		for (const row of rows) {
			const category = (CATEGORIES as readonly string[]).includes(row.category) ? (row.category as Category) : row.category === 'wired_games' ? 'games' : 'identity';
			const definition = byName.get(row.name) ?? byName.set(row.name, { name: row.name, category, levels: [] }).get(row.name)!;
			definition.levels.push({ level: Number(row.level), needed: Number(row.progress_needed), points: Number(row.points ?? 0) });
		}
		return [...byName.values()].filter((definition) => definition.levels.length > 0);
	});

/**
 * The ones nobody can get further with in the usual way: switched off, archived, out of season, or counted by wired in
 * some room only (any state of Polaris but 1). An emulator without that column has none.
 */
const archived = (): Promise<Set<string>> =>
	memo('achievements:archived', 5 * 60_000, async () => {
		const found = await sql<{ name: string }>`SELECT DISTINCT name FROM achievements WHERE state <> 1 OR category = 'wired_games'`.execute(db()).catch(() => null);
		return new Set((found?.rows ?? []).map((row) => row.name));
	});

/** What a player gets to see: everything, but for one that does not count any more only when they reached a level of it. */
export const isShown = (achievement: Pick<PlayerAchievement, 'name' | 'level'>, retired: ReadonlySet<string>): boolean => achievement.level > 0 || !retired.has(achievement.name);

/** The badge names and descriptions of the client (kept five minutes). */
const externalTexts = (): Promise<Map<string, string>> =>
	memo('achievements:texts', 5 * 60_000, async () => {
		const texts = (await readExternalTexts()) ?? {};
		return new Map(Object.entries(texts).filter((entry): entry is [string, string] => /^badge_(name|desc)_ACH_/.test(entry[0]) && typeof entry[1] === 'string'));
	});

/** "RoomEntry" → "Room Entry", for an achievement the client has no name for. */
export const spacedName = (name: string): string => name.replace(/_/g, ' ').replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').trim();

/** The level reached with this progress: the highest whose progress is reached (0 when none). */
export const levelFor = (levels: Level[], progress: number): number => (progress > 0 ? levels.filter((level) => progress >= level.needed).reduce((top, level) => Math.max(top, level.level), 0) : 0);

/** One achievement as a player sees it. */
export const describe = (definition: Definition, progress: number, texts: Map<string, string>, badgesPath: string): PlayerAchievement => {
	const level = levelFor(definition.levels, progress);
	const current = definition.levels.find((entry) => entry.level === level);
	const next = definition.levels.find((entry) => entry.level > level) ?? null;
	// The badge and texts of the level reached, or of the first level before it is started.
	const shown = current ?? definition.levels[0];
	const code = `ACH_${definition.name}${shown.level}`;
	const textOf = next ?? shown;
	const description = (texts.get(`badge_desc_ACH_${definition.name}${textOf.level}`) ?? '').replace(/%limit%/g, String(textOf.needed));
	return {
		name: definition.name,
		category: definition.category,
		title: texts.get(`badge_name_${code}`) ?? spacedName(definition.name),
		description,
		level,
		maxLevel: definition.levels.length,
		progress,
		from: current?.needed ?? 0,
		next: next?.needed ?? null,
		badge: `${badgesPath}${code}.gif`,
		points: definition.levels.filter((entry) => entry.level <= level).reduce((sum, entry) => sum + entry.points, 0),
		nextPoints: next?.points ?? 0
	};
};

export interface AchievementPlayer {
	id: number;
	username: string;
	look: string;
	motto: string;
	score: number;
	rank: number | null;
}

/** The player whose achievements are shown (by name), with their achievement score and place on the leaderboard. */
export const achievementPlayer = (username: string): Promise<AchievementPlayer | null> =>
	// Kept a minute: the leaderboard place is a count over every player.
	memo(`achievements:player:${username.slice(0, 50).toLowerCase()}`, 60_000, () => findPlayer(username));

const findPlayer = async (username: string): Promise<AchievementPlayer | null> => {
	const row = await db()
		.selectFrom('users as u')
		.leftJoin('users_settings as s', 's.user_id', 'u.id')
		.select(['u.id', 'u.username', 'u.look', 'u.motto', 'u.rank', 's.achievement_score'])
		.where('u.username', '=', username.slice(0, 50))
		.executeTakeFirst()
		.catch(() => undefined);
	if (!row) return null;
	const score = Number(row.achievement_score ?? 0);
	const minStaff = await staffRank();
	let rank: number | null = null;
	if (score > 0 && Number(row.rank) < minStaff) {
		const above = await db()
			.selectFrom('users_settings as s')
			.innerJoin('users as u', 'u.id', 's.user_id')
			.select(sql<number>`COUNT(*)`.as('n'))
			.where('s.achievement_score', '>', score)
			.where(notStaff('s.user_id', minStaff))
			.executeTakeFirst();
		rank = Number(above?.n ?? 0) + 1;
	}
	return { id: Number(row.id), username: row.username, look: row.look ?? '', motto: row.motto ?? '', score, rank };
};

/** Every achievement with this player's progress, by category, the started ones first, then by name. */
export const playerAchievements = async (userId: number): Promise<PlayerAchievement[]> => {
	const [definitions, retired, texts, values, rows] = await Promise.all([
		catalog(),
		archived(),
		externalTexts(),
		settings(),
		db().selectFrom('users_achievements').select(['achievement_name', 'progress']).where('user_id', '=', userId).execute().catch(() => [])
	]);
	const badgesPath = (values.get('badges_path') ?? '/c_images/album1584/').replace(/\/?$/, '/');
	const progress = new Map(rows.map((row) => [row.achievement_name, Number(row.progress)]));
	return definitions
		.map((definition) => describe(definition, progress.get(definition.name) ?? 0, texts, badgesPath))
		.filter((achievement) => isShown(achievement, retired))
		.sort((a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) || Number(b.level > 0) - Number(a.level > 0) || a.title.localeCompare(b.title));
};

/** Staff are left out of the leaderboard (as on the other leaderboards) unless leaderboard_show_staff is on. */
const staffRank = async (): Promise<number> => {
	const values = await settings();
	return isTruthy(values.get('leaderboard_show_staff')) ? Number.MAX_SAFE_INTEGER : Number(values.get('min_staff_rank')) || 4;
};

export interface ScoreEntry {
	username: string;
	look: string;
	score: number;
}

/** The best achievement scores (kept a minute). */
export const scoreLeaderboard = async (limit = 10): Promise<ScoreEntry[]> => {
	const minStaff = await staffRank();
	return memo(`achievements:top:${limit}:${minStaff}`, 60_000, async () => {
		const ranked = () =>
			db().selectFrom('users_settings as s').innerJoin('users as u', 'u.id', 's.user_id').where(notStaff('s.user_id', minStaff)).where('s.achievement_score', '>', 0);
		// The score of the last place, read along the score index; then only the players with at least that score are
		// sorted (with the earlier player first on a tie), instead of every player in the hotel.
		const last = await ranked().select('s.achievement_score').orderBy('s.achievement_score', 'desc').limit(1).offset(limit - 1).executeTakeFirst();
		const rows = await ranked()
			.select(['u.username', 'u.look', 's.achievement_score'])
			.$if(!!last, (query) => query.where('s.achievement_score', '>=', last!.achievement_score))
			.orderBy('s.achievement_score', 'desc')
			.orderBy('u.id')
			.limit(limit)
			.execute();
		return rows.map((row) => ({ username: row.username, look: row.look ?? '', score: Number(row.achievement_score) }));
	});
};
