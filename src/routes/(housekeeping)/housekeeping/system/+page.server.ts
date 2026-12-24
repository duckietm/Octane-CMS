import { fail } from '@sveltejs/kit';
import { playersInGames } from '#lib/server/games/index.ts';
import { audit } from '#lib/server/housekeeping/audit.ts';
import { systemStatus } from '#lib/server/housekeeping/system.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import { cancelRestart, planRestart, RESTART_MINUTES, restartAt } from '#lib/server/restart.ts';
import type { Actions, PageServerLoad } from './$types';

/** Status: each check is its own promise, so each card shows as soon as its answer comes. */
export const load: PageServerLoad = ({ depends }) => {
	depends('housekeeping:status');
	return { ...systemStatus(), restart: { at: restartAt(), inGames: playersInGames(), minutes: [...RESTART_MINUTES] } };
};

export const actions: Actions = {
	/** Announces a restart to the players in the games; staff restart the website themselves when the time is up. */
	restart: async (event) => {
		const minutes = Number((await event.request.formData()).get('minutes'));
		if (planRestart(minutes) === null) return fail(422, { error: translate(event.locals.locale, 'Choose one of the options.') });
		await audit(event, 'restart.announced', null, { minutes });
		return { success: translate(event.locals.locale, 'The players are warned.') };
	},
	cancelRestart: async (event) => {
		cancelRestart();
		await audit(event, 'restart.cancelled', null);
		return { success: translate(event.locals.locale, 'The warning is gone. New games are open again.') };
	}
};
