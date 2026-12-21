import { fail, type RequestEvent } from '@sveltejs/kit';
import { audit } from './audit';
import { addReply, CANNED_LISTS, cannedReplies, CannedReplyError, moveReply, removeReply, REPLIES_MAX, TITLE_MAX, updateReply, type CannedList } from './cannedReplies';
import { translate } from '../i18n/translate';

/**
 * The load and actions of a canned replies page (Help tickets > Canned replies, Bans > Appeals > Canned replies). The
 * page is in its section, so whoever answers tickets or appeals keeps that list; no permission of its own.
 */
export const cannedRepliesPage = (list: CannedList) => {
	const t = (event: RequestEvent, text: string) => translate(event.locals.locale, text);
	const fields = (form: FormData) => ({ id: String(form.get('id') ?? ''), title: String(form.get('title') ?? ''), text: String(form.get('text') ?? '') });
	const prefix = CANNED_LISTS[list].audit;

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

	return {
		load: async () => ({ replies: await cannedReplies(list), max: { replies: REPLIES_MAX, title: TITLE_MAX, text: CANNED_LISTS[list].textMax } }),
		actions: {
			add: (event: RequestEvent) =>
				change(event, async (input) => {
					const reply = await addReply(list, input);
					await audit(event, `${prefix}.add`, reply.id, { title: reply.title });
					return 'The canned reply has been saved.';
				}),
			update: (event: RequestEvent) =>
				change(event, async (input) => {
					await updateReply(list, input.id, input);
					await audit(event, `${prefix}.update`, input.id, { title: input.title.trim() });
					return 'The canned reply has been saved.';
				}),
			remove: (event: RequestEvent) =>
				change(event, async (input) => {
					if (await removeReply(list, input.id)) await audit(event, `${prefix}.remove`, input.id);
					return 'The canned reply has been deleted.';
				}),
			up: (event: RequestEvent) => change(event, async (input) => (await moveReply(list, input.id, -1), 'The order has been saved.')),
			down: (event: RequestEvent) => change(event, async (input) => (await moveReply(list, input.id, 1), 'The order has been saved.'))
		}
	};
};
