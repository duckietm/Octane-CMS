import { redirect } from '@sveltejs/kit';
import { canManage, ticketList } from '#lib/server/tickets.ts';
import type { PageServerLoad } from './$types';

/** My requests: every ticket of the signed-in player, open ones first. */
export const load: PageServerLoad = async ({ locals, url }) => {
	if (!locals.user) redirect(303, '/');

	const viewer = { id: locals.user.id, rank: locals.user.rank };
	const [tickets, manage] = await Promise.all([ticketList(viewer, false, 200), canManage(viewer)]);

	return { tickets, manage, deleted: url.searchParams.has('deleted') };
};
