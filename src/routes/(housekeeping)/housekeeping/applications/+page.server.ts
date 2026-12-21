import { error, fail } from '@sveltejs/kit';
import { canUse } from '#lib/server/housekeeping/access.ts';
import { applicationList, ApplicationReviewError, mayPromote, promoteFromApplication, reviewApplication, STATUSES, type Status } from '#lib/server/housekeeping/applications.ts';
import { audit } from '#lib/server/housekeeping/audit.ts';
import { isTopRank, StaffActionError } from '#lib/server/housekeeping/users.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url, locals }) => {
	const requested = url.searchParams.get('status') ?? 'pending';
	const status = requested === 'all' || (STATUSES as readonly string[]).includes(requested) ? (requested as Status | 'all') : 'pending';
	const actor = locals.user!;
	// Giving a rank is a change on the player's page, so it needs that section too.
	const canRank = await canUse(actor, 'users');
	const actorTop = canRank && (await isTopRank(actor.rank));

	return {
		status,
		applications: (await applicationList(status)).map((application) => ({
			...application,
			mayPromote:
				canRank &&
				application.status !== 'rejected' &&
				mayPromote({ actorId: actor.id, actorRank: actor.rank, actorTop, userId: application.userId, userRank: application.userRank, rankId: application.rankId })
		}))
	};
};

const review = (decision: 'approved' | 'rejected') => async (event: Parameters<Actions[string]>[0]) => {
	const id = Number((await event.request.formData()).get('id'));

	try {
		const row = await reviewApplication(event.locals.user!.id, id, decision);
		await audit(event, `application.${decision === 'approved' ? 'approve' : 'reject'}`, id, { user_id: row.user_id, team_id: row.team_id });
	} catch (problem) {
		if (problem instanceof ApplicationReviewError) return fail(422, { error: translate(event.locals.locale, problem.message) });
		throw problem;
	}

	return { success: translate(event.locals.locale, decision === 'approved' ? 'The application has been approved.' : 'The application has been rejected.') };
};

const promote: Actions[string] = async (event) => {
	if (!(await canUse(event.locals.user, 'users'))) error(403);

	const id = Number((await event.request.formData()).get('id'));

	try {
		const change = await promoteFromApplication({ id: event.locals.user!.id, rank: event.locals.user!.rank }, id);
		await audit(event, 'application.promote', id, change);
	} catch (problem) {
		if (problem instanceof ApplicationReviewError || problem instanceof StaffActionError) return fail(422, { error: translate(event.locals.locale, problem.message) });
		throw problem;
	}

	return { success: translate(event.locals.locale, 'The application has been approved and the rank given.') };
};

export const actions: Actions = { approve: review('approved'), reject: review('rejected'), promote };
