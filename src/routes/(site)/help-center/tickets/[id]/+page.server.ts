import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { translate } from '#lib/server/i18n/translate.ts';
import { hit } from '#lib/server/ratelimit.ts';
import { hasPermission } from '#lib/server/permissions.ts';
import { addReply, deleteReply, deleteTicket, MAX_OPEN_TICKETS, MAX_REPLIES, openTicketCount, replyCount, replyOwner, setTicketOpen, ticketFor } from '#lib/server/tickets.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, url }) => {
	if (!locals.user) redirect(303, '/');

	const ticket = await ticketFor({ id: locals.user.id, rank: locals.user.rank }, Number(params.id) || 0);

	if (!ticket) error(404, 'Ticket not found');

	return { ticket, notice: url.searchParams.has('created') ? 'Ticket submitted!' : url.searchParams.has('updated') ? 'Ticket updated!' : null };
};

/** The ticket as the signed-in player may see it, or a 404 (also for someone else's ticket). */
const current = async (event: RequestEvent) => {
	const user = event.locals.user ?? redirect(303, '/');
	const ticket = await ticketFor({ id: user.id, rank: user.rank }, Number(event.params.id) || 0);

	return { user, ticket: ticket ?? error(404, 'Ticket not found') };
};

export const actions: Actions = {
	reply: async (event) => {
		const { user, ticket } = await current(event);
		const t = (text: string) => translate(event.locals.locale, text);

		if (!ticket.can.reply) return fail(403, { error: t('This ticket is closed.') });
		if (!hit(`reply:${user.id}`, 10, 60_000) || !hit(`reply-hour:${user.id}`, 60, 3_600_000)) return fail(429, { error: t('Too many attempts. Please wait a minute and try again.') });

		const content = String((await event.request.formData()).get('content') ?? '').trim();

		if (content.length < 10 || content.length > 10000) return fail(422, { error: t('The text must be between 10 and 10000 characters.'), content });

		if ((await replyCount(ticket.id)) >= MAX_REPLIES) return fail(422, { error: t('This ticket has reached the maximum number of replies. Please open a new ticket.'), content });

		await addReply(ticket.id, { id: user.id, rank: user.rank }, content);

		return { success: t('The reply has been submitted!') };
	},
	toggle: async (event) => {
		const { ticket } = await current(event);

		if (!ticket.can.toggle) error(403);

		// Reopening counts towards the player's open tickets, like a new one (staff reopen freely).
		const { user } = event.locals;
		if (!ticket.open && user && !(await hasPermission(user.rank, 'manage_website_tickets')) && (await openTicketCount(user.id)) >= MAX_OPEN_TICKETS) {
			return fail(422, { error: translate(event.locals.locale, 'You already have :count open tickets. Please wait until staff have answered them.', { count: MAX_OPEN_TICKETS }) });
		}

		await setTicketOpen(ticket.id, !ticket.open);

		return { success: translate(event.locals.locale, 'The ticket status has been changed!') };
	},
	delete: async (event) => {
		const { ticket } = await current(event);

		if (!ticket.can.delete) error(403);

		await deleteTicket(ticket.id);
		redirect(303, '/help-center/requests?deleted');
	},
	deleteReply: async (event) => {
		const { user, ticket } = await current(event);
		const replyId = Number((await event.request.formData()).get('reply_id')) || 0;
		const owner = await replyOwner(ticket.id, replyId);

		if (owner === null || (owner !== user.id && !(await hasPermission(user.rank, 'delete_website_ticket_replies')))) error(403);

		await deleteReply(ticket.id, replyId);

		return { success: translate(event.locals.locale, 'The reply has been deleted!') };
	}
};
