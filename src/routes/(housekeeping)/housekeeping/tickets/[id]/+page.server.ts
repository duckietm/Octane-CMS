import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { db } from '#lib/server/database.ts';
import { audit } from '#lib/server/housekeeping/audit.ts';
import { cannedReplies } from '#lib/server/housekeeping/cannedReplies.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import { hit } from '#lib/server/ratelimit.ts';
import { dispatchCommand } from '#lib/server/rcon.ts';
import { addReply, deleteReply, deleteTicket, replyOwner, setTicketOpen, ticketFor } from '#lib/server/tickets.ts';
import type { Actions, PageServerLoad } from './$types';

const viewer = (event: { locals: App.Locals }) => ({ id: event.locals.user!.id, rank: event.locals.user!.rank });

export const load: PageServerLoad = async (event) => {
	const ticket = await ticketFor(viewer(event), Number(event.params.id) || 0);

	if (!ticket) error(404, 'Ticket not found');

	return { ticket, cannedReplies: ticket.open ? await cannedReplies('tickets') : [] };
};

const current = async (event: RequestEvent) => (await ticketFor(viewer(event), Number(event.params.id) || 0)) ?? error(404, 'Ticket not found');

const t = (event: RequestEvent, text: string) => translate(event.locals.locale, text);

export const actions: Actions = {
	reply: async (event) => {
		const ticket = await current(event);

		if (!ticket.can.reply) return fail(403, { error: t(event, 'This ticket is closed.') });
		if (!hit(`hk-reply:${event.locals.user!.id}`, 20, 60_000)) return fail(429, { error: t(event, 'Too many attempts. Please wait a minute and try again.') });

		const form = await event.request.formData();
		const content = String(form.get('content') ?? '').trim();

		if (content.length < 10 || content.length > 10000) return fail(422, { error: t(event, 'The text must be between 10 and 10000 characters.'), content });

		await addReply(ticket.id, viewer(event), content);
		if (form.has('close')) await setTicketOpen(ticket.id, false);
		await audit(event, 'ticket.reply', ticket.id, { closed: form.has('close') });

		// Tell the player in the hotel when they are online (fire and forget).
		const owner = await db().selectFrom('website_help_center_tickets').select('user_id').where('id', '=', ticket.id).executeTakeFirst();
		if (owner?.user_id && owner.user_id !== event.locals.user!.id) void dispatchCommand('alertuser', { user_id: owner.user_id, message: translate(event.locals.locale, 'Staff answered your help ticket on the website.') });

		return { success: t(event, 'The reply has been submitted!') };
	},
	toggle: async (event) => {
		const ticket = await current(event);
		await setTicketOpen(ticket.id, !ticket.open);
		await audit(event, ticket.open ? 'ticket.close' : 'ticket.reopen', ticket.id);
		return { success: t(event, ticket.open ? 'The ticket has been closed.' : 'The ticket has been opened again.') };
	},
	deleteReply: async (event) => {
		const ticket = await current(event);
		const replyId = Number((await event.request.formData()).get('reply_id')) || 0;
		const reply = ticket.replies.find((each) => each.id === replyId);

		if (!reply || !reply.canDelete || !(await replyOwner(ticket.id, replyId))) return fail(403, { error: t(event, 'You do not have permission to do this.') });

		await deleteReply(ticket.id, replyId);
		await audit(event, 'ticket.reply.delete', ticket.id, { reply: replyId });
		return { success: t(event, 'The reply has been deleted.') };
	},
	delete: async (event) => {
		const ticket = await current(event);

		if (!ticket.can.delete) return fail(403, { error: t(event, 'You do not have permission to do this.') });

		await deleteTicket(ticket.id);
		await audit(event, 'ticket.delete', ticket.id, { title: ticket.title });
		redirect(303, '/housekeeping/tickets');
	}
};
