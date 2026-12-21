import { fail } from '@sveltejs/kit';
import { APPEAL_STATUSES, AppealError, appealList, decideAppeal, REPLY_MAX, RETRY_DAYS, type AppealStatus } from '#lib/server/banAppeals.ts';
import { audit } from '#lib/server/housekeeping/audit.ts';
import { cannedReplies } from '#lib/server/housekeeping/cannedReplies.ts';
import { StaffActionError } from '#lib/server/housekeeping/users.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import type { Actions, PageServerLoad, RequestEvent } from './$types';

export const load: PageServerLoad = async ({ url, locals }) => {
	const requested = url.searchParams.get('status') ?? 'pending';
	const status = requested === 'all' || (APPEAL_STATUSES as readonly string[]).includes(requested) ? (requested as AppealStatus | 'all') : 'pending';

	return {
		status,
		retryDays: RETRY_DAYS,
		replyMax: REPLY_MAX,
		cannedReplies: await cannedReplies('appeals'),
		// Only a player below one's own rank can be unbanned (or refused) by a staff member.
		appeals: (await appealList(status)).map((appeal) => ({ ...appeal, mayDecide: appeal.status === 'pending' && appeal.userRank !== null && appeal.userRank < locals.user!.rank }))
	};
};

const decide = (accept: boolean) => async (event: RequestEvent) => {
	const form = await event.request.formData();
	const id = Number(form.get('id')) || 0;
	const reply = String(form.get('reply') ?? '');

	try {
		const change = await decideAppeal({ id: event.locals.user!.id, rank: event.locals.user!.rank }, id, accept ? { accept: true, reply } : { accept: false, reply, retryDays: Number(form.get('retry')) || 0 });
		await audit(event, accept ? 'ban.appeal.accept' : 'ban.appeal.reject', id, change);
	} catch (problem) {
		if (problem instanceof AppealError || problem instanceof StaffActionError) return fail(422, { error: translate(event.locals.locale, problem.message) });
		throw problem;
	}

	return { success: translate(event.locals.locale, accept ? 'The appeal has been accepted and the ban lifted.' : 'The appeal has been rejected.') };
};

export const actions: Actions = { accept: decide(true), reject: decide(false) };
