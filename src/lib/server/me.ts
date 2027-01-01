import { sql } from 'kysely';
import { db } from './database';
import { memo } from './memo';
import { settings } from './settings';
import { shownOnline } from './hiddenOnline';
import { createSlots } from './slots';

export interface OnlineFriend {
	username: string;
	look: string;
	motto: string;
	lastOnline: number;
}

/** Friends in the hotel now, most recently active first (AtomCMS' onlineFriends); who hides being online is left out. */
export const onlineFriends = async (userId: number, limit = 10): Promise<OnlineFriend[]> => {
	const rows = await db()
		.selectFrom('users')
		.select(['id', 'username', 'look', 'motto', 'last_online'])
		.where('online', '=', '1')
		.where('id', 'in', db().selectFrom('messenger_friendships').select('user_two_id').where('user_one_id', '=', userId))
		.orderBy('last_online', 'desc')
		// More than are shown: the hidden ones among them fall out below.
		.limit(limit + 200)
		.execute();

	return rows.filter((row) => shownOnline(row.id, '1')).slice(0, limit).map((row) => ({ username: row.username, look: row.look, motto: row.motto, lastOnline: row.last_online }));
};

/**
 * Counts this player's waiting referrals whose new player has now spent referral_min_online_minutes in the hotel
 * (the emulator's users_settings.online_time; without it, having logged in to the hotel once). Each is counted
 * once (a conditional update), also with two requests at the same time.
 */
export const countReferrals = async (referrerId: number): Promise<void> => {
	const minutes = Number((await settings()).get('referral_min_online_minutes')) || 0;
	const waiting = db().selectFrom('referrals as r').innerJoin('users as u', 'u.id', 'r.referred_user_id').select('r.id').where('r.user_id', '=', referrerId).where('r.counted', '=', 0);
	const ready = await (minutes <= 0
		? waiting.execute()
		: waiting
				.innerJoin('users_settings as s', 's.user_id', 'r.referred_user_id')
				.where('s.online_time', '>=', minutes * 60)
				.execute()
				.catch(() => waiting.where('u.last_online', '>', 0).execute())
	).catch(() => []);

	for (const { id } of ready) {
		await db()
			.transaction()
			.execute(async (trx) => {
				const taken = await trx.updateTable('referrals').set({ counted: 1, updated_at: new Date() }).where('id', '=', id).where('counted', '=', 0).executeTakeFirst();
				if (Number(taken.numUpdatedRows) !== 1) return;
				const stamp = new Date();
				const updated = await trx
					.updateTable('user_referrals')
					.set((eb) => ({ referrals_total: eb('referrals_total', '+', 1), updated_at: stamp }))
					.where('user_id', '=', referrerId)
					.executeTakeFirst();
				if (Number(updated.numUpdatedRows) === 0) await trx.insertInto('user_referrals').values({ user_id: referrerId, referrals_total: 1, created_at: stamp, updated_at: stamp }).execute();
			});
	}
};

export interface ReferralStatus {
	code: string;
	total: number;
	/** Referred players who have not played long enough yet. */
	pending: number;
	/** The minutes they must play. */
	minutes: number;
	needed: number;
	reward: number;
}

export const referralStatus = async (userId: number): Promise<ReferralStatus> => {
	await countReferrals(userId).catch((error) => console.error('[referrals] counting failed:', (error as Error).message));
	const [user, referrals, values, pending] = await Promise.all([
		db().selectFrom('users').select('referral_code').where('id', '=', userId).executeTakeFirst(),
		db().selectFrom('user_referrals').select('referrals_total').where('user_id', '=', userId).executeTakeFirst(),
		settings(),
		db()
			.selectFrom('referrals')
			.select((eb) => eb.fn.countAll<number>().as('n'))
			.where('user_id', '=', userId)
			.where('counted', '=', 0)
			.executeTakeFirst()
			.catch(() => undefined)
	]);

	return {
		code: user?.referral_code ?? '',
		total: Number(referrals?.referrals_total ?? 0),
		pending: Number(pending?.n ?? 0),
		minutes: Number(values.get('referral_min_online_minutes')) || 0,
		needed: Number(values.get('referrals_needed')) || 0,
		reward: Number(values.get('referral_reward_amount')) || 0
	};
};

/** One at a time: the claim keeps its transaction open while the diamonds are given over other connections (slots.ts). */
const claimSlots = createSlots(1);

class ClaimBusyError extends Error {}

export type ClaimResult = 'claimed' | 'not-enough' | 'must-be-offline' | 'busy';

/**
 * Claims the referral reward (AtomCMS' ClaimReferralReward): takes referrals_needed referrals and gives
 * referral_reward_amount diamonds. The referrals are only taken once the diamonds are given.
 */
export const claimReferralReward = async (userId: number, ip: string): Promise<ClaimResult> => {
	const values = await settings();
	const needed = Number(values.get('referrals_needed')) || 0;
	const reward = Number(values.get('referral_reward_amount')) || 0;

	if (needed < 1 || reward < 1) return 'not-enough';

	await countReferrals(userId);
	const { giveCurrency, CurrencyGrantError } = await import('./currency');
	const { RconOutcomeUnknownError } = await import('./rcon');

	const claim = (): Promise<ClaimResult> => db()
		.transaction()
		.execute(async (trx) => {
			const row = await trx.selectFrom('user_referrals').select(['id', 'referrals_total']).where('user_id', '=', userId).forUpdate().executeTakeFirst();

			if (!row || Number(row.referrals_total) < needed) return 'not-enough';

			try {
				await giveCurrency(userId, 5, reward);
			} catch (error) {
				if (error instanceof CurrencyGrantError) return 'must-be-offline';
				// The emulator got the command but its answer was lost: the reward may have arrived, so the referrals
				// are used up all the same (never given twice) and the case is noted for staff.
				if (!(error instanceof RconOutcomeUnknownError)) throw error;
				console.error(`[referrals] reward of ${reward} for user ${userId}: the emulator did not confirm the delivery`);
			}

			const stamp = new Date();
			await trx.updateTable('user_referrals').set({ referrals_total: sql`referrals_total - ${needed}`, updated_at: stamp }).where('id', '=', row.id).execute();
			await trx.insertInto('claimed_referral_logs').values({ user_id: userId, ip_address: ip.slice(0, 255), created_at: stamp, updated_at: stamp }).execute();

			return 'claimed';
		});

	return claimSlots([userId], claim, () => new ClaimBusyError()).catch((error) => {
		if (error instanceof ClaimBusyError) return 'busy';
		throw error;
	});
};

export interface MeOverview {
	/** The player's rank name (permissions.rank_name). */
	rank: string;
	/** Unix time of the player's last visit to the hotel (0 when never). */
	lastOnline: number;
	friends: number;
	rooms: number;
	badges: number;
	/** Rooms worth a visit: the busiest first, then the best rated, with the owner's look. */
	featuredRooms: { id: number; name: string; users: number; owner: string; ownerLook: string }[];
	/** Staff answers on the player's help tickets, newest first. */
	answers: { ticketId: number; title: string; text: string; at: number }[];
}

const count = async (query: Promise<{ n: number | string | bigint } | undefined>): Promise<number> => Number((await query.catch(() => undefined))?.n ?? 0);

/** What the dashboard shows about the player beyond the session: rank, counts, rooms to visit and ticket answers. */
export const meOverview = async (userId: number): Promise<MeOverview> => {
	const [profile, friends, rooms, badges, featured, answers] = await Promise.all([
		sql<{ rank_name: string | null; last_online: number }>`
			SELECT p.rank_name, u.last_online FROM users u LEFT JOIN permission_ranks p ON p.id = u.\`rank\` WHERE u.id = ${userId}`
			.execute(db())
			.then((result) => result.rows[0])
			.catch(() => undefined),
		count(db().selectFrom('messenger_friendships').select((eb) => eb.fn.countAll<number>().as('n')).where('user_one_id', '=', userId).executeTakeFirst()),
		count(sql<{ n: number }>`SELECT COUNT(*) AS n FROM rooms WHERE owner_id = ${userId}`.execute(db()).then((result) => result.rows[0])),
		count(db().selectFrom('users_badges').select((eb) => eb.fn.countAll<number>().as('n')).where('user_id', '=', userId).executeTakeFirst()),
		// The same two rooms for every player, and the query sorts the whole rooms table: read at most twice a minute.
		memo('me-featured-rooms', 30_000, () =>
			sql<{ id: number; name: string; users: number; owner_name: string; look: string | null }>`
				SELECT r.id, r.name, r.users, r.owner_name, u.look FROM rooms r LEFT JOIN users u ON u.id = r.owner_id
				WHERE r.state <> 'invisible' ORDER BY r.users DESC, r.score DESC, r.id DESC LIMIT 2`
				.execute(db())
				.then((result) => result.rows)
		).catch(() => []),
		sql<{ ticket_id: number; title: string; content: string; created_at: Date | null }>`
			SELECT r.ticket_id, t.title, r.content, r.created_at FROM website_help_center_ticket_replies r
			INNER JOIN website_help_center_tickets t ON t.id = r.ticket_id
			WHERE t.user_id = ${userId} AND r.user_id <> ${userId} ORDER BY r.id DESC LIMIT 2`
			.execute(db())
			.then((result) => result.rows)
			.catch(() => [])
	]);

	return {
		rank: profile?.rank_name ?? '',
		lastOnline: Number(profile?.last_online ?? 0),
		friends,
		rooms,
		badges,
		featuredRooms: featured.map((row) => ({ id: row.id, name: row.name, users: Number(row.users), owner: row.owner_name, ownerLook: row.look ?? '' })),
		// Shown as text: tags dropped, long answers cut.
		answers: answers.map((row) => ({
			ticketId: row.ticket_id,
			title: row.title,
			text: row.content.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140),
			at: row.created_at ? Math.floor(row.created_at.getTime() / 1000) : 0
		}))
	};
};
