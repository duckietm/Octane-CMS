import { error } from '@sveltejs/kit';
import { GAMES, fastFoodTables, gamesOn, lostMonkeyIslands, splashDuelTables, topPlayers } from '#lib/server/games/index.ts';
import type { PageServerLoad } from './$types';

/** The games (Theme settings → Games): every game with how many play it right now and its best player. */
export const load: PageServerLoad = async () => {
	if (!(await gamesOn())) error(404, 'Not found');

	return {
		games: await Promise.all(
			GAMES.map(async (game) => ({
				...game,
				open: game.key === 'fastfood' ? fastFoodTables.open() : game.key === 'splashduel' ? splashDuelTables.open() : lostMonkeyIslands.playing(),
				best: (await topPlayers(game.key, 1))[0] ?? null
			}))
		)
	};
};
