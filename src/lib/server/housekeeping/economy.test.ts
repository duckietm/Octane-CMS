import { describe, expect, it } from 'vitest';
import { bySupplyOrder, change, CREDITS, readType, share, type Supply } from './economy';

const supplyOf = (type: number): Supply => ({ type, name: null, holders: 0, total: 0, staff: 0, topTen: 0 });

describe('economy overview', () => {
	it('lists credits, duckets, diamonds and points first, then other types by number', () => {
		const sorted = [102, 101, 5, 3, 0, CREDITS].map(supplyOf).sort(bySupplyOrder).map((s) => s.type);
		expect(sorted).toEqual([CREDITS, 0, 5, 101, 3, 102]);
	});

	it('reads only a type the page lists, else credits', () => {
		expect(readType('5', [CREDITS, 0, 5])).toBe(5);
		expect(readType('-1', [CREDITS, 0, 5])).toBe(CREDITS);
		expect(readType('7', [CREDITS, 0, 5])).toBe(CREDITS);
		expect(readType('', [CREDITS, 0, 5])).toBe(CREDITS);
		expect(readType(null, [CREDITS, 0, 5])).toBe(CREDITS);
		expect(readType('5abc', [CREDITS, 0, 5])).toBe(CREDITS);
	});

	it('works out a share and a change without dividing by zero', () => {
		expect(share(25, 100)).toBe(0.25);
		expect(share(5, 0)).toBe(0);
		expect(change([])).toBeNull();
		expect(change([{ at: 'a', value: 100 }])).toBeNull();
		expect(change([{ at: '2026-12-01T00:00:00Z', value: 100 }, { at: '2026-12-11T00:00:00Z', value: 150 }])).toEqual({ from: 100, to: 150, ratio: 0.5, days: 10 });
		expect(change([{ at: '2026-12-01T00:00:00Z', value: 0 }, { at: '2026-12-21T00:00:00Z', value: 10 }])).toEqual({ from: 0, to: 10, ratio: null, days: 20 });
	});
});
