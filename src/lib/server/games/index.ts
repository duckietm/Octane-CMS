import { sql } from 'kysely';
import { deliverReward } from '../battlePass';
import { db } from '../database';
import { RconOutcomeUnknownError, RconUnreachableError, sendCommand } from '../rcon';
import { themeValues } from '../themeSettings';
import { themeName } from '#lib/theme.ts';
import { progressAchievements } from './achievements';
import { FastFoodTables } from './fastFood';
import { LidoPools } from './lidoDiving';
import { LostMonkeyIslands } from './lostMonkey';
import { snowAchievements } from './snowAchievements';
import { SnowTables } from './snowStorm';
import { SplashDuelTables } from './splashDuel';
import { SplatArenaTables } from './splatArena';
import { LOSTMONKEY_PET_TYPE } from '#lib/games/lostMonkey.ts';

/** The games of the Games page. A game's key is its address (/games/<key>) and its name in the scores. */
export const GAMES = [
	{
		key: 'fastfood',
		name: 'Fast Food',
		players: '2-3',
		text: 'The diners are starving! Drop their plates from up high and open the parachute as late as you dare: too late and the food is lost. The first to serve all their plates wins.'
	},
	{
		key: 'lostmonkey',
		name: 'Lost Monkey',
		players: '1',
		text: "A little monkey is lost on a desert island! Feed him, wash him, let him sleep, win coins in the island's games and build a rocket to fly him home."
	},
	{
		key: 'splashduel',
		name: 'Splash Duel',
		players: '2',
		text: 'A pillow fight on a plank over the pool! Swing, block and keep your balance: the first to knock the other into the water wins the round.'
	},
	{
		key: 'splatarena',
		name: 'Battle Ball',
		players: '1-12',
		text: 'Bounce over the floating arena and paint every tile you land on in your colour! Land three times to lock a tile for good, grab the power-ups and own the most of the arena when the time is up.'
	},
	{
		key: 'lidodiving',
		name: 'Lido Diving',
		players: '1-30',
		text: "Change into your swimwear, take the lift to the high board and show the jury your best tricks. The hotel's oldest game, and it is free!"
	},
	{
		key: 'snowstorm',
		name: 'SnowStorm',
		players: '1-10',
		text: 'A snowball fight between two teams! Make snowballs, hide behind the trees and the ice and hit the others until they lie in the snow. The team with the most points wins.'
	}
] as const;

export type GameKey = (typeof GAMES)[number]['key'];

/** Whether the theme in use has the games switched on (housekeeping: Theme settings → Games). */
export const gamesOn = async (): Promise<boolean> => (await themeValues())[themeName]?.games === '1';

/**
 * The games a day that count in a player's scores, per game: far more than anyone plays for fun, so a script that
 * plays all day (or two accounts that let each other win) can not climb the scores without end. The games beyond
 * still play, and the island's coins have their own daily limit.
 */
export const DAILY_SCORED = 30;
let cleanedDay = 0;

/**
 * Whether this game of this player still counts today (and counts it). Kept in the database, so a restart of the
 * website does not start the day again. One UPDATE decides, so games that end at the same moment can not both take
 * the last place.
 */
export const countsToday = async (game: GameKey, userId: number, now = Date.now()): Promise<boolean> => {
	const day = Math.floor(now / 86_400_000);
	if (day !== cleanedDay) {
		cleanedDay = day;
		await sql`DELETE FROM octane_cms_game_days WHERE day < ${day - 1}`.execute(db());
	}
	await sql`INSERT IGNORE INTO octane_cms_game_days (user_id, game, day, played) VALUES (${userId}, ${game}, ${day}, 0)`.execute(db());
	const taken = await sql`UPDATE octane_cms_game_days SET played = played + 1 WHERE user_id = ${userId} AND game = ${game} AND day = ${day} AND played < ${DAILY_SCORED}`.execute(db());
	return Number(taken.numAffectedRows ?? 0) === 1;
};

/** Counts a finished game for its human players: one more played, a win for the winner, their points. Returns who it counted for. */
export const recordResult = async (game: GameKey, winner: number | number[], players: { id: number; points: number }[]): Promise<Set<number>> => {
	const winners = Array.isArray(winner) ? winner : [winner];
	const counted: typeof players = [];
	for (const each of players) if (each.id > 0 && (await countsToday(game, each.id))) counted.push(each);
	for (const player of counted) {
		const won = winners.includes(player.id) ? 1 : 0;
		await sql`INSERT INTO octane_cms_game_scores (game, user_id, played, wins, points) VALUES (${game}, ${player.id}, 1, ${won}, ${player.points})
			ON DUPLICATE KEY UPDATE played = played + 1, wins = wins + ${won}, points = points + ${player.points}`.execute(db());
	}
	return new Set(counted.map((player) => player.id));
};

export const topPlayers = async (game: GameKey, limit = 10) =>
	(
		await sql<{ username: string; look: string; played: number; wins: number; points: number }>`
			SELECT u.username, u.look, s.played, s.wins, s.points FROM octane_cms_game_scores s JOIN users u ON u.id = s.user_id
			WHERE s.game = ${game} ORDER BY s.wins DESC, s.points DESC, s.played ASC LIMIT ${limit}`.execute(db())
	).rows.map((row) => ({ username: row.username, look: row.look, played: Number(row.played), wins: Number(row.wins), points: Number(row.points) }));

/** How many have played a game (counted on the scores). */
export const scoredPlayers = async (game: GameKey): Promise<number> =>
	Number((await sql<{ total: number }>`SELECT COUNT(*) AS total FROM octane_cms_game_scores WHERE game = ${game} AND played > 0`.execute(db())).rows[0]?.total ?? 0);

/** A player's place in a game's scores, ranked as topPlayers ranks them (null: never played it). */
export const ownRank = async (game: GameKey, userId: number): Promise<number | null> => {
	const row = (
		await sql<{ place: number }>`
			SELECT COUNT(*) + 1 AS place FROM octane_cms_game_scores s
			JOIN octane_cms_game_scores me ON me.game = s.game AND me.user_id = ${userId} AND me.played > 0
			WHERE s.game = ${game} AND s.user_id <> me.user_id
				AND (s.wins > me.wins OR (s.wins = me.wins AND (s.points > me.points OR (s.points = me.points AND s.played < me.played))))`.execute(db())
	).rows[0];
	const played = await db().selectFrom('octane_cms_game_scores').select('played').where('game', '=', game).where('user_id', '=', userId).executeTakeFirst();
	return played && Number(played.played) > 0 ? Number(row?.place ?? 1) : null;
};

/** A player's own line of a game's scores. */
export const ownScore = async (game: GameKey, userId: number) => {
	const row = await db().selectFrom('octane_cms_game_scores').select(['played', 'wins', 'points']).where('game', '=', game).where('user_id', '=', userId).executeTakeFirst();
	return { played: Number(row?.played ?? 0), wins: Number(row?.wins ?? 0), points: Number(row?.points ?? 0) };
};

/** The Fast Food games of this server; a game played to the end is counted (its stars are the points). */
export const fastFoodTables = new FastFoodTables(Math.random, (result) => {
	const winners = result.players.filter((player) => player.won).map((player) => player.id);
	void recordResult('fastfood', winners, result.players.map((player) => ({ id: player.id, points: player.stars }))).catch((cause) => console.error('[games] could not save a Fast Food result:', (cause as Error).message));
});

/** The Splash Duel games of this server; a match played to the end is counted (its rounds won are the points). */
export const splashDuelTables = new SplashDuelTables(Math.random, (result) => {
	const winners = result.players.filter((player) => player.won).map((player) => player.id);
	void recordResult('splashduel', winners, result.players.map((player) => ({ id: player.id, points: player.rounds }))).catch((cause) => console.error('[games] could not save a Splash Duel result:', (cause as Error).message));
});

/** The Splat Arena games of this server; a match played to the end is counted (the points of its tiles are the points), for the hotel's Battle Banzai achievements too. */
export const splatArenaTables = new SplatArenaTables(Math.random, (result) => {
	const winners = result.players.filter((player) => player.won).map((player) => player.id);
	void recordResult('splatarena', winners, result.players)
		.then(async (counted) => {
			for (const { id, won, locks } of result.players) if (counted.has(id) && locks !== undefined) await progressAchievements(id, { BattleBallPlayer: 1, BattleBallWinner: won ? 1 : 0, BattleBallTilesLocked: locks });
		})
		.catch((cause) => console.error('[games] could not save a Splat Arena result:', (cause as Error).message));
});

/** The SnowStorm games of this server; a match played to the end is counted (the points of a player's own hits are the points), for its achievements too. */
export const snowTables = new SnowTables(Math.random, (players) => {
	const winners = players.filter((player) => player.won).map((player) => player.id);
	void recordResult('snowstorm', winners, players)
		.then(async (counted) => {
			for (const { id, won, hits } of players) if (counted.has(id) && hits !== undefined) await progressAchievements(id, snowAchievements(won, hits));
		})
		.catch((cause) => console.error('[games] could not save a SnowStorm result:', (cause as Error).message));
});

/** Keeps a player's best of a game: of today, and (as day 0) of all time. */
export const keepBest = async (game: GameKey, userId: number, score: number, now = Date.now()): Promise<void> => {
	const day = Math.floor(now / 86_400_000);
	await sql`INSERT INTO octane_cms_game_bests (game, day, user_id, score) VALUES (${game}, ${day}, ${userId}, ${score}), (${game}, 0, ${userId}, ${score})
		ON DUPLICATE KEY UPDATE score = GREATEST(score, VALUES(score))`.execute(db());
	await sql`DELETE FROM octane_cms_game_bests WHERE game = ${game} AND day > 0 AND day < ${day}`.execute(db());
};

/** The best of a game on a day (0: ever), the best first. */
export const bestsOf = async (game: GameKey, day: number, limit: number) =>
	(
		await sql<{ userId: number; name: string; look: string; score: number }>`
			SELECT u.id AS userId, u.username AS name, u.look, b.score FROM octane_cms_game_bests b JOIN users u ON u.id = b.user_id
			WHERE b.game = ${game} AND b.day = ${day} ORDER BY b.score DESC, b.user_id LIMIT ${limit}`.execute(db())
	).rows.map((row) => ({ userId: Number(row.userId), name: row.name, look: row.look, score: Number(row.score) }));

/** The Lido: every dive that was tried is counted (the jury's points times ten are the points, a great dive is a win), and the best ones are kept; for its achievements too. */
export const lidoPools = new LidoPools(
	Math.random,
	({ userId, score, great, allTricks }) => {
		const points = Math.round(score * 10);
		const counted = recordResult('lidodiving', great ? userId : [], [{ id: userId, points }]).then(async (players) => {
			if (players.has(userId)) await progressAchievements(userId, { LidoDivingPlayed: 1, LidoDivingGreat: great ? 1 : 0, LidoDivingTricks: allTricks ? 1 : 0 });
		});
		void Promise.all([counted, keepBest('lidodiving', userId, points)]).catch((cause) => console.error('[games] could not save a Lido Diving score:', (cause as Error).message));
	},
	async () => {
		const day = Math.floor(Date.now() / 86_400_000);
		const [today, ever] = await Promise.all([bestsOf('lidodiving', day, 5), bestsOf('lidodiving', 0, 1)]);
		const jury = <T extends { score: number }>(dive: T): T => ({ ...dive, score: dive.score / 10 });
		return { day, today: today.map(jury), record: ever[0] ? { name: ever[0].name, look: ever[0].look, score: ever[0].score / 10 } : null };
	}
);

/** The Lost Monkey islands, kept in the database; a game of the island played to its end is counted (its score is the points). */
export const lostMonkeyIslands = new LostMonkeyIslands(
	{
		load: async (userId) => (await db().selectFrom('octane_cms_lostmonkey_islands').select('state').where('user_id', '=', userId).executeTakeFirst())?.state ?? null,
		save: async (userId, state) => {
			await sql`INSERT INTO octane_cms_lostmonkey_islands (user_id, state) VALUES (${userId}, ${state}) ON DUPLICATE KEY UPDATE state = VALUES(state)`.execute(db());
		}
	},
	(score) => {
		void recordResult('lostmonkey', score.won ? score.userId : [], [{ id: score.userId, points: score.score }]).catch((cause) => console.error('[games] could not save a Lost Monkey score:', (cause as Error).message));
	}
);

/** The level badges of Lost Monkey, given in the hotel as the monkey levels up (as a battle pass badge: never twice). */
lostMonkeyIslands.giveBadge = (userId, code) => deliverReward(userId, { type: 'badge', value: code, amount: 1, label: '' }, '');

/**
 * Runs a reward command in the hotel. True when the hotel gave it; false when the hotel can not be reached or does
 * not know the command (an emulator without givefurni / givepet): the caller then gives it through the database.
 * An answer that never came may still have given it: counted as given (and logged), so a retry can not give it twice.
 */
const hotelGives = async (command: string, data: Record<string, unknown>): Promise<boolean> => {
	try {
		const answer = await sendCommand(command, data);
		if (answer.status === 0) return true;
		if (answer.message.trim().toLowerCase() === 'unknown command') return false;
		throw new Error(`the hotel refused ${command}: ${answer.message}`);
	} catch (cause) {
		if (cause instanceof RconUnreachableError) return false;
		if (cause instanceof RconOutcomeUnknownError) {
			console.warn(`[games] ${command} for user ${String(data.user_id)} got no answer from the hotel; counted as given:`, cause.message);
			return true;
		}
		throw cause;
	}
};

/** A pet name the hotel takes: letters and digits only, 3 to 15 of them. */
export const lostMonkeyPetName = (name: string): string => {
	const letters = name.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 15);
	return letters.length >= 3 ? letters : 'Monkey';
};

/**
 * The monkey itself as a pet, in the player's pet inventory: through the hotel's givepet (a player in the hotel sees it
 * at once), else as the emulator writes a pet bought in the catalogue (seen the next time they enter the hotel).
 */
lostMonkeyIslands.givePet = async (userId, name, colour) => {
	const petName = lostMonkeyPetName(name);
	if (await hotelGives('givepet', { user_id: userId, type: LOSTMONKEY_PET_TYPE, race: colour, color: 'FFFFFF', name: petName })) return;
	await sql`INSERT INTO users_pets (user_id, room_id, name, race, type, color, experience, energy, respect, created)
		VALUES (${userId}, 0, ${petName}, ${colour}, ${LOSTMONKEY_PET_TYPE}, 'FFFFFF', 0, 100, 0, ${Math.floor(Date.now() / 1000)})`.execute(db());
};

/**
 * The furni of Lost Monkey, by their item name (each hotel has its own ids): straight into the inventory through the
 * hotel's givefurni, else as a battle pass furni (a gift for a player in the hotel, the inventory otherwise).
 */
lostMonkeyIslands.giveFurni = async (userId, item) => {
	if (await hotelGives('givefurni', { user_id: userId, item_name: item, amount: 1 })) return;
	const found = (await sql<{ id: number }>`SELECT id FROM items_base WHERE item_name = ${item} LIMIT 1`.execute(db())).rows[0];
	if (!found) throw new Error(`${item} is not in items_base`);
	await deliverReward(userId, { type: 'furni', value: String(found.id), amount: 1, label: '' }, 'Lost Monkey');
};

/** How many players are in a game that a restart of the website would stop (Lost Monkey's island itself is saved). */
export const playersInGames = (now = Date.now()): number =>
	fastFoodTables.playing(now) + splashDuelTables.playing(now) + splatArenaTables.playing(now) + snowTables.playing(now) + lidoPools.inside(now) + lostMonkeyIslands.playing(now);
