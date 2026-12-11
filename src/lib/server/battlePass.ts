import { sql } from 'kysely';
import { CURRENCY_ICONS, FLAG_METRICS, levelOf, MISSION_METRICS, periodBounds, periodKey, REWARD_TYPES, rewardName, type MissionMetric, type MissionPeriod, type RewardType, type TierCurve } from '#lib/battlePass.ts';
import { giveCurrency, spendingTransaction, spendOffline, SpendError, currencyTypeOf } from './currency';
import { db } from './database';
import { memo } from './memo';
import { absolute, isDiscordWebhook, post, stamp } from './discordEvents';
import { env } from './env';
import { translate } from './i18n/translate';
import { adjustCurrencyNow, alertUser, RconInsufficientFundsError, RconOutcomeUnknownError, rconReachable, sendCommand } from './rcon';
import { settings } from './settings';
import { themeValues } from './themeSettings';
import { themeName } from '#lib/theme.ts';

/**
 * The battle pass (housekeeping: Battle pass): seasons with tiers, a free and a Gold reward per tier, missions that
 * give XP, and a Gold pass bought with hotel currency. Everything lives in the website; rewards reach the game
 * through RCON (or straight in the database for a player who is not in the hotel when the emulator is down).
 *
 * Missions count from the emulator's own numbers (online time, achievement score, respects, ...): the first time a
 * player sees a mission in a period, the counter is noted, and progress is what it grew since.
 */

export class BattlePassError extends Error {
	constructor(
		message: string,
		public readonly values: Record<string, string | number> = {}
	) {
		super(message);
	}
}

/** After a season ends, its rewards can still be claimed this long. */
const CLAIM_GRACE_MS = 3 * 86_400_000;

export interface Season {
	id: number;
	name: string;
	description: string;
	startsAt: Date;
	endsAt: Date;
	curve: TierCurve;
	goldPrice: number;
	goldCurrency: string;
	banner: string | null;
	accent: string;
}

const IMAGE = /^(https?:\/\/|\/(?!\/))[^\s"'<>()\\]*$/;

const toSeason = (row: {
	id: number;
	name: string;
	description: string | null;
	starts_at: Date;
	ends_at: Date;
	tier_xp: number;
	tier_growth: number;
	max_tier: number;
	gold_price: number;
	gold_currency: string;
	banner: string | null;
	accent: string;
}): Season => ({
	id: row.id,
	name: row.name,
	description: row.description ?? '',
	startsAt: new Date(row.starts_at),
	endsAt: new Date(row.ends_at),
	curve: { tierXp: Number(row.tier_xp), tierGrowth: Number(row.tier_growth), maxTier: Math.max(1, Number(row.max_tier)) },
	goldPrice: Number(row.gold_price),
	goldCurrency: currencyTypeOf(row.gold_currency) === null ? 'diamonds' : row.gold_currency,
	banner: row.banner && IMAGE.test(row.banner) ? row.banner : null,
	accent: /^#[0-9a-fA-F]{6}$/.test(row.accent) ? row.accent : '#f5b800'
});

const seasonColumns = ['id', 'name', 'description', 'starts_at', 'ends_at', 'tier_xp', 'tier_growth', 'max_tier', 'gold_price', 'gold_currency', 'banner', 'accent'] as const;

/** The season running now, else the one that just ended (its rewards can still be claimed). */
export const currentSeason = async (now = new Date()): Promise<{ season: Season; ended: boolean } | null> => {
	const row = await db()
		.selectFrom('octane_cms_bp_seasons')
		.select([...seasonColumns])
		.where('published', '=', 1)
		.where('starts_at', '<=', now)
		.where('ends_at', '>', new Date(now.getTime() - CLAIM_GRACE_MS))
		.orderBy('starts_at', 'desc')
		.executeTakeFirst()
		.catch(() => undefined);
	if (!row) return null;
	const season = toSeason(row);
	return { season, ended: season.endsAt <= now };
};

/** The next published season (shown while none runs). */
export const nextSeason = async (now = new Date()): Promise<Season | null> => {
	const row = await db().selectFrom('octane_cms_bp_seasons').select([...seasonColumns]).where('published', '=', 1).where('starts_at', '>', now).orderBy('starts_at').executeTakeFirst().catch(() => undefined);
	return row ? toSeason(row) : null;
};

// ---------------------------------------------------------------- rewards

export interface Reward {
	id: number;
	tier: number;
	track: 'free' | 'gold';
	type: RewardType;
	value: string | null;
	amount: number;
	label: string;
	image: string | null;
	featured: boolean;
}

/** A reward's picture: its own, else the badge, the currency or (for furni) the furni icon from the website setting. */
const rewardImage = (row: { type: string; value: string | null; image: string | null }, badgesPath: string, furniIcons: string, furniNames: Map<number, string>): string | null => {
	if (row.image && IMAGE.test(row.image)) return row.image;
	if (row.type in CURRENCY_ICONS) return CURRENCY_ICONS[row.type];
	if (row.type === 'badge' && row.value && /^[A-Za-z0-9_-]+$/.test(row.value)) return `${badgesPath}${row.value}.gif`;
	if (row.type === 'furni' && furniIcons.includes('%name%')) {
		const name = furniNames.get(Number(row.value));
		if (name) return furniIcons.replace('%name%', encodeURIComponent(name.replace(/\*\d+$/, '')));
	}
	return null;
};

/** The pictures of a list of rewards (or prizes): badge path and furni icons read once for all of them. */
const imageResolver = async (rows: { type: string; value: string | null }[]) => {
	const values = await settings();
	const badgesPath = (values.get('badges_path') ?? '/c_images/album1584/').replace(/\/?$/, '/');
	const furniIcons = values.get('furniture_icons_path') ?? '';
	const furniIds = rows.filter((row) => row.type === 'furni' && /^\d+$/.test(row.value ?? '')).map((row) => Number(row.value));
	const furniNames = new Map<number, string>();
	if (furniIds.length) {
		const found = await sql<{ id: number; item_name: string; public_name: string }>`SELECT id, item_name, public_name FROM items_base WHERE id IN (${sql.join(furniIds)})`
			.execute(db())
			.then((result) => result.rows)
			.catch(() => []);
		for (const item of found) furniNames.set(Number(item.id), item.item_name);
	}
	return (row: { type: string; value: string | null; image: string | null }) => rewardImage(row, badgesPath, furniIcons, furniNames);
};

export const seasonRewards = async (seasonId: number): Promise<Reward[]> => {
	const rows = await db().selectFrom('octane_cms_bp_rewards').selectAll().where('season_id', '=', seasonId).orderBy('tier').orderBy('track').orderBy('id').execute();
	const imageOf = await imageResolver(rows);
	return rows.map((row) => ({
		id: row.id,
		tier: Number(row.tier),
		track: row.track === 'gold' ? 'gold' : 'free',
		type: (row.type in REWARD_TYPES ? row.type : 'credits') as RewardType,
		value: row.value,
		amount: Math.max(1, Number(row.amount)),
		label: row.label ?? '',
		image: imageOf(row),
		featured: row.featured === 1
	}));
};

// ---------------------------------------------------------------- players

export interface PlayerPass {
	xp: number;
	gold: boolean;
	claimed: number[];
}

export const playerPass = async (seasonId: number, userId: number): Promise<PlayerPass> => {
	const [row, claims] = await Promise.all([
		db().selectFrom('octane_cms_bp_players').select(['xp', 'gold']).where('season_id', '=', seasonId).where('user_id', '=', userId).executeTakeFirst(),
		db().selectFrom('octane_cms_bp_claims').select('reward_id').where('season_id', '=', seasonId).where('user_id', '=', userId).where('status', '=', 'delivered').execute()
	]);
	return { xp: Number(row?.xp ?? 0), gold: row?.gold === 1, claimed: claims.map((claim) => claim.reward_id) };
};

/** Adds XP (staff can take some with a negative amount) and notes where it came from. */
export const addXp = async (seasonId: number, userId: number, xp: number, source: string): Promise<void> => {
	if (xp === 0) return;
	const before = await db().selectFrom('octane_cms_bp_players').select('xp').where('season_id', '=', seasonId).where('user_id', '=', userId).executeTakeFirst();
	await sql`INSERT INTO octane_cms_bp_players (season_id, user_id, xp) VALUES (${seasonId}, ${userId}, ${Math.max(0, xp)})
		ON DUPLICATE KEY UPDATE xp = GREATEST(0, CAST(xp AS SIGNED) + ${xp})`.execute(db());
	await db().insertInto('octane_cms_bp_xp_log').values({ season_id: seasonId, user_id: userId, xp, source: source.slice(0, 120) }).execute();
	if (xp > 0) await alertTierUp(seasonId, userId, Number(before?.xp ?? 0), Math.max(0, Number(before?.xp ?? 0) + xp)).catch(() => undefined);
};

/** The text of the in-game alert for a new tier (in the hotel's language). */
export const tierUpText = (locale: string, season: string, tier: number, max: boolean): string =>
	max
		? translate(locale, 'Battle pass: you reached the last tier (:tier) of :season! Claim your rewards on the website.', { tier, season })
		: translate(locale, 'Battle pass: you reached tier :tier in :season! Claim your rewards on the website.', { tier, season });

/** Alerts the player in the hotel when XP took them to a new tier (website setting battlepass_tier_alerts). */
const alertTierUp = async (seasonId: number, userId: number, xpBefore: number, xpAfter: number): Promise<void> => {
	if ((await settings()).get('battlepass_tier_alerts') === '0') return;
	const row = await db().selectFrom('octane_cms_bp_seasons').select([...seasonColumns]).where('id', '=', seasonId).executeTakeFirst();
	if (!row) return;
	const season = toSeason(row);
	const from = levelOf(season.curve, xpBefore).tier;
	const to = levelOf(season.curve, xpAfter);
	if (to.tier <= from) return;
	await alertUser(userId, tierUpText(env.defaultLocale, season.name, to.tier, to.max));
};

export interface Leader {
	username: string;
	look: string;
	xp: number;
	gold: boolean;
}

/** The season's best players (kept 30 seconds: every page load shows it). */
export const leaderboard = async (seasonId: number, limit = 10): Promise<Leader[]> =>
	memo(`bp:leaders:${seasonId}:${limit}`, 30_000, async () =>
	(
		await db()
			.selectFrom('octane_cms_bp_players as p')
			.innerJoin('users as u', 'u.id', 'p.user_id')
			.select(['u.username', 'u.look', 'p.xp', 'p.gold'])
			.where('p.season_id', '=', seasonId)
			.where('p.xp', '>', 0)
			.orderBy('p.xp', 'desc')
			.orderBy('p.created_at')
			.limit(limit)
			.execute()
	).map((row) => ({ username: row.username, look: row.look, xp: Number(row.xp), gold: row.gold === 1 }))
	);

// ---------------------------------------------------------------- missions

/** The counters behind the missions for one player, read in one go (a missing emulator table counts as 0). */
const readMetrics = (userId: number, wanted: Set<MissionMetric>): Promise<Partial<Record<MissionMetric, number>>> =>
	// Kept a few seconds per player: reloading the page (or the Me page and the game together) counts only once.
	memo(`bp:metrics:${userId}:${[...wanted].sort().join(',')}`, 10_000, () => countMetrics(userId, wanted));

const countMetrics = async (userId: number, wanted: Set<MissionMetric>): Promise<Partial<Record<MissionMetric, number>>> => {
	const one = <T>(query: Promise<T | undefined>, pick: (row: T) => number) => query.then((row) => (row ? pick(row) : 0)).catch(() => 0);
	const count = (text: ReturnType<typeof sql<{ n: number }>>) => text.execute(db()).then((result) => Number(result.rows[0]?.n ?? 0)).catch(() => 0);
	const result: Partial<Record<MissionMetric, number>> = {};
	const tasks: Promise<void>[] = [];
	const add = (metric: MissionMetric, value: Promise<number>) => {
		if (wanted.has(metric)) tasks.push(value.then((n) => void (result[metric] = n)));
	};

	const stats = wanted.has('online_minutes') || wanted.has('achievement_points') || wanted.has('respects_given') || wanted.has('respects_received') || wanted.has('forum_posts')
		? sql<{ online_time: number; achievement_score: number; respects_given: number; respects_received: number; forums_post_count: number }>`
				SELECT online_time, achievement_score, respects_given, respects_received, forums_post_count FROM users_settings WHERE user_id = ${userId}`
				.execute(db())
				.then((found) => found.rows[0])
				.catch(() => undefined)
		: Promise.resolve(undefined);
	add('online_minutes', one(stats, (row) => Math.floor(Number(row.online_time) / 60)));
	add('achievement_points', one(stats, (row) => Number(row.achievement_score)));
	add('respects_given', one(stats, (row) => Number(row.respects_given)));
	add('respects_received', one(stats, (row) => Number(row.respects_received)));
	add('forum_posts', one(stats, (row) => Number(row.forums_post_count)));
	add('friends', count(sql<{ n: number }>`SELECT COUNT(*) AS n FROM messenger_friendships WHERE user_one_id = ${userId}`));
	add('rooms_created', count(sql<{ n: number }>`SELECT COUNT(*) AS n FROM rooms WHERE owner_id = ${userId}`));
	add('photos', count(sql<{ n: number }>`SELECT COUNT(*) AS n FROM camera_web WHERE user_id = ${userId}`));
	add('article_comments', count(sql<{ n: number }>`SELECT COUNT(*) AS n FROM website_article_comments WHERE user_id = ${userId}`));
	// When the player was last in the hotel (unix time); compared with each period's start below.
	add(
		'hotel_visit',
		one(db().selectFrom('users').select('last_online').where('id', '=', userId).executeTakeFirst(), (row) => Number(row.last_online))
	);
	await Promise.all(tasks);
	return result;
};

export interface MissionView {
	id: number;
	title: string;
	description: string;
	period: MissionPeriod;
	metric: MissionMetric;
	target: number;
	xp: number;
	goldOnly: boolean;
	progress: number;
	done: boolean;
	claimed: boolean;
	/** When this period ends (ISO): a new one starts then. */
	resetsAt: string;
}

const missionRows = (seasonId: number) =>
	db()
		.selectFrom('octane_cms_bp_missions')
		.select(['id', 'title', 'description', 'period', 'metric', 'target', 'xp', 'gold_only'])
		.where('enabled', '=', 1)
		.where((eb) => eb.or([eb('season_id', 'is', null), eb('season_id', '=', seasonId)]))
		.orderBy('position')
		.orderBy('id')
		.execute();

/**
 * The season's missions for a player, with progress. The first time a player sees a mission in a period, the
 * counter's value then is noted: progress is what it grew since.
 */
export const playerMissions = async (season: Season, userId: number, now = new Date()): Promise<MissionView[]> => {
	const rows = (await missionRows(season.id)).filter((row) => row.metric in MISSION_METRICS && row.period in { daily: 1, weekly: 1, season: 1 });
	if (!rows.length) return [];

	const metrics = new Set(rows.map((row) => row.metric as MissionMetric));
	const current = await readMetrics(userId, metrics);
	const keyOf = (row: (typeof rows)[number]) => periodKey(row.period as MissionPeriod, now, season.id);

	// Note the counters for missions seen the first time in this period (INSERT IGNORE: a run once noted stays).
	const fresh = rows.filter((row) => !FLAG_METRICS.has(row.metric as MissionMetric));
	if (fresh.length) {
		await sql`INSERT IGNORE INTO octane_cms_bp_mission_runs (mission_id, user_id, period_key, baseline) VALUES ${sql.join(
			fresh.map((row) => sql`(${row.id}, ${userId}, ${keyOf(row)}, ${current[row.metric as MissionMetric] ?? 0})`)
		)}`.execute(db());
	}
	const runs = await db()
		.selectFrom('octane_cms_bp_mission_runs')
		.select(['mission_id', 'period_key', 'baseline', 'claimed_at'])
		.where('user_id', '=', userId)
		.where('mission_id', 'in', rows.map((row) => row.id))
		.execute();
	const runOf = new Map(runs.map((run) => [`${run.mission_id}:${run.period_key}`, run]));

	return rows.map((row) => {
		const period = row.period as MissionPeriod;
		const metric = row.metric as MissionMetric;
		const bounds = periodBounds(period, now, season);
		const run = runOf.get(`${row.id}:${keyOf(row)}`);
		const target = FLAG_METRICS.has(metric) ? 1 : Math.max(1, Number(row.target));
		let progress: number;
		if (metric === 'site_visit') progress = 1;
		else if (metric === 'hotel_visit') progress = (current.hotel_visit ?? 0) * 1000 >= bounds.start.getTime() ? 1 : 0;
		else progress = Math.max(0, (current[metric] ?? 0) - Number(run?.baseline ?? current[metric] ?? 0));
		return {
			id: row.id,
			title: row.title,
			description: row.description ?? '',
			period,
			metric,
			target,
			xp: Number(row.xp),
			goldOnly: row.gold_only === 1,
			progress: Math.min(progress, target),
			done: progress >= target,
			claimed: run?.claimed_at != null,
			resetsAt: bounds.end.toISOString()
		};
	});
};

/** Claims a finished mission's XP. */
export const claimMission = async (userId: number, missionId: number, now = new Date()): Promise<{ xp: number }> => {
	const current = await currentSeason(now);
	if (!current || current.ended) throw new BattlePassError('The season has ended.');
	const { season } = current;
	const pass = await playerPass(season.id, userId);
	const mission = (await playerMissions(season, userId, now)).find((each) => each.id === missionId);
	if (!mission) throw new BattlePassError('This mission is not available.');
	if (mission.goldOnly && !pass.gold) throw new BattlePassError('This mission needs the Gold pass.');
	if (!mission.done) throw new BattlePassError('This mission is not finished yet.');
	if (mission.claimed) throw new BattlePassError('You already claimed this mission.');

	const key = periodKey(mission.period, now, season.id);
	// A flag mission has no run yet: made here. Claimed only once (the row is taken only while claimed_at is empty).
	await sql`INSERT IGNORE INTO octane_cms_bp_mission_runs (mission_id, user_id, period_key, baseline) VALUES (${missionId}, ${userId}, ${key}, 0)`.execute(db());
	const taken = await db()
		.updateTable('octane_cms_bp_mission_runs')
		.set({ claimed_at: now })
		.where('mission_id', '=', missionId)
		.where('user_id', '=', userId)
		.where('period_key', '=', key)
		.where('claimed_at', 'is', null)
		.executeTakeFirst();
	if (Number(taken.numUpdatedRows) === 0) throw new BattlePassError('You already claimed this mission.');

	await addXp(season.id, userId, mission.xp, `mission ${missionId} (${key}): ${mission.title}`);
	return { xp: mission.xp };
};

// ---------------------------------------------------------------- rewards: claiming and delivery

/**
 * The hotel may have given the reward (or part of it) although no clear answer came back. Such a claim is kept for
 * staff to look at ("review") instead of being opened again, so a slow hotel never hands a reward out twice.
 */
export class DeliveryUnknownError extends BattlePassError {
	constructor() {
		super('The hotel could not deliver this reward right now. Try again in a moment.');
	}
}

/** Gives a reward in the game. Throws BattlePassError when the hotel could not take it (nothing was given then). */
export const deliverReward = async (userId: number, reward: Pick<Reward, 'type' | 'value' | 'amount' | 'label'>, message: string): Promise<void> => {
	const currency = currencyTypeOf(reward.type);
	if (currency !== null) {
		try {
			await giveCurrency(userId, currency, reward.amount);
		} catch (error) {
			if (error instanceof RconOutcomeUnknownError) throw new DeliveryUnknownError();
			throw new BattlePassError('The hotel could not deliver this reward right now. Try again in a moment.');
		}
		return;
	}

	const live = await rconReachable();
	const offline = async () => (await db().selectFrom('users').select('online').where('id', '=', userId).executeTakeFirst())?.online === '0';
	const command = async (name: string, data: Record<string, unknown>) => {
		const response = await sendCommand(name, data).catch((error: unknown) => {
			if (error instanceof RconOutcomeUnknownError) throw new DeliveryUnknownError();
			return null;
		});
		if (!response || response.status !== 0) throw new BattlePassError('The hotel could not deliver this reward right now. Try again in a moment.');
	};

	switch (reward.type) {
		case 'badge': {
			const code = String(reward.value ?? '');
			const has = await db().selectFrom('users_badges').select('id').where('user_id', '=', userId).where('badge_code', '=', code).executeTakeFirst();
			if (has) return;
			if (live) return command('givebadge', { user_id: userId, badge: code });
			if (!(await offline())) break;
			await db().insertInto('users_badges').values({ user_id: userId, slot_id: 0, badge_code: code }).execute();
			return;
		}
		case 'furni': {
			const itemId = Number(reward.value);
			const count = Math.min(reward.amount, 25);
			if (live) {
				for (let n = 0; n < count; n++) {
					try {
						await command('sendgift', { user_id: userId, itemid: itemId, message: message.slice(0, 120) });
					} catch (error) {
						// Some of the gifts already arrived: this is not a clean failure that may simply be tried again.
						throw n > 0 ? new DeliveryUnknownError() : error;
					}
				}
				return;
			}
			if (!(await offline())) break;
			await db().insertInto('items').values(Array.from({ length: count }, () => ({ user_id: userId, item_id: itemId }))).execute();
			return;
		}
		case 'clothing': {
			const clothingId = Number(reward.value);
			if (live) return command('giveuserclothing', { user_id: userId, clothing_id: clothingId });
			if (!(await offline())) break;
			await sql`INSERT IGNORE INTO users_clothing (user_id, clothing_id) VALUES (${userId}, ${clothingId})`.execute(db());
			return;
		}
		case 'hc_days':
			if (live) return command('modifysubscription', { user_id: userId, type: 'HABBO_CLUB', action: 'add', duration: Math.min(reward.amount, 3650) * 86_400 });
			break;
	}
	throw new BattlePassError('The hotel could not deliver this reward right now. Try again in a moment.');
};

/** Claims one reward: the tier must be reached, a Gold reward needs the Gold pass, and each is claimed once. */
export const claimReward = async (userId: number, rewardId: number, message: string, now = new Date()): Promise<Reward> => {
	const current = await currentSeason(now);
	if (!current) throw new BattlePassError('There is no season right now.');
	const { season } = current;
	const reward = (await seasonRewards(season.id)).find((each) => each.id === rewardId);
	if (!reward) throw new BattlePassError('This reward is not available.');
	const pass = await playerPass(season.id, userId);
	if (levelOf(season.curve, pass.xp).tier < reward.tier) throw new BattlePassError('Reach tier :tier to claim this reward.', { tier: reward.tier });
	if (reward.track === 'gold' && !pass.gold) throw new BattlePassError('This reward needs the Gold pass.');

	// The claim is noted first, so a double click never gives it twice; it goes again when delivery fails.
	const noted = await sql`INSERT IGNORE INTO octane_cms_bp_claims (reward_id, user_id, season_id, status) VALUES (${rewardId}, ${userId}, ${season.id}, 'delivering')`.execute(db());
	if (Number(noted.numAffectedRows ?? 0) === 0) throw new BattlePassError('You already claimed this reward.');
	try {
		await deliverReward(userId, reward, message);
	} catch (error) {
		if (error instanceof DeliveryUnknownError) {
			await db().updateTable('octane_cms_bp_claims').set({ status: 'review' }).where('reward_id', '=', rewardId).where('user_id', '=', userId).execute();
			console.error(`[battle pass] reward ${rewardId} for user ${userId}: delivery outcome unknown, claim kept for review`);
			throw error;
		}
		await db().deleteFrom('octane_cms_bp_claims').where('reward_id', '=', rewardId).where('user_id', '=', userId).execute();
		throw error instanceof BattlePassError ? error : new BattlePassError('The hotel could not deliver this reward right now. Try again in a moment.');
	}
	await db().updateTable('octane_cms_bp_claims').set({ status: 'delivered' }).where('reward_id', '=', rewardId).where('user_id', '=', userId).execute();
	return reward;
};

/** Every reward the player can claim now; one the hotel could not deliver stays for later. */
export const claimAll = async (userId: number, message: string, now = new Date()): Promise<{ claimed: Reward[]; error: BattlePassError | null }> => {
	const current = await currentSeason(now);
	if (!current) throw new BattlePassError('There is no season right now.');
	const { season } = current;
	const [rewards, pass] = await Promise.all([seasonRewards(season.id), playerPass(season.id, userId)]);
	const tier = levelOf(season.curve, pass.xp).tier;
	const open = rewards.filter((reward) => reward.tier <= tier && (reward.track === 'free' || pass.gold) && !pass.claimed.includes(reward.id));
	const claimed: Reward[] = [];
	let failed: BattlePassError | null = null;
	let misses = 0;
	// One reward the hotel will not take (a wrong badge code) must not hold back the others; when the hotel is down
	// they all fail, so it stops after three misses in a row.
	for (const reward of open) {
		try {
			claimed.push(await claimReward(userId, reward.id, message, now));
			misses = 0;
		} catch (error) {
			if (error instanceof BattlePassError && error.message === 'You already claimed this reward.') continue;
			failed = error instanceof BattlePassError ? error : new BattlePassError('The hotel could not deliver this reward right now. Try again in a moment.');
			if (++misses >= 3) break;
		}
	}
	return { claimed, error: failed };
};

// ---------------------------------------------------------------- the Gold pass

const setGold = (seasonId: number, userId: number, now: Date, executor = db()) =>
	sql`INSERT INTO octane_cms_bp_players (season_id, user_id, gold, gold_at) VALUES (${seasonId}, ${userId}, 1, ${now})
		ON DUPLICATE KEY UPDATE gold = 1, gold_at = COALESCE(gold_at, VALUES(gold_at))`.execute(executor);

/**
 * Buys the Gold pass for this season with the season's currency (live through RCON, else from an offline player).
 * One purchase per player at a time (a database lock, so also across servers): two clicks at once never pay twice.
 */
export const buyGold = async (userId: number, now = new Date()): Promise<void> =>
	db()
		.connection()
		.execute(async (connection) => {
			const lock = `octane_cms_bp_gold_${userId}`;
			const got = await sql<{ locked: number | null }>`SELECT GET_LOCK(${lock}, 0) AS locked`.execute(connection);
			if (Number(got.rows[0]?.locked) !== 1) throw new BattlePassError('Your purchase is already being handled. Wait a moment.');
			try {
				await buyGoldNow(userId, now);
			} finally {
				await sql`SELECT RELEASE_LOCK(${lock})`.execute(connection);
			}
		});

const buyGoldNow = async (userId: number, now: Date): Promise<void> => {
	const current = await currentSeason(now);
	if (!current || current.ended) throw new BattlePassError('The season has ended.');
	const { season } = current;
	if ((await playerPass(season.id, userId)).gold) throw new BattlePassError('You already have the Gold pass.');
	const type = currencyTypeOf(season.goldCurrency) ?? 5;

	if (season.goldPrice === 0) {
		await setGold(season.id, userId, now);
		return;
	}

	if (await rconReachable()) {
		try {
			await adjustCurrencyNow(userId, type, -season.goldPrice, true);
		} catch (error) {
			if (error instanceof RconInsufficientFundsError) throw new BattlePassError('You do not have enough :currency.', { currency: season.goldCurrency });
			throw new BattlePassError('The hotel did not take the payment. Nothing was changed.');
		}
		try {
			await setGold(season.id, userId, now);
		} catch (error) {
			await adjustCurrencyNow(userId, type, season.goldPrice, false).catch(() => console.error('[octane-cms] battle pass: the Gold pass refund failed for player', userId));
			throw error;
		}
		return;
	}

	try {
		await spendingTransaction(userId, async (trx) => {
				await spendOffline(trx, userId, type, season.goldPrice);
				await setGold(season.id, userId, now, trx);
			});
	} catch (error) {
		if (error instanceof SpendError) {
			if (error.reason === 'busy') throw new BattlePassError('Another purchase is still being made. Please try again in a moment.');
			throw new BattlePassError(error.reason === 'funds' ? 'You do not have enough :currency.' : 'The hotel cannot take payments right now. Leave the hotel and try again.', { currency: season.goldCurrency });
		}
		throw error;
	}
};

/** Staff: gives or takes the Gold pass (no payment). */
export const setGoldByStaff = async (seasonId: number, userId: number, gold: boolean, now = new Date()): Promise<void> => {
	if (gold) await setGold(seasonId, userId, now);
	else await db().updateTable('octane_cms_bp_players').set({ gold: 0, gold_at: null }).where('season_id', '=', seasonId).where('user_id', '=', userId).execute();
};

// ---------------------------------------------------------------- a player's pass at a glance (Me page, game client)

export interface PassSummary {
	season: { name: string; endsAt: string; ended: boolean; accent: string; maxTier: number };
	xp: number;
	gold: boolean;
	level: { tier: number; into: number; needed: number; max: boolean };
	/** Rewards the player reached and can claim now. */
	rewardsReady: number;
	/** Finished missions whose XP waits to be claimed. */
	missionsReady: number;
}

/** The player's tier and what waits for them in the current season (null when no season runs). */
export const passSummary = async (userId: number, now = new Date()): Promise<PassSummary | null> => {
	const current = await currentSeason(now);
	if (!current) return null;
	const { season, ended } = current;
	const [pass, rewards, missions] = await Promise.all([playerPass(season.id, userId), seasonRewards(season.id), ended ? Promise.resolve([]) : playerMissions(season, userId, now)]);
	const level = levelOf(season.curve, pass.xp);
	return {
		season: { name: season.name, endsAt: season.endsAt.toISOString(), ended, accent: season.accent, maxTier: season.curve.maxTier },
		xp: pass.xp,
		gold: pass.gold,
		level,
		rewardsReady: rewards.filter((reward) => reward.tier <= level.tier && (reward.track === 'free' || pass.gold) && !pass.claimed.includes(reward.id)).length,
		missionsReady: missions.filter((mission) => mission.done && !mission.claimed && (!mission.goldOnly || pass.gold)).length
	};
};

// ---------------------------------------------------------------- top player prizes

export interface Prize {
	id: number;
	rankFrom: number;
	rankTo: number;
	type: RewardType;
	value: string | null;
	amount: number;
	label: string;
	image: string | null;
}

export const seasonPrizes = async (seasonId: number): Promise<Prize[]> => {
	const rows = await db().selectFrom('octane_cms_bp_prizes').selectAll().where('season_id', '=', seasonId).orderBy('rank_from').orderBy('id').execute().catch(() => []);
	const imageOf = await imageResolver(rows);
	return rows.map((row) => ({
		id: row.id,
		rankFrom: Math.max(1, Number(row.rank_from)),
		rankTo: Math.max(Number(row.rank_from), Number(row.rank_to)),
		type: (row.type in REWARD_TYPES ? row.type : 'credits') as RewardType,
		value: row.value,
		amount: Math.max(1, Number(row.amount)),
		label: row.label ?? '',
		image: imageOf(row)
	}));
};

/** What this player won in a season (after it ended), with the rank. */
export const playerPrizes = async (seasonId: number, userId: number): Promise<{ rank: number; prizeIds: number[]; delivered: boolean } | null> => {
	const rows = await db().selectFrom('octane_cms_bp_prize_awards').select(['prize_id', 'rank', 'status']).where('season_id', '=', seasonId).where('user_id', '=', userId).execute().catch(() => []);
	if (!rows.length) return null;
	return { rank: Number(rows[0].rank), prizeIds: rows.map((row) => row.prize_id), delivered: rows.every((row) => row.status === 'delivered') };
};

/** How often a prize is tried while the hotel cannot take it (once a minute: about a day). */
const PRIZE_ATTEMPTS = 1440;

/**
 * Hands out the prizes of every season that ended: the ranking is the leaderboard's (most XP; on a tie, who started
 * first), noted once, then delivered. A prize the hotel could not take now (HC days while the emulator is down) is
 * tried again on the next round. Runs every minute from the server's timer.
 */
export const awardSeasonPrizes = async (now = new Date()): Promise<number> => {
	// Seasons that ended and were not ranked yet: taken one by one (the UPDATE makes sure only one server does it).
	const ended = await db()
		.selectFrom('octane_cms_bp_seasons')
		.select(['id', 'name'])
		.where('published', '=', 1)
		.where('ends_at', '<=', now)
		.where('prizes_awarded_at', 'is', null)
		.execute()
		.catch(() => []);
	for (const season of ended) {
		const taken = await db().updateTable('octane_cms_bp_seasons').set({ prizes_awarded_at: now }).where('id', '=', season.id).where('prizes_awarded_at', 'is', null).executeTakeFirst();
		if (Number(taken.numUpdatedRows) === 0) continue;
		const prizes = await seasonPrizes(season.id);
		if (!prizes.length) continue;
		const last = Math.min(1000, Math.max(...prizes.map((prize) => prize.rankTo)));
		const ranking = await db()
			.selectFrom('octane_cms_bp_players')
			.select('user_id')
			.where('season_id', '=', season.id)
			.where('xp', '>', 0)
			.orderBy('xp', 'desc')
			.orderBy('created_at')
			.limit(last)
			.execute();
		const rows = ranking.flatMap((player, index) =>
			prizes.filter((prize) => index + 1 >= prize.rankFrom && index + 1 <= prize.rankTo).map((prize) => ({ prize_id: prize.id, user_id: player.user_id, season_id: season.id, rank: index + 1 }))
		);
		if (rows.length) await db().insertInto('octane_cms_bp_prize_awards').values(rows).ignore().execute();
	}

	// Deliver what is waiting (also prizes a round before could not deliver).
	const pending = await db()
		.selectFrom('octane_cms_bp_prize_awards as a')
		.innerJoin('octane_cms_bp_prizes as p', 'p.id', 'a.prize_id')
		.innerJoin('octane_cms_bp_seasons as s', 's.id', 'a.season_id')
		.select(['a.prize_id', 'a.user_id', 'a.rank', 'a.attempts', 'p.type', 'p.value', 'p.amount', 'p.label', 's.name as season'])
		.where('a.status', '=', 'pending')
		.orderBy('a.created_at')
		.limit(200)
		.execute()
		.catch(() => []);
	let delivered = 0;
	const won = new Map<number, { season: string; rank: number; names: string[] }>();
	for (const award of pending) {
		const reward = { type: (award.type in REWARD_TYPES ? award.type : 'credits') as RewardType, value: award.value, amount: Math.max(1, Number(award.amount)), label: award.label ?? '' };
		try {
			await deliverReward(award.user_id, reward, `${award.season}: #${award.rank}`);
		} catch (error) {
			// The hotel may have taken part or all of it: sending again could give the prize twice, so staff check it.
			const status = error instanceof DeliveryUnknownError ? 'review' : Number(award.attempts) + 1 >= PRIZE_ATTEMPTS ? 'failed' : 'pending';
			await db()
				.updateTable('octane_cms_bp_prize_awards')
				.set({ attempts: Number(award.attempts) + 1, status })
				.where('prize_id', '=', award.prize_id)
				.where('user_id', '=', award.user_id)
				.execute();
			continue;
		}
		await db().updateTable('octane_cms_bp_prize_awards').set({ status: 'delivered', delivered_at: now }).where('prize_id', '=', award.prize_id).where('user_id', '=', award.user_id).execute();
		delivered++;
		const entry = won.get(award.user_id) ?? { season: award.season, rank: Number(award.rank), names: [] };
		entry.names.push(rewardName(reward, (text) => translate(env.defaultLocale, text)));
		won.set(award.user_id, entry);
	}
	// One alert per winner (a player who is not in the hotel finds the prizes in the inventory or wallet).
	for (const [userId, entry] of won) {
		const text = translate(env.defaultLocale, 'Congratulations! You finished #:rank in :season and won :prizes.', { rank: entry.rank, season: entry.season, prizes: entry.names.join(', ') });
		await alertUser(userId, `🏆 ${text}`).catch(() => undefined);
	}
	return delivered;
};

// ---------------------------------------------------------------- Discord

/** A season's start is still posted this long after it (after a restart, say). */
const SEASON_LATE_MS = 24 * 3_600_000;

/** The webhook's message (JSON body) for a season that started. */
export const seasonMessage = (season: Season, options: { hotel: string; locale: string; mention: string }) => {
	const t = (text: string, values?: Record<string, string | number>) => translate(options.locale, text, values);
	const role = /^<@&(\d+)>$/.exec(options.mention)?.[1];
	const gold = `${season.goldPrice} ${t(REWARD_TYPES[season.goldCurrency as RewardType]?.label ?? season.goldCurrency)}`;
	return {
		username: options.hotel.slice(0, 80) || 'Hotel',
		content: options.mention || undefined,
		allowed_mentions: { parse: options.mention === '@everyone' || options.mention === '@here' ? ['everyone'] : [], roles: role ? [role] : [] },
		embeds: [
			{
				author: { name: t('New battle pass season') },
				title: season.name.slice(0, 256),
				url: `${env.origin}/battle-pass`,
				description: season.description.slice(0, 1000) || undefined,
				color: parseInt(season.accent.slice(1), 16),
				fields: [
					{ name: t('Ends'), value: `${stamp(season.endsAt, 'F')} (${stamp(season.endsAt, 'R')})`, inline: false },
					{ name: t('Tiers'), value: String(season.curve.maxTier), inline: true },
					{ name: t('Gold pass'), value: gold, inline: true }
				],
				image: season.banner ? { url: absolute(season.banner) } : undefined,
				footer: { text: `${options.hotel} · ${t('Battle pass')}`.slice(0, 200) },
				timestamp: season.startsAt.toISOString()
			}
		]
	};
};

/**
 * Posts a season to Discord when it starts (the events webhook; website setting discord_battlepass_on_start), once,
 * while the battle pass is switched on in the theme. Returns how many went out.
 */
export const announceSeasons = async (now = new Date()): Promise<number> => {
	const values = await settings();
	const webhook = values.get('discord_events_webhook') ?? '';
	if (!isDiscordWebhook(webhook) || values.get('discord_battlepass_on_start') === '0') return 0;
	if ((await themeValues())[themeName]?.battlepass !== '1') return 0;
	const options = { hotel: values.get('hotel_name') ?? 'Hotel', locale: env.defaultLocale, mention: values.get('discord_events_mention') ?? '' };

	const rows = await db()
		.selectFrom('octane_cms_bp_seasons')
		.select([...seasonColumns])
		.where('published', '=', 1)
		.where('discord_announced_at', 'is', null)
		.where('starts_at', '<=', now)
		.where('starts_at', '>', new Date(now.getTime() - SEASON_LATE_MS))
		.where('ends_at', '>', now)
		.orderBy('starts_at')
		.limit(2)
		.execute();

	let sent = 0;
	for (const row of rows) {
		// Claimed first, so two servers never post one twice; given back when Discord did not take it.
		const claimed = await db().updateTable('octane_cms_bp_seasons').set({ discord_announced_at: now }).where('id', '=', row.id).where('discord_announced_at', 'is', null).executeTakeFirst();
		if (Number(claimed.numUpdatedRows) === 0) continue;
		if (await post(webhook, seasonMessage(toSeason(row), options))) {
			sent++;
			continue;
		}
		await db().updateTable('octane_cms_bp_seasons').set({ discord_announced_at: null }).where('id', '=', row.id).execute();
		break;
	}
	return sent;
};
