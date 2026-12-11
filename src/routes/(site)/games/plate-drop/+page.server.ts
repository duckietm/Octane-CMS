import { error } from '@sveltejs/kit';
import { gamesOn, ownScore, topPlayers } from '#lib/server/games/index.ts';
import type { PageServerLoad } from './$types';

/** Plate Drop: the game itself asks /api/games/plate-drop; the page brings the best players and your own score. */
export const load: PageServerLoad = async ({ locals }) => {
	if (!(await gamesOn())) error(404, 'Not found');

	return { top: await topPlayers('plate-drop', 10), score: locals.user ? await ownScore('plate-drop', locals.user.id) : null };
};
