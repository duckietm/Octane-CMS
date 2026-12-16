import { error } from '@sveltejs/kit';
import { GAMES, gamesOn, ownRank, ownScore, scoredPlayers, topPlayers, type GameKey } from '#lib/server/games/index.ts';
import type { PageServerLoad } from './$types';

/** The highscores of every game: its 25 best players, how many have played it, and your own place. ?game= picks the game shown first. */
export const load: PageServerLoad = async ({ locals, url }) => {
	if (!(await gamesOn())) error(404, 'Not found');

	const asked = url.searchParams.get('game');
	const selected: GameKey = GAMES.find((game) => game.key === asked)?.key ?? GAMES[0].key;
	const user = locals.user;

	return {
		selected,
		boards: await Promise.all(
			GAMES.map(async (game) => ({
				key: game.key,
				name: game.name,
				top: await topPlayers(game.key, 25),
				players: await scoredPlayers(game.key),
				you: user ? { ...(await ownScore(game.key, user.id)), rank: await ownRank(game.key, user.id) } : null
			}))
		)
	};
};
