import { error, fail, redirect } from '@sveltejs/kit';
import { audit } from '#lib/server/housekeeping/audit.ts';
import { deletePoll, pollForEdit, pollInput, savePoll } from '#lib/server/housekeeping/polls.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import type { Actions, PageServerLoad } from './$types';

/** One poll's editor and results; `new` starts an empty one. */
export const load: PageServerLoad = async ({ params }) => {
	if (params.id === 'new') return { poll: null };
	const id = Number(params.id);
	if (!Number.isInteger(id) || id < 1) error(404, 'Not found');
	const poll = await pollForEdit(id);
	if (!poll) error(404, 'Not found');
	return { poll };
};

const REFUSALS: Record<string, string> = {
	choices: 'A choice question needs at least two choices.',
	duplicate: 'Each choice may appear only once.',
	dates: 'The poll must close after it opens.',
	missing: 'That poll no longer exists.',
	invalid: 'The poll could not be saved. Check every field and try again.'
};

export const actions: Actions = {
	/** The poll arrives as JSON (its questions are a list the page builds); the schema checks all of it. */
	save: async (event) => {
		const t = (text: string) => translate(event.locals.locale, text);
		const id = event.params.id === 'new' ? null : Number(event.params.id);
		if (id !== null && (!Number.isInteger(id) || id < 1)) return fail(404, { error: t(REFUSALS.missing!) });
		let raw: unknown;
		try {
			raw = JSON.parse(String((await event.request.formData()).get('poll') ?? ''));
		} catch {
			return fail(422, { error: t(REFUSALS.invalid!) });
		}
		const parsed = pollInput.safeParse(raw);
		if (!parsed.success) return fail(422, { error: t(parsed.error.issues.some((issue) => issue.message === 'dates') ? REFUSALS.dates! : REFUSALS.invalid!) });
		const saved = await savePoll(parsed.data, id, event.locals.user!.id);
		if (!saved.ok) return fail(422, { error: t(REFUSALS[saved.reason]!) });
		await audit(event, id === null ? 'poll.create' : 'poll.update', saved.id, { title: parsed.data.title, status: parsed.data.status });
		if (id === null) redirect(303, `/housekeeping/polls/${saved.id}?saved=1`);
		return { success: t(saved.locked ? 'Poll saved. Someone has voted, so its questions were kept as they were.' : 'Poll saved.') };
	},
	delete: async (event) => {
		const id = Number(event.params.id);
		if (!Number.isInteger(id) || id < 1 || !(await deletePoll(id))) return fail(404, { error: translate(event.locals.locale, REFUSALS.missing!) });
		await audit(event, 'poll.delete', id);
		redirect(303, '/housekeeping/polls');
	}
};
