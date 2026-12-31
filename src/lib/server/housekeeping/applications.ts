import { sql } from 'kysely';
import { db } from '../database';
import { setRank } from './rankChanges.ts';

export const STATUSES = ['pending', 'approved', 'rejected'] as const;
export type Status = (typeof STATUSES)[number];

export const applicationList = async (status: Status | 'all') => {
	let query = db()
		.selectFrom('website_staff_applications as a')
		.leftJoin('users as u', 'u.id', 'a.user_id')
		.leftJoin('permission_ranks as p', 'p.id', 'a.rank_id')
		.leftJoin('website_teams as t', 't.id', 'a.team_id')
		.select(['a.id', 'a.user_id', 'a.rank_id', 'a.team_id', 'a.content', 'a.status', 'a.created_at', 'u.username', 'u.rank', 'u.team_id as user_team', 'p.rank_name', 't.rank_name as team_name']);

	if (status !== 'all') query = status === 'pending' ? query.where((eb) => eb.or([eb('a.status', '=', 'pending'), eb('a.status', 'is', null)])) : query.where('a.status', '=', status);

	return (await query.orderBy('a.id', 'desc').limit(200).execute()).map((row) => ({
		id: row.id,
		userId: row.user_id,
		rankId: row.team_id === null ? row.rank_id : null,
		username: row.username,
		userRank: row.rank,
		kind: row.team_id !== null ? ('team' as const) : ('rank' as const),
		target: row.team_id !== null ? row.team_name : row.rank_name,
		content: row.content,
		status: (row.status ?? 'pending') as Status,
		createdAt: row.created_at?.toISOString() ?? null
	}));
};

export class ApplicationReviewError extends Error {}

/**
 * Approve or reject, as AtomCMS' housekeeping: approving a team application puts the player in that team (refused
 * when they are in another team); approving a rank application only marks it approved: the rank itself is given
 * on the player's page, where the rank rules apply.
 */
export const reviewApplication = async (reviewerId: number, id: number, decision: 'approved' | 'rejected') => {
	const row = await db().selectFrom('website_staff_applications').select(['id', 'user_id', 'team_id', 'status']).where('id', '=', id).executeTakeFirst();

	if (!row) throw new ApplicationReviewError('This application does not exist.');

	if (decision === 'approved' && row.team_id !== null) {
		const user = await db().selectFrom('users').select(['team_id']).where('id', '=', row.user_id).executeTakeFirst();

		if (!user) throw new ApplicationReviewError('The player no longer exists.');
		if (user.team_id !== null && Number(user.team_id) !== Number(row.team_id)) throw new ApplicationReviewError('This player is already in another team; remove them from it first.');

		await db().updateTable('users').set({ team_id: row.team_id }).where('id', '=', row.user_id).execute();
	}

	if (decision === 'rejected' && row.team_id !== null && row.status === 'approved') {
		// A rejected team application takes the player out of that team again.
		await db().updateTable('users').set({ team_id: null }).where('id', '=', row.user_id).where(sql`team_id`, '=', row.team_id).execute();
	}

	const stamp = new Date();
	await db()
		.updateTable('website_staff_applications')
		.set(
			decision === 'approved'
				? { status: 'approved', approved_by: reviewerId, approved_at: stamp, rejected_by: null, rejected_at: null, updated_at: stamp }
				: { status: 'rejected', rejected_by: reviewerId, rejected_at: stamp, approved_by: null, approved_at: null, updated_at: stamp }
		)
		.where('id', '=', id)
		.execute();

	return row;
};

/**
 * Whether the reviewer may approve a rank application and give the rank in one step: the same rules as the rank form
 * on the player's page (a player below one's own rank, a rank above theirs and below one's own; the owner may also
 * make co-owners). The server checks again when it acts.
 */
export const mayPromote = (input: { actorId: number; actorRank: number; actorTop: boolean; userId: number; userRank: number | null; rankId: number | null }) =>
	input.rankId !== null &&
	input.userRank !== null &&
	input.userId !== input.actorId &&
	input.userRank < input.actorRank &&
	input.rankId > input.userRank &&
	(input.rankId < input.actorRank || (input.rankId === input.actorRank && input.actorTop));

/** Gives the rank a player applied for (through the rank rules, kept in the rank history) and approves the application. */
export const promoteFromApplication = async (actor: { id: number; rank: number }, id: number) => {
	const row = await db().selectFrom('website_staff_applications').select(['id', 'user_id', 'rank_id', 'team_id', 'status']).where('id', '=', id).executeTakeFirst();

	if (!row) throw new ApplicationReviewError('This application does not exist.');
	if (row.team_id !== null || row.rank_id === null) throw new ApplicationReviewError('Only a rank application can give a rank.');
	if (row.status === 'rejected') throw new ApplicationReviewError('This application has been rejected.');

	const player = await db().selectFrom('users').select(['rank']).where('id', '=', row.user_id).executeTakeFirst();

	if (!player) throw new ApplicationReviewError('The player no longer exists.');
	// An application only ever raises a rank; lowering one is a decision for the player's page.
	if (player.rank >= row.rank_id) throw new ApplicationReviewError('The player already has this rank or a higher one.');

	const change = await setRank(actor, row.user_id, { rank: row.rank_id, days: null, reason: `Staff application #${row.id}` });
	if (row.status !== 'approved') await reviewApplication(actor.id, id, 'approved');

	return { user_id: row.user_id, ...change };
};
