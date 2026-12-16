/**
 * The points ↔ diamonds exchange as arithmetic only, shared by the server (which prices every trade) and the page
 * (which shows the same quote while the player types).
 *
 * - A pool holds a reserve of each currency; the rate is points per diamond, `points / diamonds`.
 * - A trade pays its input into the pool and takes its output out, keeping `points × diamonds` constant: buying
 *   diamonds makes them dearer, selling makes them cheaper, and a trade moves the rate more the bigger it is against
 *   the pool's depth.
 * - A fee is taken from the input before it reaches the pool and is burned: it leaves the hotel's economy.
 * - Between trades the rate drifts back towards the target staff set, a share of the way per day.
 * - A trade that would take the rate past the floor or the ceiling is refused; maxIn says how far a player can go.
 *
 * What a player gets is always rounded down and the fee is rounded up: the exchange never creates a fraction of a
 * currency.
 */

export interface Pool {
	points: number;
	diamonds: number;
}

export interface MarketRules {
	/** Share of the input burned, in basis points (100 = 1%). */
	feeBps: number;
	/** Points per diamond the rate drifts back to. */
	target: number;
	floor: number;
	ceiling: number;
	/** Share of the way back to the target covered per day, in basis points. */
	driftBps: number;
}

/** buy: points in, diamonds out. sell: diamonds in, points out. */
export type Side = 'buy' | 'sell';

export type Quote =
	| { ok: true; side: Side; amountIn: number; amountOut: number; fee: number; pool: Pool; rateBefore: number; rateAfter: number }
	| { ok: false; reason: 'tooSmall' | 'pastLimit' | 'closed' };

const DAY_MS = 86_400_000;

/** The largest amount a trade may name: well inside a signed INT column. */
export const MAX_AMOUNT = 2_000_000_000;

export const rateOf = (pool: Pool): number => pool.points / pool.diamonds;

/** The same depth (`points × diamonds`) at another rate. */
export const atRate = (pool: Pool, rate: number): Pool => {
	const depth = pool.points * pool.diamonds;
	return { points: Math.sqrt(depth * rate), diamonds: Math.sqrt(depth / rate) };
};

/** A fresh pool at a rate, `diamonds` deep. */
export const poolAt = (rate: number, diamonds: number): Pool => ({ points: diamonds * rate, diamonds });

/** The pool after `elapsedMs` of drift: the rate covers a share of the way to the target, on a log scale so that up and down are symmetric. */
export const drift = (pool: Pool, rules: MarketRules, elapsedMs: number): Pool => {
	if (!(elapsedMs > 0) || rules.driftBps <= 0) return pool;
	const perDay = Math.min(rules.driftBps, 10_000) / 10_000;
	const share = 1 - (1 - perDay) ** (elapsedMs / DAY_MS);
	const rate = rateOf(pool);
	return atRate(pool, rate * (rules.target / rate) ** share);
};

/** What `amountIn` gets on this side, and the pool after it. */
export const quote = (pool: Pool, rules: MarketRules, side: Side, amountIn: number): Quote => {
	if (!Number.isSafeInteger(amountIn) || amountIn < 1 || amountIn > MAX_AMOUNT) return { ok: false, reason: 'tooSmall' };
	if (!(pool.points > 0 && pool.diamonds > 0)) return { ok: false, reason: 'closed' };

	const fee = Math.ceil((amountIn * rules.feeBps) / 10_000);
	const into = amountIn - fee;
	const [reserveIn, reserveOut] = side === 'buy' ? [pool.points, pool.diamonds] : [pool.diamonds, pool.points];
	const amountOut = Math.floor((reserveOut * into) / (reserveIn + into));
	if (into <= 0 || amountOut < 1) return { ok: false, reason: 'tooSmall' };

	const after: Pool = side === 'buy' ? { points: pool.points + into, diamonds: pool.diamonds - amountOut } : { points: pool.points - amountOut, diamonds: pool.diamonds + into };
	const rateAfter = rateOf(after);
	if (!(after.points > 0 && after.diamonds > 0) || rateAfter < rules.floor || rateAfter > rules.ceiling) return { ok: false, reason: 'pastLimit' };

	return { ok: true, side, amountIn, amountOut, fee, pool: after, rateBefore: rateOf(pool), rateAfter };
};

/**
 * The largest input this side takes before the rate would pass its limit (0 when it is already there). A bigger input
 * only ever moves the rate further, so a binary search over quote finds it exactly, rounding included.
 */
export const maxIn = (pool: Pool, rules: MarketRules, side: Side): number => {
	if (quote(pool, rules, side, MAX_AMOUNT).ok) return MAX_AMOUNT;
	let low = 0;
	let high = MAX_AMOUNT;
	while (high - low > 1) {
		const middle = Math.floor((low + high) / 2);
		const result = quote(pool, rules, side, middle);
		if (result.ok || result.reason === 'tooSmall') low = middle;
		else high = middle;
	}
	return low > 0 && quote(pool, rules, side, low).ok ? low : 0;
};

/** Diamonds a trade moves, whichever way: what the daily limit counts. */
export const diamondsMoved = (side: Side, amountIn: number, amountOut: number): number => (side === 'buy' ? amountOut : amountIn);
