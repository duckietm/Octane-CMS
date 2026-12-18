import { db, now } from './database';

export interface BanInfo {
	id: number;
	type: string;
	reason: string;
	expires: number;
}

/** The player's account ban that is still running (types account and super), as AtomCMS' ArcturusBanRepository. */
export const activeAccountBan = async (userId: number): Promise<BanInfo | null> => {
	const ban = await db()
		.selectFrom('bans')
		.select(['id', 'type', 'ban_reason', 'ban_expire'])
		.where('user_id', '=', userId)
		.where('ban_expire', '>', now())
		.where('type', 'in', ['account', 'super'])
		.orderBy('id', 'desc')
		.executeTakeFirst();

	return ban ? { id: ban.id, type: ban.type, reason: ban.ban_reason, expires: ban.ban_expire } : null;
};

/** An IP ban (types ip and super) that is still running. */
export const activeIpBan = async (ip: string): Promise<BanInfo | null> => {
	if (!ip) return null;

	const ban = await db()
		.selectFrom('bans')
		.select(['id', 'type', 'ban_reason', 'ban_expire'])
		.where('ip', '=', ip)
		.where('ban_expire', '>', now())
		.where('type', 'in', ['ip', 'super'])
		.orderBy('id', 'desc')
		.executeTakeFirst();

	return ban ? { id: ban.id, type: ban.type, reason: ban.ban_reason, expires: ban.ban_expire } : null;
};
