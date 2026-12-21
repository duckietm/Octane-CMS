import { sql } from 'kysely';
import { db } from '../database';

/**
 * The housekeeping log with filters: who did it, what (one action, or every action of a kind: "ban.*"), on what
 * (the target, exactly as stored: a player's or ticket's id, ...) and between which days.
 */
export interface AuditFilter {
	who: string;
	action: string;
	target: string;
	from: string;
	to: string;
}

export const PER_PAGE = 50;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ACTION = /^[a-z0-9_]+(\.[a-z0-9_]+)*(\.\*)?$/;

/** The filter from the page's address; what does not look right is left out instead of refused. */
export const readFilter = (params: URLSearchParams): AuditFilter => {
	const value = (key: string, max: number) => (params.get(key) ?? '').trim().slice(0, max);
	const day = (key: string) => (DAY.test(value(key, 10)) ? value(key, 10) : '');
	const action = value('action', 80);

	return { who: value('who', 50), action: ACTION.test(action) ? action : '', target: value('target', 255), from: day('from'), to: day('to') };
};

export const auditPage = async (filter: AuditFilter, page: number) => {
	let query = db().selectFrom('octane_cms_audit').selectAll();

	if (filter.who) query = query.where('username', '=', filter.who);
	if (filter.action.endsWith('.*')) query = query.where('action', 'like', `${filter.action.slice(0, -1)}%`);
	else if (filter.action) query = query.where('action', '=', filter.action);
	if (filter.target) query = query.where('target', '=', filter.target);
	if (filter.from) query = query.where('created_at', '>=', sql<Date>`${filter.from}`);
	if (filter.to) query = query.where('created_at', '<', sql<Date>`DATE_ADD(${filter.to}, INTERVAL 1 DAY)`);

	const rows = await query
		.orderBy('id', 'desc')
		.limit(PER_PAGE + 1)
		.offset((page - 1) * PER_PAGE)
		.execute();

	return { entries: rows.slice(0, PER_PAGE).map((row) => ({ ...row, created_at: new Date(row.created_at).toISOString() })), more: rows.length > PER_PAGE };
};

/** What the filters offer: the staff members and the actions in the log, each kind with its actions. */
export const auditChoices = async () => {
	const [people, actions] = await Promise.all([
		db().selectFrom('octane_cms_audit').select('username').distinct().orderBy('username').limit(200).execute(),
		db().selectFrom('octane_cms_audit').select('action').distinct().orderBy('action').limit(500).execute()
	]);
	const kinds = new Map<string, string[]>();

	for (const { action } of actions) {
		const kind = action.split('.')[0];
		kinds.set(kind, [...(kinds.get(kind) ?? []), action]);
	}

	return { people: people.map((row) => row.username), kinds: [...kinds].map(([kind, list]) => ({ kind, actions: list })) };
};
