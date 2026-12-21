import { fail } from '@sveltejs/kit';
import { pendingAppealCount } from '#lib/server/banAppeals.ts';
import { audit } from '#lib/server/housekeeping/audit.ts';
import { banById, banList, endBanRow, pageOf, type BanFilter } from '#lib/server/housekeeping/moderation.ts';
import { StaffActionError, unbanUser } from '#lib/server/housekeeping/users.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import type { Actions, PageServerLoad } from './$types';

const FILTERS: BanFilter[] = ['active', 'expired', 'all'];

export const load: PageServerLoad = async ({ url }) => {
	const requested = url.searchParams.get('show') as BanFilter | null;
	const filter = requested && FILTERS.includes(requested) ? requested : 'active';
	const search = (url.searchParams.get('q') ?? '').trim().slice(0, 50);
	const page = pageOf(url.searchParams.get('page'));

	return { filter, search, page, appeals: await pendingAppealCount(), ...(await banList(filter, search, page)) };
};

export const actions: Actions = {
	lift: async (event) => {
		const t = (text: string) => translate(event.locals.locale, text);
		const ban = await banById(Number((await event.request.formData()).get('id')) || 0);

		if (!ban) return fail(404, { error: t('Not found') });

		try {
			// The player's bans through the emulator (or the database), then this row in case it is one the emulator does not lift.
			await unbanUser({ id: event.locals.user!.id, rank: event.locals.user!.rank }, ban.user_id);
			await endBanRow(ban.id);
			await audit(event, 'ban.lift', ban.id, { user_id: ban.user_id });
		} catch (problem) {
			if (problem instanceof StaffActionError) return fail(422, { error: t(problem.message) });
			throw problem;
		}

		return { success: t('The ban has been lifted.') };
	}
};
