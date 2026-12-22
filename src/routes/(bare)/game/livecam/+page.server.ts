import { error, redirect } from '@sveltejs/kit';
import { livecamUrl } from '#lib/server/livecam.ts';
import { hit } from '#lib/server/ratelimit.ts';
import { themeValues } from '#lib/server/themeSettings.ts';
import { themeName } from '#lib/theme.ts';
import type { PageServerLoad } from './$types';

/** Plain HTML, and every visit asks the emulator for a new one-time ticket. */
export const csr = false;

/**
 * The hotel livecam for signed-in users: the rooms of the emulator's livecam_rooms list, one at a time, watch-only.
 * A theme shows it with `<iframe src="/game/livecam">` (as /community/livecam does) or links to it.
 */
export const load: PageServerLoad = async (event) => {
	if ((await themeValues())[themeName]?.livecam !== '1') error(404, 'Not found');

	const user = event.locals.user;

	if (!user) redirect(303, '/');

	event.setHeaders({ 'cache-control': 'no-store' });

	// Reloading over and over would fill the emulator with tickets.
	if (!hit(`livecam:${user.id}`, 10, 60_000)) return { livecamUrl: null, busy: true };

	return { livecamUrl: await livecamUrl(user.id), busy: false };
};
