import { redirect } from '@sveltejs/kit';
import { load as siteLoad } from '../../../../(site)/games/lostmonkey/+page.server';
import type { PageServerLoad } from './$types';

/** The same page without the website around it: shown in a window over the game client (the client's button bar). */
export const load: PageServerLoad = async (event) => {
	if (!event.locals.user) redirect(303, '/');
	event.setHeaders({ 'cache-control': 'no-store' });
	return siteLoad(event as unknown as Parameters<typeof siteLoad>[0]);
};
