import { sql } from 'kysely';
import { db } from '#lib/server/database.ts';
import { allowedSections } from '#lib/server/housekeeping/access.ts';
import { dashboardTrends } from '#lib/server/housekeeping/trends.ts';
import { hasPermission } from '#lib/server/permissions.ts';
import { openReports } from '#lib/server/housekeeping/reports.ts';
import type { PageServerLoad } from './$types';

const count = async (query: Promise<{ count: number | string | bigint } | undefined>) => Number((await query)?.count ?? 0);

/** Counted only for the staff who may act on it; a table the hotel has not got yet counts as 0. */
const safe = (work: Promise<number>) => work.catch(() => 0);

export const load: PageServerLoad = async ({ locals }) => {
	const sections = await allowedSections(locals.user);
	const may = (section: string) => sections.includes(section as never);
	const manageTickets = locals.user ? await hasPermission(locals.user.rank, 'manage_website_tickets') : false;

	const [players, online, articles, newPlayers, tickets, applications, badges, payments, paypal, recent, reports] = await Promise.all([
		count(db().selectFrom('users').select((eb) => eb.fn.countAll<number>().as('count')).executeTakeFirst()),
		count(db().selectFrom('users').select((eb) => eb.fn.countAll<number>().as('count')).where('online', '=', '1').executeTakeFirst()),
		count(db().selectFrom('website_articles').select((eb) => eb.fn.countAll<number>().as('count')).where('deleted_at', 'is', null).executeTakeFirst()),
		count(db().selectFrom('users').select((eb) => eb.fn.countAll<number>().as('count')).where('account_created', '>', sql<number>`UNIX_TIMESTAMP() - 86400`).executeTakeFirst()),
		manageTickets ? safe(count(db().selectFrom('website_help_center_tickets').select((eb) => eb.fn.countAll<number>().as('count')).where('open', '=', 1).executeTakeFirst())) : Promise.resolve(null),
		may('applications') ? safe(count(db().selectFrom('website_staff_applications').select((eb) => eb.fn.countAll<number>().as('count')).where('status', '=', 'pending').executeTakeFirst())) : Promise.resolve(null),
		may('badges') ? safe(count(db().selectFrom('website_drawbadges').select((eb) => eb.fn.countAll<number>().as('count')).where('published', '=', 0).executeTakeFirst())) : Promise.resolve(null),
		may('payments') ? safe(count(db().selectFrom('website_player_payments').select((eb) => eb.fn.countAll<number>().as('count')).where('status', '=', 'review').executeTakeFirst())) : Promise.resolve(null),
		may('shop') ? safe(count(db().selectFrom('website_paypal_transactions').select((eb) => eb.fn.countAll<number>().as('count')).where('status', '=', 'REVIEW').executeTakeFirst())) : Promise.resolve(null),
		may('audit') ? db().selectFrom('octane_cms_audit').select(['username', 'action', 'target', 'created_at']).orderBy('id', 'desc').limit(8).execute() : Promise.resolve(null),
		may('reports') ? safe(openReports()) : Promise.resolve(null)
	]);

	const attention = [
		{ key: 'reports', label: 'Open reports from the game', count: reports, href: '/housekeeping/reports' },
		{ key: 'tickets', label: 'Open help tickets', count: tickets, href: '/housekeeping/tickets' },
		{ key: 'applications', label: 'Applications waiting', count: applications, href: '/housekeeping/applications' },
		{ key: 'badges', label: 'Drawn badges waiting', count: badges, href: '/housekeeping/badges' },
		{ key: 'payments', label: 'Player payments to review', count: payments, href: '/housekeeping/payments?status=review' },
		{ key: 'paypal', label: 'PayPal top-ups to review', count: paypal, href: '/housekeeping/shop/paypal?status=REVIEW' }
	].filter((item): item is { key: string; label: string; count: number; href: string } => item.count !== null);

	return {
		// Streamed: the figures above show without waiting for the charts. A failure leaves the charts out.
		trends: dashboardTrends({ users: may('users'), shop: may('shop') }).catch(() => null),
		stats: { players, online, articles, newPlayers },
		attention,
		recent: recent?.map((row) => ({ ...row, created_at: new Date(row.created_at).toISOString() })) ?? null,
		sections
	};
};
