import { sql } from 'kysely';
import { db } from '../database';
import { RconError, RconOutcomeUnknownError, RconUnreachableError, sendCommand } from '../rcon';

/**
 * Two moderation tools on a player's housekeeping page: the other accounts on the same addresses, and acting on a
 * player who is in the hotel now (kick, alert, mute) through the running emulator.
 */

const SHARED_MAX = 50;

export type SharedVia = 'current' | 'registered' | 'session';

/**
 * Other accounts on this player's addresses, once each with every way they were found: the same last or
 * registration IP (the emulator's), or a website session open from an IP this player has one open from. Sharing an
 * address is not proof (families, schools and mobile networks share one too); the page says so. Accounts the viewer
 * may not see the addresses of (rank `below` and up) are left out, as on the Multi-accounts page.
 */
export const sharedAccounts = async (player: { id: number; ip_current: string; ip_register: string }, below: number) => {
	const found = new Map<
		number,
		{
			id: number;
			username: string;
			rank: number;
			online: boolean;
			via: SharedVia[];
		}
	>();
	const add = (row: { id: number; username: string; rank: number; online: string }, via: SharedVia) => {
		if (row.id === player.id || Number(row.rank) >= below) return;
		const seen = found.get(row.id);
		if (seen) {
			if (!seen.via.includes(via)) seen.via.push(via);
		} else
			found.set(row.id, {
				id: row.id,
				username: row.username,
				rank: row.rank,
				online: row.online !== '0',
				via: [via]
			});
	};
	const byIp = async (column: 'ip_current' | 'ip_register', ip: string, via: SharedVia) => {
		if (!ip) return;
		const rows = await db().selectFrom('users').select(['id', 'username', 'rank', 'online']).where(column, '=', ip).orderBy('id').limit(SHARED_MAX).execute();
		for (const row of rows) add(row, via);
	};
	await byIp('ip_current', player.ip_current, 'current');
	await byIp('ip_register', player.ip_register, 'registered');
	const sessions = await sql<{
		id: number;
		username: string;
		rank: number;
		online: string;
	}>`
		SELECT DISTINCT u.id, u.username, u.rank, u.online FROM octane_cms_sessions o JOIN users u ON u.id = o.user_id
		WHERE o.user_id <> ${player.id} AND o.ip_address IN (SELECT m.ip_address FROM octane_cms_sessions m WHERE m.user_id = ${player.id})
		LIMIT ${SHARED_MAX}`.execute(db());
	for (const row of sessions.rows) add(row, 'session');
	return [...found.values()].slice(0, SHARED_MAX);
};

export type LiveAction = { kind: 'kick' } | { kind: 'alert'; message: string } | { kind: 'mute'; minutes: number };
export type LiveResult = 'done' | 'offline' | 'unreachable' | 'unknown';

/** How long a mute can be, in minutes (a day). */
export const MUTE_MAX_MINUTES = 24 * 60;

/** The emulator's command for an action (Polaris / Arcturus RCON). */
export const liveCommand = (userId: number, action: LiveAction): [string, Record<string, unknown>] =>
	action.kind === 'kick'
		? ['disconnect', { user_id: userId }]
		: action.kind === 'alert'
			? ['alertuser', { user_id: userId, message: action.message }]
			: ['muteuser', { user_id: userId, duration: action.minutes * 60 }];

/** Acts on a player in the hotel. "offline": the emulator says they are not in the hotel (status 2). */
export const liveAction = async (userId: number, action: LiveAction): Promise<LiveResult> => {
	const [command, data] = liveCommand(userId, action);
	try {
		const response = await sendCommand(command, data);
		return response.status === 0 ? 'done' : response.status === 2 ? 'offline' : 'unknown';
	} catch (error) {
		if (error instanceof RconOutcomeUnknownError) return 'unknown';
		if (error instanceof RconUnreachableError || error instanceof RconError) return 'unreachable';
		return 'unreachable';
	}
};
