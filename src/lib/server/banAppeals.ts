import { forgetBanVerdicts } from './access';
import type { BanInfo } from './bans';
import { db, now } from './database';
import { endBanRow } from './housekeeping/moderation';
import { ensureBelow, unbanUser, userForEdit } from './housekeeping/users';

export const APPEAL_MIN = 20;
export const APPEAL_MAX = 2000;
export const REPLY_MAX = 1000;
/** How long a rejected player waits before appealing the same ban again; 0 = not again. */
export const RETRY_DAYS = [0, 3, 7, 14, 30] as const;
export const APPEAL_STATUSES = ['pending', 'accepted', 'rejected'] as const;
export type AppealStatus = (typeof APPEAL_STATUSES)[number];

export interface Appeal {
	id: number;
	status: AppealStatus;
	message: string;
	reply: string | null;
	retryAfter: number | null;
	createdAt: number;
}

/**
 * What a banned player may do about one ban, from their appeals against it (newest first): appeal, wait for the
 * answer, or wait until a rejected appeal may be made again (`again` null: not again).
 */
export type AppealState = { kind: 'open'; last: Appeal | null } | { kind: 'pending'; appeal: Appeal } | { kind: 'rejected'; appeal: Appeal; again: number | null };

export const appealState = (appeals: Appeal[], at = now()): AppealState => {
	const last = appeals[0] ?? null;

	if (!last) return { kind: 'open', last: null };
	if (last.status === 'pending') return { kind: 'pending', appeal: last };
	if (last.status === 'rejected' && (last.retryAfter === null || last.retryAfter > at)) return { kind: 'rejected', appeal: last, again: last.retryAfter };

	return { kind: 'open', last };
};

export class AppealError extends Error {}

/** The appeal text: long enough to say something, short enough to read. */
export const checkAppealMessage = (text: string): string | null => {
	if (text.length < APPEAL_MIN) return 'Please explain in at least 20 characters why the ban should be lifted.';
	if (text.length > APPEAL_MAX) return 'The appeal may be at most 2000 characters.';
	return null;
};

const toAppeal = (row: { id: number; status: string; message: string; reply: string | null; retry_after: number | null; created_at: number }): Appeal => ({
	id: row.id,
	status: (APPEAL_STATUSES as readonly string[]).includes(row.status) ? (row.status as AppealStatus) : 'pending',
	message: row.message,
	reply: row.reply,
	retryAfter: row.retry_after,
	createdAt: row.created_at
});

/** The player's appeals against one ban, newest first. */
export const appealsFor = async (userId: number, banId: number): Promise<Appeal[]> =>
	(
		await db()
			.selectFrom('octane_cms_ban_appeals')
			.select(['id', 'status', 'message', 'reply', 'retry_after', 'created_at'])
			.where('user_id', '=', userId)
			.where('ban_id', '=', banId)
			.orderBy('id', 'desc')
			.limit(20)
			.execute()
	).map(toAppeal);

/** A banned player appeals the ban that keeps them out (one open appeal at a time, none while a rejection runs). */
export const submitAppeal = async (userId: number, ban: BanInfo, text: string) => {
	const message = text.trim();
	const problem = checkAppealMessage(message);

	if (problem) throw new AppealError(problem);

	const state = appealState(await appealsFor(userId, ban.id));

	if (state.kind === 'pending') throw new AppealError('You already appealed this ban; the staff will answer here.');
	if (state.kind === 'rejected') throw new AppealError('Your appeal was rejected; you cannot appeal this ban again yet.');

	await db().insertInto('octane_cms_ban_appeals').values({ ban_id: ban.id, user_id: userId, message, status: 'pending', created_at: now() }).execute();
};

// ---------------------------------------------------------------- housekeeping

export const appealList = async (status: AppealStatus | 'all') => {
	let query = db()
		.selectFrom('octane_cms_ban_appeals as a')
		.leftJoin('users as u', 'u.id', 'a.user_id')
		.leftJoin('users as s', 's.id', 'a.staff_id')
		.leftJoin('bans as b', 'b.id', 'a.ban_id')
		.select([
			'a.id',
			'a.user_id',
			'a.message',
			'a.status',
			'a.reply',
			'a.retry_after',
			'a.created_at',
			'a.decided_at',
			'u.username',
			'u.rank',
			's.username as staff',
			'b.type as ban_type',
			'b.ban_reason',
			'b.ban_expire',
			'b.timestamp as banned_at'
		]);

	if (status !== 'all') query = query.where('a.status', '=', status);

	return (await query.orderBy('a.id', status === 'pending' ? 'asc' : 'desc').limit(200).execute()).map((row) => ({
		id: row.id,
		userId: row.user_id,
		username: row.username,
		userRank: row.rank,
		message: row.message,
		status: toAppeal({ ...row, retry_after: row.retry_after }).status,
		reply: row.reply,
		retryAfter: row.retry_after,
		createdAt: row.created_at,
		decidedAt: row.decided_at,
		staff: row.staff,
		ban: row.ban_type === null ? null : { type: row.ban_type, reason: row.ban_reason ?? '', expires: row.ban_expire ?? 0, since: row.banned_at ?? 0, running: (row.ban_expire ?? 0) > now() }
	}));
};

export const pendingAppealCount = async (): Promise<number> =>
	Number((await db().selectFrom('octane_cms_ban_appeals').select((eb) => eb.fn.countAll().as('n')).where('status', '=', 'pending').executeTakeFirst())?.n ?? 0);

export type AppealDecision = { accept: true; reply: string } | { accept: false; reply: string; retryDays: number };

/**
 * Accepts (the player's bans are lifted, as Lift on the bans page) or rejects an open appeal, with an answer the
 * player reads on the ban page. Only for a player below the staff member's rank, as every ban change.
 */
export const decideAppeal = async (actor: { id: number; rank: number }, id: number, decision: AppealDecision) => {
	const appeal = await db().selectFrom('octane_cms_ban_appeals').select(['id', 'ban_id', 'user_id', 'status']).where('id', '=', id).executeTakeFirst();

	if (!appeal) throw new AppealError('This appeal does not exist.');
	if (appeal.status !== 'pending') throw new AppealError('This appeal has already been answered.');

	const reply = decision.reply.trim();

	if (reply.length > REPLY_MAX) throw new AppealError('The answer may be at most 1000 characters.');
	if (!decision.accept && !(RETRY_DAYS as readonly number[]).includes(decision.retryDays)) throw new AppealError('Choose when the player may appeal again.');

	const target = await userForEdit(appeal.user_id);

	if (!target) throw new AppealError('The player no longer exists.');
	ensureBelow(actor.rank, target.rank);

	if (decision.accept) {
		await unbanUser(actor, appeal.user_id);
		await endBanRow(appeal.ban_id);
		forgetBanVerdicts();
	}

	const at = now();
	const retryAfter = decision.accept || decision.retryDays === 0 ? null : at + decision.retryDays * 86_400;

	await db()
		.updateTable('octane_cms_ban_appeals')
		.set({ status: decision.accept ? 'accepted' : 'rejected', reply: reply || null, retry_after: retryAfter, staff_id: actor.id, decided_at: at })
		.where('id', '=', id)
		.where('status', '=', 'pending')
		.execute();

	return { user_id: appeal.user_id, ban_id: appeal.ban_id, accepted: decision.accept, retry_after: retryAfter };
};
