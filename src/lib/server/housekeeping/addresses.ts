import { sql } from 'kysely';
import { db } from '../database';

/**
 * Players → Multi-accounts: the addresses several accounts registered or played from, across the hotel, and who
 * those accounts are. By IP (users.ip_register and ip_current, as the emulator records them) or by machine id
 * (users.machine_id, sent by the game client). Read-only.
 *
 * Accounts at or above the staff member's own rank are left out everywhere (they are not counted either), so the page
 * never shows where those above them connect from; the hotel's owner sees everyone. Sharing an address is not proof:
 * families, schools and mobile networks share one too, and the page says so.
 */

export type AddressKind = 'ip' | 'machine';

export interface AddressView {
	kind: AddressKind;
	/** Part of an address, or a player's exact name to list the addresses they share. */
	search: string;
	/** The address opened, if any. */
	at: string | null;
	page: number;
}

const PER_PAGE = 25;

export const readAddressView = (params: URLSearchParams): AddressView => ({
	kind: params.get('kind') === 'machine' ? 'machine' : 'ip',
	search: (params.get('q') ?? '').trim().slice(0, 64),
	at: (params.get('at') ?? '').trim().slice(0, 255) || null,
	page: Math.max(1, Math.min(10_000, Number.parseInt(params.get('page') ?? '1', 10) || 1))
});

/** The rank a staff member may see: below their own, or everyone for the owner. */
export const visibleBelow = (rank: number, owner: boolean): number => (owner ? Number.MAX_SAFE_INTEGER : rank);

/** Every (address, account) pair of a kind, for accounts the staff member may see; empty addresses are not addresses. */
const pairs = (kind: AddressKind, below: number) =>
	kind === 'machine'
		? sql`SELECT machine_id AS address, id FROM users WHERE machine_id <> '' AND \`rank\` < ${below}`
		: sql`SELECT ip_register AS address, id FROM users WHERE ip_register <> '' AND \`rank\` < ${below}
			UNION SELECT ip_current AS address, id FROM users WHERE ip_current <> '' AND \`rank\` < ${below}`;

/** Addresses shared by two accounts or more, the most shared first, with how many of those accounts are banned now. */
export const sharedAddresses = async (view: AddressView, below: number) => {
	const like = `%${view.search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
	// A search is part of an address, or a player's exact name: then the addresses that player shares.
	const rows = await sql<{ address: string; accounts: number; online: number; banned: number; names: string }>`
		SELECT p.address, COUNT(DISTINCT p.id) AS accounts, COUNT(DISTINCT IF(u.online <> '0', p.id, NULL)) AS online,
			COUNT(DISTINCT IF(EXISTS (SELECT 1 FROM bans b WHERE b.user_id = p.id AND b.ban_expire > UNIX_TIMESTAMP()), p.id, NULL)) AS banned,
			SUBSTRING_INDEX(GROUP_CONCAT(DISTINCT u.username ORDER BY u.id SEPARATOR ', '), ', ', 5) AS names
		FROM (${pairs(view.kind, below)}) p JOIN users u ON u.id = p.id
		GROUP BY p.address HAVING COUNT(DISTINCT p.id) >= 2 ${view.search ? sql`AND (p.address LIKE ${like} OR SUM(u.username = ${view.search}) > 0)` : sql``}
		ORDER BY accounts DESC, p.address LIMIT ${PER_PAGE + 1} OFFSET ${(view.page - 1) * PER_PAGE}`.execute(db());
	return {
		addresses: rows.rows.slice(0, PER_PAGE).map((row) => ({ address: row.address, accounts: Number(row.accounts), online: Number(row.online), banned: Number(row.banned), names: row.names })),
		more: rows.rows.length > PER_PAGE
	};
};

/** The accounts on one address the staff member may see, with how they are linked to it and whether they are banned now. */
export const accountsAt = async (kind: AddressKind, address: string, below: number) => {
	const where = kind === 'machine' ? sql`u.machine_id = ${address}` : sql`(u.ip_register = ${address} OR u.ip_current = ${address})`;
	const rows = await sql<{ id: number; username: string; rank: number; online: string; created: number; last: number; registered: number; current: number; banned: number }>`
		SELECT u.id, u.username, u.\`rank\`, u.online, u.account_created AS created, u.last_online AS last,
			u.ip_register = ${address} AS registered, u.ip_current = ${address} AS current,
			EXISTS (SELECT 1 FROM bans b WHERE b.user_id = u.id AND b.ban_expire > UNIX_TIMESTAMP()) AS banned
		FROM users u WHERE ${where} AND u.\`rank\` < ${below} ORDER BY u.account_created, u.id LIMIT 200`.execute(db());
	return rows.rows.map((row) => ({
		id: row.id,
		username: row.username,
		rank: Number(row.rank),
		online: row.online !== '0',
		created: Number(row.created),
		last: Number(row.last),
		registered: kind === 'ip' && Number(row.registered) === 1,
		current: kind === 'ip' && Number(row.current) === 1,
		banned: Number(row.banned) === 1
	}));
};
