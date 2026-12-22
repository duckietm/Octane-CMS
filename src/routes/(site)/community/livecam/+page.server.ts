import { error, redirect } from '@sveltejs/kit';
import { themeValues } from '#lib/server/themeSettings.ts';
import { themeName } from '#lib/theme.ts';
import type { PageServerLoad } from './$types';

/** The hotel livecam (Theme settings → Livecam). The ticket is only asked for once the player starts it: /game/livecam. */
export const load: PageServerLoad = async ({ locals }) => {
	if ((await themeValues())[themeName]?.livecam !== '1') error(404, 'Not found');
	if (!locals.user) redirect(303, '/');

	return {};
};
