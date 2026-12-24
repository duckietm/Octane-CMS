import { error, redirect } from '@sveltejs/kit';
import { isDj, radioOnSite, schedule } from '#lib/server/radio.ts';
import type { PageServerLoad } from './$types';

/** The hotel radio: who is live, the shows of the coming week and requests to the DJ (Theme settings → Radio). */
export const load: PageServerLoad = async ({ locals }) => {
	if (!(await radioOnSite())) error(404, 'Not found');
	if (!locals.user) redirect(303, '/');
	const [shows, dj] = await Promise.all([schedule(7), isDj(locals.user)]);
	return { shows, dj };
};
