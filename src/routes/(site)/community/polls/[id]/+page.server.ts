import { error, fail } from '@sveltejs/kit';
import { translate } from '#lib/server/i18n/translate.ts';
import { sitePoll, vote } from '#lib/server/polls.ts';
import { hit } from '#lib/server/ratelimit.ts';
import type { Actions, PageServerLoad } from './$types';

const pollId = (raw: string) => {
	const id = Number(raw);
	return Number.isInteger(id) && id > 0 ? id : null;
};

/** One poll: its questions to answer, or the results once they may be seen. */
export const load: PageServerLoad = async ({ params, locals }) => {
	const id = pollId(params.id);
	const poll = id ? await sitePoll(id, locals.user?.id ?? null) : null;
	if (!poll) error(404, 'Not found');
	return { poll };
};

const REFUSALS: Record<string, string> = {
	closed: 'This poll is not open for voting.',
	already: 'You have already voted in this poll.',
	required: 'Answer every question.',
	choice: 'That answer does not fit this poll. Reload the page and try again.',
	question: 'That answer does not fit this poll. Reload the page and try again.',
	long: 'That answer is too long.'
};

export const actions: Actions = {
	/** The fields are q<question id>; a several-choices question sends one per ticked box. */
	default: async ({ request, params, locals }) => {
		const t = (text: string) => translate(locals.locale, text);
		if (!locals.user) return fail(401, { error: t('Log in to vote.') });
		if (!hit(`poll-vote:${locals.user.id}`, 20, 60_000)) return fail(429, { error: t('Too many attempts. Please wait a minute and try again.') });
		const id = pollId(params.id);
		if (!id) return fail(404, { error: t('Not found') });

		const answers = new Map<number, string[]>();
		for (const [key, value] of await request.formData()) {
			const match = /^q(\d{1,9})$/.exec(key);
			if (!match || typeof value !== 'string') continue;
			const question = Number(match[1]);
			answers.set(question, [...(answers.get(question) ?? []), value]);
		}
		const result = await vote(id, locals.user.id, answers);
		if (result !== 'voted') return fail(422, { error: t(REFUSALS[result]!) });
		return { success: t('Thanks for voting!') };
	}
};
