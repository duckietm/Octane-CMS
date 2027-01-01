import { sql } from 'kysely';
import { db } from '../database';
import { reportsOf } from './reports';
import { shopHistory } from '../shop';
import { rankHistoryOf } from './rankHistory';
import { sanctionsOf } from './sanctions';

/**
 * The activity tabs of a player's housekeeping page: what the account owns and did around the hotel. Only the open
 * tab is read (the page asks for it with ?tab=), so opening a player stays quick; a tab needs the same section the
 * matching housekeeping page does, and a table the hotel lacks empties one tab, not the page.
 */
export const TABS = ['rooms', 'tickets', 'reports', 'sanctions', 'shop', 'sessions', 'ranks'] as const;
export type Tab = (typeof TABS)[number];

export const readTab = (value: string | null): Tab | null => ((TABS as readonly string[]).includes(value ?? '') ? (value as Tab) : null);

const LIMIT = 50;
const none = () => [] as never[];

export const roomsOf = async (userId: number) =>
	(
		await sql<{ id: number; name: string; users: number; users_max: number; state: string; score: number }>`
			SELECT id, name, users, users_max, state, score FROM rooms WHERE owner_id = ${userId} ORDER BY id DESC LIMIT ${LIMIT}`
			.execute(db())
			.catch(() => ({ rows: [] }))
	).rows.map((r) => ({ id: Number(r.id), name: r.name, users: Number(r.users), usersMax: Number(r.users_max), state: r.state, score: Number(r.score) }));

export const helpTicketsOf = async (userId: number) =>
	(
		await db()
			.selectFrom('website_help_center_tickets as t')
			.select(['t.id', 't.title', 't.open', 't.created_at', (eb) => eb.selectFrom('website_help_center_ticket_replies as r').whereRef('r.ticket_id', '=', 't.id').select((r) => r.fn.countAll<number>().as('n')).as('replies')])
			.where('t.user_id', '=', userId)
			.orderBy('t.id', 'desc')
			.limit(LIMIT)
			.execute()
			.catch(none)
	).map((t) => ({ id: t.id, title: t.title, open: Number(t.open) === 1, replies: Number(t.replies ?? 0), at: t.created_at?.toISOString() ?? null }));

/** Shop purchases, gifts, vouchers and PayPal top-ups, newest first. */
export const shopOf = async (userId: number) =>
	(await shopHistory(userId).catch(none)).map((h) => ({ ...h, provider: h.kind === 'topup' ? 'PayPal' : null, bonus: 0 })).slice(0, LIMIT * 2);

/** A browser and system in a few words ("Firefox on Windows"), from a user agent; never the full string. */
export const deviceOf = (agent: string): string => {
	const browser = /Edg\//.test(agent) ? 'Edge' : /OPR\/|Opera/.test(agent) ? 'Opera' : /Firefox\//.test(agent) ? 'Firefox' : /Chrome\//.test(agent) ? 'Chrome' : /Safari\//.test(agent) ? 'Safari' : null;
	const system = /Android/.test(agent) ? 'Android' : /iPhone|iPad|iPod/.test(agent) ? 'iOS' : /Windows/.test(agent) ? 'Windows' : /Mac OS X|Macintosh/.test(agent) ? 'macOS' : /Linux/.test(agent) ? 'Linux' : null;
	return browser && system ? `${browser} · ${system}` : (browser ?? system ?? 'Unknown device');
};

/** The player's open website sessions: where and when, never the session id. */
export const sessionsOf = async (userId: number) =>
	(
		await db()
			.selectFrom('octane_cms_sessions')
			.select(['ip_address', 'user_agent', 'created_at', 'last_activity', 'two_factor_passed'])
			.where('user_id', '=', userId)
			.where('expires_at', '>', Math.floor(Date.now() / 1000))
			.orderBy('last_activity', 'desc')
			.limit(LIMIT)
			.execute()
			.catch(none)
	).map((s) => ({ ip: s.ip_address, device: deviceOf(s.user_agent ?? ''), since: Number(s.created_at), seen: Number(s.last_activity), twoFactor: Number(s.two_factor_passed) === 1 }));

/** `viewer.notes`: whether the viewer may read the player's staff notes, which join the sanctions tab; `addresses`: whether they may see where the player connects from. */
export const activityTab = async (tab: Tab, userId: number, viewer: { notes: boolean; addresses: boolean } = { notes: false, addresses: false }) => {
	switch (tab) {
		case 'rooms':
			return { tab, rooms: await roomsOf(userId) };
		case 'tickets':
			return { tab, tickets: await helpTicketsOf(userId) };
		case 'reports':
			return { tab, reports: await reportsOf(userId).catch(none) };
		case 'shop':
			return { tab, shop: await shopOf(userId) };
		case 'sessions':
			return { tab, sessions: (await sessionsOf(userId)).map((session) => (viewer.addresses ? session : { ...session, ip: '–' })) };
		case 'ranks':
			return { tab, ranks: await rankHistoryOf(userId) };
		case 'sanctions':
			return { tab, sanctions: await sanctionsOf(userId, viewer) };
	}
};
