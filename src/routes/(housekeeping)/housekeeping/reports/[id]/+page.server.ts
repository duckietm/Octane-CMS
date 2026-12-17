import { error, fail } from '@sveltejs/kit';
import type { RequestEvent } from './$types';
import { audit } from '#lib/server/housekeeping/audit.ts';
import { readConversation, reportAction, reportDetail, type ReportActionResult, type ReportVerdict } from '#lib/server/housekeeping/reports.ts';
import { isTopRank } from '#lib/server/housekeeping/users.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import { hasPermission } from '#lib/server/permissions.ts';
import { rconReachable } from '#lib/server/rcon.ts';
import type { Actions, PageServerLoad } from './$types';

const reportId = (raw: string) => {
	const id = Number(raw);
	return Number.isInteger(id) && id > 0 ? id : null;
};

/** One report, what surrounds it, and whether the emulator can act on it now. */
export const load: PageServerLoad = async ({ params, locals }) => {
	const id = reportId(params.id);
	const detail = id ? await reportDetail(id) : null;
	if (!detail) error(404, 'Not found');
	const [live, mayReadPrivate, mayBan] = await Promise.all([rconReachable(), hasPermission(locals.user, 'housekeeping_chatlogs_private'), hasPermission(locals.user, 'housekeeping_bans')]);
	return { ...detail, live, mayReadPrivate, mayBan };
};

const OUTCOME: Record<Exclude<ReportActionResult, 'done'>, string> = {
	unreachable: 'The emulator cannot be reached right now, so nothing changed. Try again when it is running.',
	refused: 'The emulator refused: the report may have been handled in the game already. Reload the page.',
	unknown: 'The emulator did not answer in time: it may have done it. Reload the page before trying again.'
};

const act = async (event: RequestEvent, kind: 'take' | 'release' | 'close') => {
	const t = (text: string) => translate(event.locals.locale, text);
	const id = reportId(event.params.id);
	if (!id) return fail(404, { error: t('Not found') });
	let verdict: ReportVerdict | null = null;
	if (kind === 'close') {
		const raw = String((await event.request.formData()).get('verdict') ?? '');
		if (raw !== 'resolved' && raw !== 'useless' && raw !== 'abusive') return fail(422, { error: t('Choose how the report ends.') });
		verdict = raw;
	}
	const result =
		kind === 'take'
			? await reportAction({ kind, id, moderatorId: event.locals.user!.id })
			: kind === 'release'
				? await reportAction({ kind, id })
				: await reportAction({ kind, id, verdict: verdict! });
	if (result !== 'done')
		return fail(result === 'unreachable' ? 503 : 409, {
			error: t(OUTCOME[result])
		});
	await audit(event, `report.${kind}`, id, verdict ? { verdict } : null);
	return {
		success: t(kind === 'take' ? 'The report is yours now.' : kind === 'release' ? 'Report released.' : 'Report closed.')
	};
};

export const actions: Actions = {
	take: (event) => act(event, 'take'),
	release: (event) => act(event, 'release'),
	close: (event) => act(event, 'close'),
	/** The private messages between the two players, on purpose and logged, under the chat logs' rank rule. */
	conversation: async (event) => {
		const t = (text: string) => translate(event.locals.locale, text);
		const rank = event.locals.user!.rank;
		if (!(await hasPermission(event.locals.user, 'housekeeping_chatlogs_private'))) return fail(403, { error: t('You do not have permission to do this.') });
		const id = reportId(event.params.id);
		if (!id) return fail(404, { error: t('Not found') });
		const result = await readConversation(id, (await isTopRank(rank)) ? null : rank);
		if (!result.ok) {
			if (result.reason === 'rank') {
				await audit(event, 'chatlog.private.refused', `report #${id}`, {
					reason: 'rank'
				});
				return fail(403, {
					error: t('You cannot read the private messages of a player of your rank or higher.')
				});
			}
			return fail(404, {
				error: t('This report is not about another player.')
			});
		}
		await audit(event, 'chatlog.private.view', `report #${id}`, {
			lines: result.lines.length
		});
		return { conversation: result.lines };
	}
};
