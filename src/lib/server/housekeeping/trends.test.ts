import { describe, expect, it } from 'vitest';
import { fill, incomePerDay, lastDays } from './trends';

describe('dashboard trends', () => {
	it('lists UTC days oldest first, today last', () => {
		expect(lastDays(3, new Date('2026-12-08T23:30:00+05:00'))).toEqual(['2026-12-06', '2026-12-07', '2026-12-08']);
		expect(lastDays(2, new Date('2026-03-01T00:10:00Z'))).toEqual(['2026-02-28', '2026-03-01']);
	});

	it('counts a day without data as zero', () => {
		expect(fill(['2026-12-07', '2026-12-08'], new Map([['2026-12-08', 4]]))).toEqual([
			{ at: '2026-12-07T00:00:00Z', value: 0 },
			{ at: '2026-12-08T00:00:00Z', value: 4 }
		]);
	});

	it('adds top-ups up per UTC day in the shop currency, and counts other currencies apart', () => {
		const { income, otherCurrency } = incomePerDay(
			[
				{ amount: 500, currency: 'eur', credited_at: new Date('2026-12-08T10:00:00Z') },
				{ amount: 250, currency: 'EUR', credited_at: new Date('2026-12-08T23:59:00Z') },
				{ amount: 100, currency: 'EUR', credited_at: new Date('2026-12-07T00:01:00Z') },
				{ amount: 999, currency: 'USD', credited_at: new Date('2026-12-08T10:00:00Z') },
				{ amount: 1, currency: 'EUR', credited_at: null }
			],
			'EUR'
		);
		expect([...income]).toEqual([
			['2026-12-08', 750],
			['2026-12-07', 100]
		]);
		expect(otherCurrency).toBe(1);
	});
});
