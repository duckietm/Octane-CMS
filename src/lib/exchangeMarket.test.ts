import { describe, expect, it } from 'vitest';
import { atRate, drift, maxIn, type MarketRules, poolAt, quote, rateOf } from './exchangeMarket';

const rules: MarketRules = { feeBps: 100, target: 100, floor: 50, ceiling: 200, driftBps: 1000 };
const pool = poolAt(100, 10_000);

describe('quote', () => {
	it('buys diamonds with points, burning the fee and rounding down', () => {
		const q = quote(pool, rules, 'buy', 10_000);
		expect(q.ok).toBe(true);
		if (!q.ok) return;
		expect(q.fee).toBe(100);
		// 9 900 points into a 1 000 000 / 10 000 pool: 10 000 × 9 900 / 1 009 900 = 98.03…
		expect(q.amountOut).toBe(98);
		expect(q.rateAfter).toBeGreaterThan(100);
		expect(q.pool.points * q.pool.diamonds).toBeGreaterThanOrEqual(pool.points * pool.diamonds);
	});

	it('sells diamonds for points and lowers the rate', () => {
		const q = quote(pool, rules, 'sell', 100);
		expect(q.ok && q.amountOut).toBe(9_802);
		expect(q.ok && q.rateAfter).toBeLessThan(100);
	});

	it('rounds the fee up so a tiny trade cannot escape it', () => {
		const q = quote(pool, rules, 'sell', 1);
		expect(q).toEqual({ ok: false, reason: 'tooSmall' });
	});

	it('refuses an input that is not a whole positive amount', () => {
		for (const amount of [0, -5, 1.5, Number.NaN, 3_000_000_000]) expect(quote(pool, rules, 'buy', amount)).toEqual({ ok: false, reason: 'tooSmall' });
	});

	it('refuses a trade that would take the rate past its limit', () => {
		expect(quote(pool, rules, 'buy', 500_000)).toEqual({ ok: false, reason: 'pastLimit' });
		expect(quote(pool, rules, 'sell', 5_000)).toEqual({ ok: false, reason: 'pastLimit' });
	});

	it('treats an empty pool as closed', () => {
		expect(quote({ points: 0, diamonds: 0 }, rules, 'buy', 100)).toEqual({ ok: false, reason: 'closed' });
	});
});

describe('maxIn', () => {
	it('finds the largest trade inside the limits, on both sides', () => {
		for (const side of ['buy', 'sell'] as const) {
			const most = maxIn(pool, rules, side);
			expect(most).toBeGreaterThan(0);
			expect(quote(pool, rules, side, most).ok).toBe(true);
			expect(quote(pool, rules, side, most + 1)).toEqual({ ok: false, reason: 'pastLimit' });
		}
	});

	it('is 0 when the rate already sits on the limit', () => {
		expect(maxIn(atRate(pool, 200), rules, 'buy')).toBe(0);
		expect(maxIn(atRate(pool, 50), rules, 'sell')).toBe(0);
	});
});

describe('drift', () => {
	it('moves the rate towards the target and keeps the depth', () => {
		const high = atRate(pool, 150);
		const later = drift(high, rules, 86_400_000);
		// 10% of the way per day, on a log scale.
		expect(rateOf(later)).toBeCloseTo(150 * (100 / 150) ** 0.1, 6);
		expect(later.points * later.diamonds).toBeCloseTo(high.points * high.diamonds, 0);
	});

	it('does nothing without time or without drift', () => {
		const high = atRate(pool, 150);
		expect(drift(high, rules, 0)).toBe(high);
		expect(drift(high, { ...rules, driftBps: 0 }, 86_400_000)).toBe(high);
	});
});
