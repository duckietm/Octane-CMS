import { fail, type RequestEvent } from '@sveltejs/kit';
import { audit } from '#lib/server/housekeeping/audit.ts';
import { addReply, cannedReplies, CannedReplyError, moveReply, removeReply, REPLIES_MAX, TEXT_MAX, TITLE_MAX, updateReply } from '#lib/server/housekeeping/cannedReplies.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import type { Actions, PageServerLoad } from './$types';

/** Help tickets > Canned replies: whoever answers tickets keeps the list (same section, no permission of its own). */
export const load: PageServerLoad = async () => ({ replies: await cannedReplies(), max: { replies: REPLIES_MAX, title: TITLE_MAX, text: TEXT_MAX } });

const t = (event: RequestEvent, text: string) => translate(event.locals.locale, text);

const fields = (form: FormData) => ({ id: String(form.get('id') ?? ''), title: String(form.get('title') ?? ''), text: String(form.get('text') ?? '') });

/** Runs a change; a refused one comes back with what was typed, so nothing is lost. */
const change = async (event: RequestEvent, run: (input: ReturnType<typeof fields>) => Promise<string>) => {
	const input = fields(await event.request.formData());

	try {
		return { success: t(event, await run(input)) };
	} catch (problem) {
		if (problem instanceof CannedReplyError) return fail(422, { error: t(event, problem.message), ...input });
		throw problem;
	}
};

export const actions: Actions = {
	add: (event) =>
		change(event, async (input) => {
			const reply = await addReply(input);
			await audit(event, 'ticket.canned.add', reply.id, { title: reply.title });
			return 'The canned reply has been saved.';
		}),
	update: (event) =>
		change(event, async (input) => {
			await updateReply(input.id, input);
			await audit(event, 'ticket.canned.update', input.id, { title: input.title.trim() });
			return 'The canned reply has been saved.';
		}),
	remove: (event) =>
		change(event, async (input) => {
			if (await removeReply(input.id)) await audit(event, 'ticket.canned.remove', input.id);
			return 'The canned reply has been deleted.';
		}),
	up: (event) => change(event, async (input) => (await moveReply(input.id, -1), 'The order has been saved.')),
	down: (event) => change(event, async (input) => (await moveReply(input.id, 1), 'The order has been saved.'))
};
