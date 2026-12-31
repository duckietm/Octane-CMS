import { db } from '../database';

/**
 * Every rank change made in the housekeeping, per player: from which rank to which, by whom, when and why. Changes
 * made in the hotel itself (the emulator's own commands) never pass through the website, so they are not here.
 */
export interface RankChange {
	userId: number;
	from: number;
	to: number;
	actorId: number | null;
	reason: string | null;
	/** When a timed rank ends (migration 70); null for good. */
	until?: Date | null;
}

export const REASON_MAX = 255;

/** A rank change from an older audit entry (`user.update`, details `{ from: { rank }, to: { rank } }`), or null. */
export const rankChangeFromAudit = (row: { user_id: number; target: string | null; details: string | null }): RankChange | null => {
	const userId = Number(row.target);
	if (!Number.isInteger(userId) || userId <= 0 || !row.details) return null;

	let details: { from?: { rank?: unknown }; to?: { rank?: unknown } };
	try {
		details = JSON.parse(row.details);
	} catch {
		return null;
	}

	const from = Number(details?.from?.rank);
	const to = Number(details?.to?.rank);
	if (!Number.isInteger(from) || !Number.isInteger(to) || from === to) return null;

	return { userId, from, to, actorId: row.user_id || null, reason: null };
};

export const recordRankChange = async (change: RankChange): Promise<void> => {
	await db()
		.insertInto('octane_cms_rank_changes')
		.values({ user_id: change.userId, from_rank: change.from, to_rank: change.to, actor_id: change.actorId, reason: change.reason?.slice(0, REASON_MAX) || null, until_at: change.until ?? null, created_at: new Date() })
		.execute();
};

/** A player's rank changes, newest first, with the ranks' names and who made each change. */
export const rankHistoryOf = async (userId: number, limit = 50) =>
	(
		await db()
			.selectFrom('octane_cms_rank_changes as c')
			.leftJoin('permission_ranks as f', 'f.id', 'c.from_rank')
			.leftJoin('permission_ranks as t', 't.id', 'c.to_rank')
			.leftJoin('users as a', 'a.id', 'c.actor_id')
			.select(['c.id', 'c.from_rank', 'c.to_rank', 'c.reason', 'c.created_at', 'c.until_at', 'c.actor_id', 'f.rank_name as from_name', 't.rank_name as to_name', 'a.username as actor'])
			.where('c.user_id', '=', userId)
			.orderBy('c.id', 'desc')
			.limit(limit)
			.execute()
			.catch(() => [])
	).map((c) => ({
		id: c.id,
		from: { id: c.from_rank, name: c.from_name ?? null },
		to: { id: c.to_rank, name: c.to_name ?? null },
		promotion: c.to_rank > c.from_rank,
		actor: c.actor_id && c.actor ? { id: c.actor_id, username: c.actor } : null,
		reason: c.reason,
		until: c.until_at?.toISOString() ?? null,
		at: c.created_at?.toISOString() ?? null
	}));
