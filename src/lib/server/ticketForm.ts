import { fail, type RequestEvent } from '@sveltejs/kit';
import { translate } from './i18n/translate';
import { hit } from './ratelimit';
import { validateTicket, type TicketInput } from './tickets';

/** Reads and checks the ticket form; a failure to return as-is, or the input. */
export const readTicketForm = async (event: RequestEvent): Promise<{ input: TicketInput } | { failure: ReturnType<typeof fail> }> => {
	const t = (text: string) => translate(event.locals.locale, text);
	const form = await event.request.formData();
	const input: TicketInput = {
		categoryId: Number(form.get('category_id')) || null,
		title: String(form.get('title') ?? '').trim(),
		content: String(form.get('content') ?? '').trim()
	};
	const values = { category_id: input.categoryId, title: input.title, content: input.content };

	if (!hit(`ticket:${event.locals.user!.id}`, 10, 60_000) || !hit(`ticket-hour:${event.locals.user!.id}`, 20, 3_600_000)) return { failure: fail(429, { values, errors: { form: t('Too many attempts. Please wait a minute and try again.') } as Record<string, string> }) };

	const errors = await validateTicket(input);

	if (Object.keys(errors).length > 0) return { failure: fail(422, { values, errors: Object.fromEntries(Object.entries(errors).map(([key, text]) => [key, t(text)])) }) };

	return { input };
};
