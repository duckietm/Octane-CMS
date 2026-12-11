import { sql } from 'kysely';
import { db } from '../database';
import { themeValues } from '../themeSettings';
import { themeName } from '#lib/theme.ts';
import { FastFoodTables } from './fastFood';
import { plateDropTables } from './plateDrop';

/** The games of the Games page. A game's key is its address (/games/<key>) and its name in the scores. */
export const GAMES = [
	{
		key: 'plate-drop',
		name: 'Plate Drop',
		players: '2-4',
		text: 'Drop your dishes from the sky and open the parachute at the very last moment. The first to serve them all wins.'
	},
	{
		key: 'fastfood',
		name: 'Fast Food',
		players: '2-3',
		text: 'The diners are starving! Drop their plates from up high and open the parachute as late as you dare: too late and the food is lost. The first to serve all their plates wins.'
	}
] as const;

export type GameKey = (typeof GAMES)[number]['key'];

/** Whether the theme in use has the games switched on (housekeeping: Theme settings → Games). */
export const gamesOn = async (): Promise<boolean> => (await themeValues())[themeName]?.games === '1';

/** Counts a finished game for its human players: one more played, a win for the winner, their points. */
export const recordResult = async (game: GameKey, winner: number | number[], players: { id: number; points: number }[]): Promise<void> => {
	const winners = Array.isArray(winner) ? winner : [winner];
	for (const player of players.filter((each) => each.id > 0)) {
		const won = winners.includes(player.id) ? 1 : 0;
		await sql`INSERT INTO octane_cms_game_scores (game, user_id, played, wins, points) VALUES (${game}, ${player.id}, 1, ${won}, ${player.points})
			ON DUPLICATE KEY UPDATE played = played + 1, wins = wins + ${won}, points = points + ${player.points}`.execute(db());
	}
};

export const topPlayers = async (game: GameKey, limit = 10) =>
	(
		await sql<{ username: string; look: string; played: number; wins: number; points: number }>`
			SELECT u.username, u.look, s.played, s.wins, s.points FROM octane_cms_game_scores s JOIN users u ON u.id = s.user_id
			WHERE s.game = ${game} ORDER BY s.wins DESC, s.points DESC, s.played ASC LIMIT ${limit}`.execute(db())
	).rows.map((row) => ({ username: row.username, look: row.look, played: Number(row.played), wins: Number(row.wins), points: Number(row.points) }));

/** A player's own line of a game's scores. */
export const ownScore = async (game: GameKey, userId: number) => {
	const row = await db().selectFrom('octane_cms_game_scores').select(['played', 'wins', 'points']).where('game', '=', game).where('user_id', '=', userId).executeTakeFirst();
	return { played: Number(row?.played ?? 0), wins: Number(row?.wins ?? 0), points: Number(row?.points ?? 0) };
};

// A game played to the end is counted; a failure to write it never disturbs the table.
plateDropTables.onFinish = (result) => {
	void recordResult('plate-drop', result.winner, result.players.map((player) => ({ id: player.id, points: player.served }))).catch((cause) => console.error('[games] could not save a Plate Drop result:', (cause as Error).message));
};

/** The Fast Food games of this server; a game played to the end is counted (its stars are the points). */
export const fastFoodTables = new FastFoodTables(Math.random, (result) => {
	const winners = result.players.filter((player) => player.won).map((player) => player.id);
	void recordResult('fastfood', winners, result.players.map((player) => ({ id: player.id, points: player.stars }))).catch((cause) => console.error('[games] could not save a Fast Food result:', (cause as Error).message));
});

export { plateDropTables };
