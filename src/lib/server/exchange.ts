import { sql, type Kysely, type Transaction } from 'kysely';
import { diamondsMoved, drift, MAX_AMOUNT, maxIn, type MarketRules, type Pool, poolAt, quote, rateOf, type Side } from '../exchangeMarket';
import { loginUnderway } from './client';
import { CURRENCY_TYPE, SpendError, spendingTransaction, spendOffline } from './currency';
import { db } from './database';
import type { Database } from './db/schema';

/**
 * The points ↔ diamonds exchange: the pool and its rules (octane_cms_exchange, one row), every trade, and the rate each
 * hour (migration 66). Prices come from exchangeMarket.ts, the same code the page uses for its live quote.
 *
 * A trade runs while the player's wallet is locked (spendingTransaction, as the home shop and the badge drawer), so it
 * cannot race a purchase spending the same balance. In its transaction the player row is locked first (refused in the
 * hotel or while logging in: the emulator keeps balances in memory and would write its own copy back), then the pool;
 * the pool, the trade and the hour's rate are written, and the balances change last, since a rollback may not undo them.
 *
 * Times are the database's, in UTC: drift, the daily limit and the hourly rate never depend on the Node clock.
 */

const POOL_ID = 1;
const THIS_HOUR = sql`DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%d %H:00:00')`;
const ISO = (column: string) => sql<string>`DATE_FORMAT(${sql.ref(column)}, '%Y-%m-%dT%H:%i:%sZ')`;

type Executor = Kysely<Database> | Transaction<Database>;

interface PoolRow {
	enabled: number;
	reserve_points: number;
	reserve_diamonds: number;
	fee_bps: number;
	target_rate: number;
	floor_rate: number;
	ceiling_rate: number;
	drift_bps: number;
	daily_limit: number;
	elapsed_ms: number | string | null;
}

export interface Market {
	enabled: boolean;
	rules: MarketRules;
	dailyLimit: number;
	/** The pool as it stands now, drift included. */
	pool: Pool;
}

const marketOf = (row: PoolRow): Market => {
	const rules: MarketRules = {
		feeBps: Number(row.fee_bps),
		target: Number(row.target_rate),
		floor: Number(row.floor_rate),
		ceiling: Number(row.ceiling_rate),
		driftBps: Number(row.drift_bps)
	};
	return {
		enabled: Number(row.enabled) === 1,
		rules,
		dailyLimit: Number(row.daily_limit),
		pool: drift({ points: Number(row.reserve_points), diamonds: Number(row.reserve_diamonds) }, rules, Number(row.elapsed_ms ?? 0))
	};
};

const readMarket = async (executor: Executor, lock = false): Promise<Market | null> => {
	const result = await sql<PoolRow>`
		SELECT enabled, reserve_points, reserve_diamonds, fee_bps, target_rate, floor_rate, ceiling_rate, drift_bps, daily_limit,
		       TIMESTAMPDIFF(MICROSECOND, drifted_at, UTC_TIMESTAMP(3)) / 1000 AS elapsed_ms
		FROM octane_cms_exchange WHERE id = ${POOL_ID} ${lock ? sql`FOR UPDATE` : sql``}`.execute(executor);
	const row = result.rows[0];
	return row ? marketOf(row) : null;
};

/** Whether the exchange is open, for the menus; a hotel without the table simply has none. */
export const exchangeOpen = async (): Promise<boolean> =>
	Number((await db().selectFrom('octane_cms_exchange').select('enabled').where('id', '=', POOL_ID).executeTakeFirst().catch(() => undefined))?.enabled ?? 0) === 1;

/** Diamonds this player moved in the last 24 hours, both ways: what the daily limit counts. */
const movedToday = async (executor: Executor, userId: number): Promise<number> => {
	const result = await sql<{ n: number | string | null }>`
		SELECT SUM(IF(side = 'buy', amount_out, amount_in)) AS n FROM octane_cms_exchange_trades
		WHERE user_id = ${userId} AND created_at >= UTC_TIMESTAMP(3) - INTERVAL 1 DAY`.execute(executor);
	return Number(result.rows[0]?.n ?? 0);
};

/** The rate each hour over the last `days` days, oldest first. */
const rateHistory = async (days: number) =>
	(
		await db()
			.selectFrom('octane_cms_exchange_rates')
			.select([ISO('hour').as('at'), 'rate'])
			.where(sql<boolean>`hour >= UTC_TIMESTAMP() - INTERVAL ${days} DAY`)
			.orderBy('hour')
			.execute()
	).map((row) => ({ at: row.at, value: Number(row.rate) }));

/** The first look in an hour records the drifted rate, so the chart shows drift even when nobody trades. */
const recordRate = (rate: number) => sql`INSERT IGNORE INTO octane_cms_exchange_rates (hour, rate) VALUES (${THIS_HOUR}, ${rate})`.execute(db()).catch(() => undefined);

const rateDayAgo = async (): Promise<number | null> => {
	const row = await db().selectFrom('octane_cms_exchange_rates').select('rate').where(sql<boolean>`hour <= UTC_TIMESTAMP() - INTERVAL 1 DAY`).orderBy('hour', 'desc').limit(1).executeTakeFirst();
	return row ? Number(row.rate) : null;
};

const tradesOf = (userId: number | null, limit: number) => {
	let query = db()
		.selectFrom('octane_cms_exchange_trades as t')
		.leftJoin('users as u', 'u.id', 't.user_id')
		.select(['t.id', 't.user_id', 'u.username', 't.side', 't.amount_in', 't.amount_out', 't.fee', 't.rate_after', ISO('t.created_at').as('at')])
		.orderBy('t.id', 'desc')
		.limit(limit);
	if (userId !== null) query = query.where('t.user_id', '=', userId);
	return query.execute().then((rows) =>
		rows.map((row) => ({
			id: row.id,
			user: { id: row.user_id, username: row.username },
			side: row.side,
			amountIn: Number(row.amount_in),
			amountOut: Number(row.amount_out),
			fee: Number(row.fee),
			rate: Number(row.rate_after),
			at: row.at
		}))
	);
};

/** What the site's exchange page shows a signed-in player. */
export const exchangePage = async (userId: number) => {
	const market = await readMarket(db());
	if (!market) return null;
	const rate = rateOf(market.pool);
	await recordRate(rate);
	const [history, previous, used, trades, player] = await Promise.all([
		rateHistory(30),
		rateDayAgo(),
		movedToday(db(), userId),
		tradesOf(userId, 10),
		db().selectFrom('users').select('online').where('id', '=', userId).executeTakeFirst()
	]);
	const left = Math.max(0, market.dailyLimit - used);
	return {
		open: market.enabled,
		rate,
		change24h: previous ? (rate - previous) / previous : null,
		feeBps: market.rules.feeBps,
		floor: market.rules.floor,
		ceiling: market.rules.ceiling,
		dailyLimit: market.dailyLimit,
		leftToday: left,
		/** The biggest trade the rate's limits allow right now (the daily limit and the balance come on top). */
		maxBuy: maxIn(market.pool, market.rules, 'buy'),
		maxSell: Math.min(maxIn(market.pool, market.rules, 'sell'), left),
		/** For the page's live quote; the server prices the trade again. */
		pool: market.pool,
		rules: market.rules,
		inHotel: player?.online !== '0',
		history,
		trades
	};
};

export type TradeRefusal = 'closed' | 'tooSmall' | 'pastLimit' | 'moved' | 'dailyLimit' | 'online' | 'funds' | 'busy';
export type TradeResult = { ok: true; side: Side; amountIn: number; amountOut: number; fee: number } | { ok: false; reason: TradeRefusal };

class Refused extends Error {
	constructor(public readonly reason: TradeRefusal) {
		super(reason);
	}
}

/** Reads a trade from a form; null when it is not one. */
export const readTrade = (form: FormData): { side: Side; amountIn: number; minOut: number } | null => {
	const side = form.get('side');
	const amountIn = Number(form.get('amountIn'));
	const minOut = Number(form.get('minOut'));
	if (side !== 'buy' && side !== 'sell') return null;
	if (![amountIn, minOut].every((n) => Number.isSafeInteger(n) && n >= 1 && n <= MAX_AMOUNT)) return null;
	return { side, amountIn, minOut };
};

/** One trade for a player out of the hotel. `minOut` is what they saw: they never get less. */
export const trade = async (userId: number, side: Side, amountIn: number, minOut: number): Promise<TradeResult> => {
	try {
		return await spendingTransaction(userId, async (trx) => {
			const player = await trx.selectFrom('users').select(['online', 'auth_ticket']).where('id', '=', userId).forUpdate().executeTakeFirst();
			if (!player || player.online !== '0' || (await loginUnderway(trx, userId, player.auth_ticket ?? ''))) throw new Refused('online');

			const market = await readMarket(trx, true);
			if (!market?.enabled) throw new Refused('closed');
			const q = quote(market.pool, market.rules, side, amountIn);
			if (!q.ok) throw new Refused(q.reason);
			if (q.amountOut < minOut) throw new Refused('moved');
			if ((await movedToday(trx, userId)) + diamondsMoved(side, q.amountIn, q.amountOut) > market.dailyLimit) throw new Refused('dailyLimit');

			await trx
				.updateTable('octane_cms_exchange')
				.set({ reserve_points: q.pool.points, reserve_diamonds: q.pool.diamonds, drifted_at: sql`UTC_TIMESTAMP(3)` })
				.where('id', '=', POOL_ID)
				.execute();
			await trx
				.insertInto('octane_cms_exchange_trades')
				.values({ user_id: userId, side, amount_in: q.amountIn, amount_out: q.amountOut, fee: q.fee, rate_after: q.rateAfter, created_at: sql`UTC_TIMESTAMP(3)` })
				.execute();
			await sql`INSERT INTO octane_cms_exchange_rates (hour, rate) VALUES (${THIS_HOUR}, ${q.rateAfter}) ON DUPLICATE KEY UPDATE rate = VALUES(rate)`.execute(trx);

			// The balances last: the payment checks the funds and refuses before anything of the player's changes.
			const [from, to] = side === 'buy' ? [CURRENCY_TYPE.points, CURRENCY_TYPE.diamonds] : [CURRENCY_TYPE.diamonds, CURRENCY_TYPE.points];
			await spendOffline(trx, userId, from, q.amountIn);
			await sql`INSERT INTO users_currency (user_id, type, amount) VALUES (${userId}, ${to}, ${q.amountOut}) ON DUPLICATE KEY UPDATE amount = amount + VALUES(amount)`.execute(trx);

			return { ok: true as const, side, amountIn: q.amountIn, amountOut: q.amountOut, fee: q.fee };
		});
	} catch (failure) {
		if (failure instanceof Refused) return { ok: false, reason: failure.reason };
		if (failure instanceof SpendError) return { ok: false, reason: failure.reason };
		throw failure;
	}
};

/** Housekeeping: the rules, the pool, the last day, the rate over 30 days and the latest trades (of one player, or all). */
export const exchangeAdmin = async (playerId: number | null) => {
	const market = await readMarket(db());
	if (!market) return null;
	const [day, history, trades] = await Promise.all([
		sql<{ trades: number; bought: number | null; sold: number | null; points_burned: number | null; diamonds_burned: number | null; players: number }>`
			SELECT COUNT(*) AS trades, SUM(IF(side = 'buy', amount_out, 0)) AS bought, SUM(IF(side = 'sell', amount_in, 0)) AS sold,
			       SUM(IF(side = 'buy', fee, 0)) AS points_burned, SUM(IF(side = 'sell', fee, 0)) AS diamonds_burned, COUNT(DISTINCT user_id) AS players
			FROM octane_cms_exchange_trades WHERE created_at >= UTC_TIMESTAMP(3) - INTERVAL 1 DAY`.execute(db()),
		rateHistory(30),
		tradesOf(playerId, 50)
	]);
	const row = day.rows[0];
	return {
		enabled: market.enabled,
		rate: rateOf(market.pool),
		pool: market.pool,
		rules: market.rules,
		dailyLimit: market.dailyLimit,
		history,
		day: {
			trades: Number(row?.trades ?? 0),
			players: Number(row?.players ?? 0),
			diamondsBought: Number(row?.bought ?? 0),
			diamondsSold: Number(row?.sold ?? 0),
			pointsBurned: Number(row?.points_burned ?? 0),
			diamondsBurned: Number(row?.diamonds_burned ?? 0)
		},
		trades
	};
};

export interface ExchangeRules extends MarketRules {
	enabled: boolean;
	dailyLimit: number;
	/** Diamonds in the pool: how far one trade moves the rate. */
	depth: number;
	/** Start again at the target instead of the rate the market reached. */
	resetToTarget: boolean;
}

const number = (form: FormData, name: string) => {
	const raw = String(form.get(name) ?? '').trim();
	return raw === '' ? Number.NaN : Number(raw);
};

/** The rules from the housekeeping form, or what is wrong with them (English: the housekeeping translates it). */
export const readRules = (form: FormData): ExchangeRules | string => {
	const fee = number(form, 'fee');
	const drift = number(form, 'drift');
	const rules: ExchangeRules = {
		enabled: form.get('enabled') === 'on',
		feeBps: Math.round(fee * 100),
		target: number(form, 'target'),
		floor: number(form, 'floor'),
		ceiling: number(form, 'ceiling'),
		driftBps: Math.round(drift * 100),
		dailyLimit: number(form, 'dailyLimit'),
		depth: number(form, 'depth'),
		resetToTarget: form.get('resetToTarget') === 'on'
	};
	if (!(fee >= 0 && fee <= 20)) return 'The fee is a share from 0 to 20 percent.';
	if (!(drift >= 0 && drift <= 100)) return 'The drift is a share from 0 to 100 percent a day.';
	if (![rules.target, rules.floor, rules.ceiling].every((n) => n > 0 && n <= 1_000_000)) return 'Rates are points per diamond, above 0 and up to 1000000.';
	if (!(rules.floor < rules.target && rules.target < rules.ceiling)) return 'The floor must be below the target, and the target below the ceiling.';
	if (!(Number.isInteger(rules.dailyLimit) && rules.dailyLimit >= 0 && rules.dailyLimit <= 1_000_000)) return 'The daily limit is a whole number of diamonds from 0 to 1000000.';
	if (!(Number.isInteger(rules.depth) && rules.depth >= 100 && rules.depth <= 100_000_000)) return 'The depth is a whole number of diamonds from 100 to 100000000.';
	return rules;
};

/** Saves the rules. The rate stays where the market took it (unless reset), kept inside the new limits. */
export const saveRules = async (rules: ExchangeRules): Promise<{ rate: number } | null> =>
	db()
		.transaction()
		.execute(async (trx) => {
			const market = await readMarket(trx, true);
			if (!market) return null;
			const rate = Math.min(rules.ceiling, Math.max(rules.floor, rules.resetToTarget ? rules.target : rateOf(market.pool)));
			const pool = poolAt(rate, rules.depth);
			await trx
				.updateTable('octane_cms_exchange')
				.set({
					enabled: rules.enabled ? 1 : 0,
					fee_bps: rules.feeBps,
					target_rate: rules.target,
					floor_rate: rules.floor,
					ceiling_rate: rules.ceiling,
					drift_bps: rules.driftBps,
					daily_limit: rules.dailyLimit,
					reserve_points: pool.points,
					reserve_diamonds: pool.diamonds,
					drifted_at: sql`UTC_TIMESTAMP(3)`
				})
				.where('id', '=', POOL_ID)
				.execute();
			await sql`INSERT INTO octane_cms_exchange_rates (hour, rate) VALUES (${THIS_HOUR}, ${rate}) ON DUPLICATE KEY UPDATE rate = VALUES(rate)`.execute(trx);
			return { rate };
		});
