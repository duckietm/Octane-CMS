import { fail } from '@sveltejs/kit';
import { clientIp } from '#lib/server/auth/login.ts';
import { APPEAL_MAX, APPEAL_MIN, AppealError, appealsFor, appealState, submitAppeal } from '#lib/server/banAppeals.ts';
import { activeAccountBan, activeIpBan } from '#lib/server/bans.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import { hit } from '#lib/server/ratelimit.ts';
import type { Actions, PageServerLoad, RequestEvent } from './$types';

const banOf = async (event: RequestEvent) => (event.locals.user ? await activeAccountBan(event.locals.user.id) : null) ?? (await activeIpBan(clientIp(event)));

/** Only reached while a ban runs (the access rules send everyone else away). A signed-in player may appeal it. */
export const load: PageServerLoad = async (event) => {
	const ban = await banOf(event);
	const user = event.locals.user;

	return {
		ban,
		appeal: user && ban ? { state: appealState(await appealsFor(user.id, ban.id)), min: APPEAL_MIN, max: APPEAL_MAX } : null
	};
};

export const actions: Actions = {
	appeal: async (event) => {
		const user = event.locals.user;
		const ban = await banOf(event);

		if (!user || !ban) return fail(403, { appealError: translate(event.locals.locale, 'Only a banned player who is signed in can appeal.') });

		// One at a time: two clicks would both find no appeal yet and make two.
		if (!hit(`appeal:${user.id}`, 1, 5_000)) return fail(429, { appealError: translate(event.locals.locale, 'Too many attempts. Please wait a minute and try again.') });

		try {
			await submitAppeal(user.id, ban, String((await event.request.formData()).get('message') ?? ''));
		} catch (problem) {
			if (problem instanceof AppealError) return fail(422, { appealError: translate(event.locals.locale, problem.message) });
			throw problem;
		}

		return { appealSent: true };
	}
};
