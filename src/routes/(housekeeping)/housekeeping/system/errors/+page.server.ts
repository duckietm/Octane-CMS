import { fail } from '@sveltejs/kit';
import { groupErrors, markHandled, readErrors } from '#lib/server/errorLog.ts';
import { audit } from '#lib/server/housekeeping/audit.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import type { Actions, PageServerLoad } from './$types';

/** System → Errors: the last seven days of website errors, one entry per kind, open ones first. */
export const load: PageServerLoad = async () => {
	const { records, truncated } = await readErrors();
	return { groups: groupErrors(records), truncated };
};

export const actions: Actions = {
	/** One kind: every fingerprint it has (an older entry may carry its own). */
	handled: async (event) => {
		const fingerprints = String((await event.request.formData()).get('fingerprints') ?? '').split(',').filter(Boolean).slice(0, 1000);
		const marked = await markHandled(fingerprints);
		if (marked === 0) return fail(404, { error: translate(event.locals.locale, 'That error is no longer kept.') });
		await audit(event, 'error.handled', fingerprints[0] ?? null, marked > 1 ? { kinds: marked } : null);
		return { success: translate(event.locals.locale, 'Marked as handled. It comes back if it happens again.') };
	},
	/** Every open kind at once. */
	allHandled: async (event) => {
		const { records } = await readErrors();
		const open = groupErrors(records).filter((group) => !group.handled).flatMap((group) => group.fingerprints);
		const marked = await markHandled(open);
		await audit(event, 'error.handled_all', null, { kinds: marked });
		return { success: translate(event.locals.locale, 'Marked as handled. It comes back if it happens again.') };
	}
};
