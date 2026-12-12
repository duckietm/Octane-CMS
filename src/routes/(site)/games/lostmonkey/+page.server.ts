import { error } from '@sveltejs/kit';
import { gamesOn, ownScore, topPlayers } from '#lib/server/games/index.ts';
import type { PageServerLoad } from './$types';

/** Lost Monkey: the game itself asks /api/games/lostmonkey (and its Copy Writer tables); the page brings the best players and your own score. */
export const load: PageServerLoad = async ({ locals }) => {
	if (!(await gamesOn())) error(404, 'Not found');

	return { top: await topPlayers('lostmonkey', 10), score: locals.user ? await ownScore('lostmonkey', locals.user.id) : null };
};
