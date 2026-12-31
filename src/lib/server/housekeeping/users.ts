import { activeAccountBan } from '../bans';
import { endOtherSessions } from '../auth/session';
import { db, now } from '../database';
import { dispatchCommand, rconReachable, sendCommand } from '../rcon';
import { mailChanged } from '../auth/mailVerification';

export const searchUsers = async (query: string) => {
	const term = query.trim().slice(0, 50);
	let builder = db().selectFrom('users').select(['id', 'username', 'mail', 'rank', 'online', 'ip_current', 'last_online']);

	if (term) {
		const like = `%${term.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
		builder = /^\d+$/.test(term)
			? builder.where((eb) => eb.or([eb('id', '=', Number(term)), eb('username', 'like', like)]))
			: builder.where((eb) => eb.or([eb('username', 'like', like), eb('mail', 'like', like), eb('ip_current', '=', term)]));
	}

	return (await builder.orderBy('id', 'desc').limit(50).execute()).map((row) => ({ ...row, online: row.online !== '0' }));
};

export const userForEdit = async (id: number) => {
	const user = await db()
		.selectFrom('users')
		.select(['id', 'username', 'mail', 'motto', 'look', 'rank', 'online', 'credits', 'ip_register', 'ip_current', 'account_created', 'last_online', 'two_factor_confirmed_at'])
		.where('id', '=', id)
		.executeTakeFirst();

	if (!user) return null;

	const ban = await activeAccountBan(id);

	return { ...user, online: user.online !== '0', twoFactor: user.two_factor_confirmed_at !== null, ban };
};

export const ranks = () => db().selectFrom('permission_ranks').select(['id', 'rank_name']).orderBy('id').execute();

export class StaffActionError extends Error {}

/** The hotel's highest rank (the owner): the only one that may act on itself or its peers. */
export const isTopRank = async (rank: number): Promise<boolean> => {
	const top = await db().selectFrom('permission_ranks').select((eb) => eb.fn.max('id').as('top')).executeTakeFirst();
	return rank >= Number(top?.top ?? Number.MAX_SAFE_INTEGER);
};

/** Staff may only act on players below their own rank, and never give a rank above their own. */
export const ensureBelow = (actorRank: number, targetRank: number): void => {
	if (targetRank >= actorRank) throw new StaffActionError('You can only change players of a lower rank than your own.');
};

/** Mail and motto; the rank has its own form (rankChanges.ts setRank). */
export const updateUser = async (actor: { id: number; rank: number }, id: number, input: { motto: string; mail: string }) => {
	const target = await userForEdit(id);

	if (!target) throw new StaffActionError('This player does not exist.');
	if (target.id !== actor.id) ensureBelow(actor.rank, target.rank);
	if (input.motto.length > 127) throw new StaffActionError('The motto may be at most 127 characters.');
	// One's own address is changed in the account settings, which ask for the password: here a stolen staff session
	// could set its own address and then reset the password.
	if (target.id === actor.id && input.mail !== (target.mail ?? '')) throw new StaffActionError('Change your own mail address in your account settings.');
	if (input.mail.length > 255 || (input.mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.mail))) throw new StaffActionError('The mail address is not valid.');

	// An online player's motto lives in the emulator: change it there too, or it writes the old one back.
	const live = target.online && (await rconReachable());

	if (input.motto !== target.motto) {
		if (live) await dispatchCommand('setmotto', { user_id: id, motto: input.motto });
		await db().updateTable('users').set({ motto: input.motto }).where('id', '=', id).execute();
	}

	if (input.mail !== (target.mail ?? '')) {
		await db().updateTable('users').set({ mail: input.mail || null }).where('id', '=', id).execute();
		await mailChanged(id);
	}

	return { from: { motto: target.motto, mail: target.mail }, to: input };
};

export const resetTwoFactor = async (id: number) => {
	await db().updateTable('users').set({ two_factor_secret: null, two_factor_recovery_codes: null, two_factor_confirmed_at: null }).where('id', '=', id).execute();
	await endOtherSessions(id);
};

export const BAN_TYPES = ['account', 'ip', 'machine', 'super'] as const;

/** Bans through the emulator (it kicks the player and records it as Polaris' own ban); the database when it is down. */
export const banUser = async (actor: { id: number; rank: number }, id: number, input: { hours: number; reason: string; type: (typeof BAN_TYPES)[number] }) => {
	const target = await userForEdit(id);

	if (!target) throw new StaffActionError('This player does not exist.');
	ensureBelow(actor.rank, target.rank);

	const seconds = Math.max(1, Math.min(input.hours, 24 * 365 * 20)) * 3600;

	if (await rconReachable()) {
		const response = await sendCommand('banuser', { user_id: id, duration: seconds, reason: input.reason, type: input.type });
		if (response.status !== 0) throw new StaffActionError(`The hotel refused the ban: ${response.message}`);
	} else {
		await db()
			.insertInto('bans')
			.values({ user_id: id, ip: input.type === 'ip' || input.type === 'super' ? target.ip_current : '', machine_id: '', user_staff_id: actor.id, timestamp: now(), ban_expire: now() + seconds, ban_reason: input.reason, type: input.type })
			.execute();
	}

	await endOtherSessions(id);
};

export const unbanUser = async (actor: { id: number; rank: number }, id: number) => {
	const target = await userForEdit(id);

	if (!target) throw new StaffActionError('This player does not exist.');
	ensureBelow(actor.rank, target.rank);

	if (await rconReachable()) {
		const response = await sendCommand('unbanuser', { user_id: id });
		if (response.status !== 0) throw new StaffActionError(`The hotel refused the unban: ${response.message}`);
	} else {
		await db().updateTable('bans').set({ ban_expire: now() }).where('user_id', '=', id).where('ban_expire', '>', now()).execute();
	}
};
