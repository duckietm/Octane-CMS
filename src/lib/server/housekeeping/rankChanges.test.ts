import { describe, expect, it } from 'vitest';
import { planRankChange, type TimedRank } from './rankChanges';

const now = new Date('2026-12-15T12:00:00Z');
const days = (n: number) => new Date(now.getTime() + n * 86_400_000);
const active = (rank: number, returnRank: number): TimedRank => ({ id: 9, rank, returnRank, expiresAt: days(3) });

describe('planning a rank change', () => {
	it('gives another rank for good', () => {
		expect(planRankChange(1, null, { rank: 3, days: null }, now)).toEqual({ set: 3, endActive: false, timed: null });
	});

	it('gives another rank for a time, remembering the rank to go back to', () => {
		expect(planRankChange(1, null, { rank: 2, days: 30 }, now)).toEqual({ set: 2, endActive: false, timed: { rank: 2, returnRank: 1, expiresAt: days(30) } });
	});

	it('goes back to the rank from before the first timed rank, not to a timed one', () => {
		expect(planRankChange(2, active(2, 1), { rank: 3, days: 7 }, now)).toEqual({ set: 3, endActive: true, timed: { rank: 3, returnRank: 1, expiresAt: days(7) } });
	});

	it('ends a running timed rank when another rank is given for good', () => {
		expect(planRankChange(2, active(2, 1), { rank: 4, days: null }, now)).toEqual({ set: 4, endActive: true, timed: null });
	});

	it('gives a running timed rank a new end, or makes it permanent', () => {
		expect(planRankChange(2, active(2, 1), { rank: 2, days: 90 }, now)).toEqual({ set: null, endActive: true, timed: { rank: 2, returnRank: 1, expiresAt: days(90) } });
		expect(planRankChange(2, active(2, 1), { rank: 2, days: null }, now)).toEqual({ set: null, endActive: true, timed: null });
	});

	it('refuses the same rank when there is no timed rank', () => {
		expect(planRankChange(2, null, { rank: 2, days: null }, now)).toEqual({ error: 'The player already has this rank.' });
		expect(planRankChange(2, null, { rank: 2, days: 7 }, now)).toEqual({ error: 'Choose another rank to give for a time.' });
	});
});
