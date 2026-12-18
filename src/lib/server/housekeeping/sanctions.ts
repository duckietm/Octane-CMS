import { sql } from 'kysely';
import { db, now } from '../database';
import { rankHistoryOf } from './rankHistory';

/**
 * A player's sanctions in one timeline, newest first: every ban in the hotel's bans table (from the housekeeping or
 * from the game), bans lifted early, and what staff did from the housekeeping (kick, alert, mute), plus demotions.
 * Kicks, alerts and mutes given with commands in the game itself are only in the emulator's own logs.
 */
export type Sanction =
	| { kind: 'ban'; at: number; by: string | null; type: string; reason: string; until: number; running: boolean }
	| { kind: 'lift'; at: number; by: string | null }
	| { kind: 'kick'; at: number; by: string | null }
	| { kind: 'alert'; at: number; by: string | null; message: string }
	| { kind: 'mute'; at: number; by: string | null; minutes: number }
	| { kind: 'demotion'; at: number; by: string | null; from: string; to: string; reason: string | null };

export const SANCTION_KINDS = ['ban', 'lift', 'kick', 'alert', 'mute', 'demotion'] as const;

const LIMIT = 100;

/** The parts merged into one list, newest first (a later entry wins a tie, so a lift shows above its ban). */
export const timeline = (parts: Sanction[][], limit = LIMIT): Sanction[] =>
	parts
		.flat()
		.map((entry, index) => ({ entry, index }))
		.sort((a, b) => b.entry.at - a.entry.at || b.index - a.index)
		.slice(0, limit)
		.map(({ entry }) => entry);

const details = (raw: string | null): Record<string, unknown> => {
	try {
		const value: unknown = JSON.parse(raw ?? 'null');
		return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
	} catch {
		return {};
	}
};

const bansOf = async (userId: number): Promise<Sanction[]> =>
	(
		await db()
			.selectFrom('bans as b')
			.leftJoin('users as s', 's.id', 'b.user_staff_id')
			.select(['b.type', 'b.ban_reason', 'b.timestamp', 'b.ban_expire', 's.username as staff'])
			.where('b.user_id', '=', userId)
			.orderBy('b.id', 'desc')
			.limit(LIMIT)
			.execute()
			.catch(() => [])
	).map((row) => ({ kind: 'ban', at: row.timestamp, by: row.staff, type: row.type, reason: row.ban_reason, until: row.ban_expire, running: row.ban_expire > now() }));

/** Housekeeping actions on the player from the audit log: on their page (target = their id) or Lift on the bans page. */
const auditOf = async (userId: number): Promise<Sanction[]> => {
	const rows = await db()
		.selectFrom('octane_cms_audit')
		.select(['action', 'username', 'details', 'created_at'])
		.where((eb) =>
			eb.or([
				eb.and([eb('action', 'in', ['user.kick', 'user.alert', 'user.mute', 'user.unban']), eb('target', '=', String(userId))]),
				eb.and([eb('action', '=', 'ban.lift'), eb(sql<string>`CASE WHEN JSON_VALID(details) THEN JSON_UNQUOTE(JSON_EXTRACT(details, '$.user_id')) END`, '=', String(userId))])
			])
		)
		.orderBy('id', 'desc')
		.limit(LIMIT)
		.execute()
		.catch(() => []);

	return rows.map((row): Sanction => {
		const at = Math.floor(new Date(row.created_at).getTime() / 1000);
		const extra = details(row.details);

		switch (row.action) {
			case 'user.kick':
				return { kind: 'kick', at, by: row.username };
			case 'user.alert':
				return { kind: 'alert', at, by: row.username, message: String(extra.message ?? '') };
			case 'user.mute':
				return { kind: 'mute', at, by: row.username, minutes: Number(extra.minutes) || 0 };
			default:
				return { kind: 'lift', at, by: row.username };
		}
	});
};

const demotionsOf = async (userId: number): Promise<Sanction[]> =>
	(await rankHistoryOf(userId, LIMIT))
		.filter((change) => !change.promotion && change.at)
		.map((change) => ({
			kind: 'demotion',
			at: Math.floor(new Date(change.at!).getTime() / 1000),
			by: change.actor?.username ?? null,
			from: change.from.name ?? `#${change.from.id}`,
			to: change.to.name ?? `#${change.to.id}`,
			reason: change.reason
		}));

export const sanctionsOf = async (userId: number): Promise<Sanction[]> => timeline(await Promise.all([bansOf(userId), auditOf(userId), demotionsOf(userId)]));
