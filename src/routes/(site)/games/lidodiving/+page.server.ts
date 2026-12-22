import { error } from '@sveltejs/kit';
import { gamesOn, ownScore, topPlayers } from '#lib/server/games/index.ts';
import type { PageServerLoad } from './$types';

/** Lido Diving: the game itself asks /api/games/lidodiving; the page brings the best players and your own score. */
export const load: PageServerLoad = async ({ locals }) => {
	if (!(await gamesOn())) error(404, 'Not found');

	return { top: await topPlayers('lidodiving', 10), score: locals.user ? await ownScore('lidodiving', locals.user.id) : null };
};
