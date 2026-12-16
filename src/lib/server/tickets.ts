import { db } from './database';
import { cleanHtml } from './html';
import { hasPermission } from './permissions';

/**
 * Help center tickets, as AtomCMS' TicketService and its policies: a player sees and edits their own tickets; ranks
 * with manage_website_tickets see and answer every ticket; replies only on open tickets; deleting needs the owner or
 * delete_website_tickets / delete_website_ticket_replies. Ticket and reply text is shown as text, never as HTML.
 */
export interface Viewer {
	id: number;
	rank: number;
}

export const canManage = (viewer: Viewer) => hasPermission(viewer.rank, 'manage_website_tickets');

/**
 * Whether a reply is marked as staff. A reply stores whether its writer managed tickets when they wrote it (a staff
 * member answering a ticket of their own is staff; a player promoted later does not turn their old replies into
 * staff ones). Replies from before that was stored (NULL): staff when someone other than the ticket's author wrote
 * them, as only staff can answer someone else's ticket.
 */
export const isStaffReply = (stored: number | null, replyUserId: number, ticketUserId: number | null): boolean =>
	stored === null ? replyUserId !== ticketUserId : stored === 1;

export const categories = async () =>
	(await db().selectFrom('website_help_center_categories').selectAll().orderBy('position').execute()).map((row) => ({
		id: row.id,
		name: row.name,
		content: cleanHtml(row.content),
		imageUrl: row.image_url,
		buttonText: row.button_text,
		// Only a path on this site or a web address: nothing that would run as a script when clicked.
		buttonUrl: row.button_url && /^(https?:\/\/|\/(?!\/))[^\s"'<>()]*$/.test(row.button_url) ? row.button_url : null,
		buttonColor: row.button_color,
		buttonBorderColor: row.button_border_color,
		small: row.small_box === 1
	}));

export const categoryOptions = () => db().selectFrom('website_help_center_categories').select(['id', 'name']).orderBy('position').execute();

export const ticketList = async (viewer: Viewer, all: boolean, limit = 50) => {
	let query = db()
		.selectFrom('website_help_center_tickets as t')
		.leftJoin('users as u', 'u.id', 't.user_id')
		.leftJoin('website_help_center_categories as c', 'c.id', 't.category_id')
		.select(['t.id', 't.title', 't.open', 't.created_at', 'u.username', 'c.name as category']);

	if (!all) query = query.where('t.user_id', '=', viewer.id);

	return (await query.orderBy('t.open', 'desc').orderBy('t.id', 'desc').limit(limit).execute()).map((row) => ({
		id: row.id,
		title: row.title,
		open: row.open === 1,
		createdAt: row.created_at?.toISOString() ?? null,
		username: row.username,
		category: row.category
	}));
};

/** The ticket with its replies, or null when it does not exist or the viewer may not see it. */
export const ticketFor = async (viewer: Viewer, id: number) => {
	const ticket = await db()
		.selectFrom('website_help_center_tickets as t')
		.leftJoin('users as u', 'u.id', 't.user_id')
		.leftJoin('website_help_center_categories as c', 'c.id', 't.category_id')
		.select(['t.id', 't.user_id', 't.category_id', 't.title', 't.content', 't.open', 't.created_at', 'u.username', 'u.look', 'c.name as category'])
		.where('t.id', '=', id)
		.executeTakeFirst();

	if (!ticket) return null;

	const manage = await canManage(viewer);
	const own = ticket.user_id === viewer.id;

	if (!own && !manage) return null;

	const [replies, deleteAny, deleteReplies] = await Promise.all([
		db()
			.selectFrom('website_help_center_ticket_replies as r')
			.leftJoin('users as u', 'u.id', 'r.user_id')
			.select(['r.id', 'r.user_id', 'r.content', 'r.created_at', 'r.staff', 'u.username', 'u.look'])
			.where('r.ticket_id', '=', id)
			.orderBy('r.id')
			.limit(MAX_REPLIES)
			.execute(),
		hasPermission(viewer.rank, 'delete_website_tickets'),
		hasPermission(viewer.rank, 'delete_website_ticket_replies')
	]);

	return {
		id: ticket.id,
		title: ticket.title,
		content: ticket.content,
		categoryId: ticket.category_id,
		category: ticket.category,
		open: ticket.open === 1,
		createdAt: ticket.created_at?.toISOString() ?? null,
		author: { username: ticket.username, look: ticket.look },
		own,
		can: { edit: (own && ticket.open === 1 && !replies.some((reply) => reply.user_id !== ticket.user_id)) || manage, reply: ticket.open === 1 && (own || manage), delete: own || deleteAny, toggle: own || manage },
		replies: replies.map((reply) => ({
			id: reply.id,
			content: reply.content,
			createdAt: reply.created_at?.toISOString() ?? null,
			author: { username: reply.username, look: reply.look },
			staff: isStaffReply(reply.staff, reply.user_id, ticket.user_id),
			canDelete: reply.user_id === viewer.id || deleteReplies
		}))
	};
};

export class TicketError extends Error {}

/** The most replies a ticket takes (and shows), and the most open tickets a player has at once. */
export const MAX_REPLIES = 200;
export const MAX_OPEN_TICKETS = 5;

export const replyCount = async (ticketId: number): Promise<number> =>
	Number((await db().selectFrom('website_help_center_ticket_replies').select((eb) => eb.fn.countAll<number>().as('count')).where('ticket_id', '=', ticketId).executeTakeFirst())?.count ?? 0);

export const openTicketCount = async (userId: number): Promise<number> =>
	Number((await db().selectFrom('website_help_center_tickets').select((eb) => eb.fn.countAll<number>().as('count')).where('user_id', '=', userId).where('open', '=', 1).executeTakeFirst())?.count ?? 0);

export interface TicketInput {
	/** null when the hotel has no categories (Help center boxes): then a ticket has none. */
	categoryId: number | null;
	title: string;
	content: string;
}

export const validateTicket = async (input: TicketInput): Promise<Record<string, string>> => {
	const errors: Record<string, string> = {};

	// A category is asked only while there are some to choose from.
	if (input.categoryId === null) {
		if (await db().selectFrom('website_help_center_categories').select('id').limit(1).executeTakeFirst()) errors.category_id = 'Choose a category.';
	} else if (!(await db().selectFrom('website_help_center_categories').select('id').where('id', '=', input.categoryId).executeTakeFirst())) errors.category_id = 'Choose a category.';
	if (input.title.length < 10 || input.title.length > 255) errors.title = 'The title must be between 10 and 255 characters.';
	if (input.content.length < 10 || input.content.length > 10000) errors.content = 'The text must be between 10 and 10000 characters.';

	return errors;
};

export const createTicket = async (userId: number, input: TicketInput): Promise<number> => {
	const stamp = new Date();
	const result = await db()
		.insertInto('website_help_center_tickets')
		.values({ user_id: userId, category_id: input.categoryId, title: input.title, content: input.content, open: 1, created_at: stamp, updated_at: stamp })
		.executeTakeFirstOrThrow();

	return Number(result.insertId);
};

export const updateTicket = (id: number, input: TicketInput) =>
	db().updateTable('website_help_center_tickets').set({ category_id: input.categoryId, title: input.title, content: input.content, updated_at: new Date() }).where('id', '=', id).execute();

export const setTicketOpen = (id: number, open: boolean) => db().updateTable('website_help_center_tickets').set({ open: open ? 1 : 0, updated_at: new Date() }).where('id', '=', id).execute();

export const deleteTicket = async (id: number) => {
	await db().deleteFrom('website_help_center_ticket_replies').where('ticket_id', '=', id).execute();
	await db().deleteFrom('website_help_center_tickets').where('id', '=', id).execute();
};

export const addReply = async (ticketId: number, writer: Viewer, content: string) => {
	const stamp = new Date();
	const staff = (await canManage(writer)) ? 1 : 0;
	await db().insertInto('website_help_center_ticket_replies').values({ ticket_id: ticketId, user_id: writer.id, content, staff, created_at: stamp, updated_at: stamp }).execute();
	await db().updateTable('website_help_center_tickets').set({ updated_at: stamp }).where('id', '=', ticketId).execute();
};

export const deleteReply = (ticketId: number, replyId: number) => db().deleteFrom('website_help_center_ticket_replies').where('id', '=', replyId).where('ticket_id', '=', ticketId).execute();

export const replyOwner = async (ticketId: number, replyId: number) =>
	(await db().selectFrom('website_help_center_ticket_replies').select('user_id').where('id', '=', replyId).where('ticket_id', '=', ticketId).executeTakeFirst())?.user_id ?? null;
