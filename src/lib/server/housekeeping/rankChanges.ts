import { db } from '../database';
import { loginUnderway } from '../client';
import { rconReachable, sendCommand } from '../rcon';
import { recordRankChange, REASON_MAX } from './rankHistory';
import { isTopRank, StaffActionError, userForEdit } from './users';

/**
 * Changing a player's rank from the housekeeping, for good or for a time. A timed rank (a VIP month, a trial helper
 * week) remembers the rank to go back to; the server's minute timer puts the player back when it ends. Every change,
 * also the automatic one, goes into the rank history.
 */

/** The lengths staff can pick for a timed rank, in days. */
export const RANK_DAYS = [1, 7, 30, 90, 365] as const;

export interface TimedRank {
	id: number;
	rank: number;
	returnRank: number;
	expiresAt: Date;
}

export type RankPlan =
	| { error: string }
	| {
			/** The rank to set now, or null when the player keeps their rank. */
			set: number | null;
			/** Whether the running timed rank ends (replaced by this change). */
			endActive: boolean;
			/** The new timed rank, if any. */
			timed: { rank: number; returnRank: number; expiresAt: Date } | null;
	  };

/**
 * What a rank change does, given the player's rank and running timed rank:
 * - another rank for good: set it, and a running timed rank ends;
 * - another rank for a time: set it, and remember the rank to go back to; on top of a running timed rank that is
 *   still the rank from before it (a helper week given twice goes back to the first rank, not to helper);
 * - the same rank for a time: a running timed rank gets a new end;
 * - the same rank for good: a running timed rank becomes permanent.
 */
export const planRankChange = (current: number, active: TimedRank | null, input: { rank: number; days: number | null }, now = new Date()): RankPlan => {
	const expiresAt = input.days === null ? null : new Date(now.getTime() + input.days * 86_400_000);
	const back = active?.returnRank ?? current;

	if (input.rank !== current) {
		return { set: input.rank, endActive: active !== null, timed: expiresAt ? { rank: input.rank, returnRank: back, expiresAt } : null };
	}
	if (!active) return { error: expiresAt ? 'Choose another rank to give for a time.' : 'The player already has this rank.' };

	return { set: null, endActive: true, timed: expiresAt ? { rank: input.rank, returnRank: active.returnRank, expiresAt } : null };
};

export const activeTimedRank = async (userId: number): Promise<TimedRank | null> => {
	const row = await db()
		.selectFrom('octane_cms_timed_ranks')
		.select(['id', 'rank_id', 'return_rank', 'expires_at'])
		.where('user_id', '=', userId)
		.where('ended_at', 'is', null)
		.orderBy('id', 'desc')
		.executeTakeFirst()
		.catch(() => undefined);

	return row ? { id: row.id, rank: row.rank_id, returnRank: row.return_rank, expiresAt: row.expires_at } : null;
};

/** Sets the rank: through the emulator for an online player (or it writes the old one back), else in the database. */
const applyRank = async (target: { id: number; online: boolean }, rank: number): Promise<void> => {
	if (target.online) {
		if (!(await rconReachable())) throw new StaffActionError('This player is online and the hotel cannot be reached; try again later.');
		const response = await sendCommand('setrank', { user_id: target.id, rank });
		if (response.status !== 0) throw new StaffActionError(`The hotel refused the rank change: ${response.message}`);
	} else {
		await db()
			.transaction()
			.execute(async (trx) => {
				// Locked: no game ticket (so no login) can start while this is saved. The hotel keeps the rank a player
				// came in with: whoever is on their way in would keep the old one for as long as they stay.
				const row = await trx.selectFrom('users').select(['online', 'auth_ticket']).where('id', '=', target.id).forUpdate().executeTakeFirst();
				if (!row || row.online !== '0' || (await loginUnderway(trx, target.id, row.auth_ticket ?? ''))) throw new StaffActionError('This player is entering the hotel right now; try again in a minute.');
				await trx.updateTable('users').set({ rank }).where('id', '=', target.id).execute();
			});
	}
};

const endTimed = (id: number, how: 'replaced' | 'ended' | 'expired') =>
	db().updateTable('octane_cms_timed_ranks').set({ ended_at: new Date(), ended_how: how }).where('id', '=', id).where('ended_at', 'is', null).executeTakeFirst();

const rankNames = async () => new Map((await db().selectFrom('permission_ranks').select(['id', 'rank_name']).execute()).map((row) => [row.id, row.rank_name]));

export const setRank = async (actor: { id: number; rank: number }, id: number, input: { rank: number; days: number | null; reason: string }) => {
	const target = await userForEdit(id);

	if (!target) throw new StaffActionError('This player does not exist.');
	if (target.id === actor.id) throw new StaffActionError('You cannot give a rank above your own, or change your own rank.');
	if (target.rank >= actor.rank) throw new StaffActionError('You can only change players of a lower rank than your own.');
	// A rank below one's own (the owner may also make co-owners): a rank equal to one's own would make a peer that
	// can no longer be changed or banned.
	if (input.rank > actor.rank || (input.rank === actor.rank && !(await isTopRank(actor.rank)))) throw new StaffActionError('You cannot give a rank above your own, or change your own rank.');
	if (input.days !== null && !(RANK_DAYS as readonly number[]).includes(input.days)) throw new StaffActionError('Choose how long the rank lasts.');
	if (input.reason.length > REASON_MAX) throw new StaffActionError('The reason may be at most 255 characters.');
	if (!(await rankNames()).has(input.rank)) throw new StaffActionError('This rank does not exist.');

	const active = await activeTimedRank(id);
	const plan = planRankChange(target.rank, active, input);

	if ('error' in plan) throw new StaffActionError(plan.error);

	if (plan.set !== null) await applyRank(target, plan.set);
	if (plan.endActive && active) await endTimed(active.id, 'replaced');
	if (plan.timed) {
		await db()
			.insertInto('octane_cms_timed_ranks')
			.values({ user_id: id, rank_id: plan.timed.rank, return_rank: plan.timed.returnRank, expires_at: plan.timed.expiresAt, actor_id: actor.id, created_at: new Date() })
			.execute();
	}
	if (plan.set !== null) await recordRankChange({ userId: id, from: target.rank, to: plan.set, actorId: actor.id, reason: input.reason || null, until: plan.timed?.expiresAt ?? null });

	return { from: target.rank, to: input.rank, days: input.days, reason: input.reason || null, ...(active ? { replaced: active.id } : {}) };
};

/** Ends a running timed rank now and puts the player back on the rank from before it. */
export const endTimedRank = async (actor: { id: number; rank: number }, id: number) => {
	const target = await userForEdit(id);

	if (!target) throw new StaffActionError('This player does not exist.');
	if (target.id === actor.id || target.rank >= actor.rank) throw new StaffActionError('You can only change players of a lower rank than your own.');

	const active = await activeTimedRank(id);

	if (!active) throw new StaffActionError('This player has no timed rank.');

	if (target.rank !== active.returnRank) await applyRank(target, active.returnRank);
	await endTimed(active.id, 'ended');
	if (target.rank !== active.returnRank) await recordRankChange({ userId: id, from: target.rank, to: active.returnRank, actorId: actor.id, reason: 'Timed rank ended early', until: null });

	return { from: target.rank, to: active.returnRank };
};

/**
 * Puts back the players whose timed rank has run out (from the server's minute timer). A row is claimed before it is
 * acted on, so two server processes never do one twice; an online player whom the hotel cannot reach is tried again
 * on the next run. A player whose rank was changed meanwhile (in the hotel, say) keeps it.
 */
export const expireTimedRanks = async (now = new Date()): Promise<number> => {
	const due = await db()
		.selectFrom('octane_cms_timed_ranks')
		.select(['id', 'user_id', 'rank_id', 'return_rank'])
		.where('ended_at', 'is', null)
		.where('expires_at', '<=', now)
		.orderBy('id')
		.limit(50)
		.execute();
	let done = 0;

	for (const row of due) {
		const claimed = await endTimed(row.id, 'expired');
		if (Number(claimed.numUpdatedRows) !== 1) continue;

		const target = await userForEdit(row.user_id);
		if (!target || target.rank !== row.rank_id) continue;

		try {
			await applyRank(target, row.return_rank);
		} catch {
			await db().updateTable('octane_cms_timed_ranks').set({ ended_at: null, ended_how: null }).where('id', '=', row.id).execute();
			continue;
		}

		await recordRankChange({ userId: row.user_id, from: row.rank_id, to: row.return_rank, actorId: null, reason: 'Timed rank expired', until: null });
		done++;
	}

	return done;
};
