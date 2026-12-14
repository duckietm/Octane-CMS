import { describe, expect, it, vi } from 'vitest';

/** Prizes are read from the form strictly, and a part the emulator refuses is kept to hand over again. */
const state = vi.hoisted(() => ({ refuse: new Set<string>(), given: [] as string[] }));

vi.mock('../database', () => ({ db: () => ({}) }));
vi.mock('./hotelBadges', () => ({
	BADGE_CODE: /^[A-Za-z0-9_-]{1,32}$/,
	giveBadge: async (_user: number, code: string) => {
		if (state.refuse.has(`badge:${code}`)) throw new Error('refused');
		state.given.push(`badge:${code}`);
		return 'given';
	}
}));
vi.mock('./wallet', () => {
	class WalletError extends Error {}
	return {
		MAX_CHANGE: 1_000_000,
		WalletError,
		hotelCurrencies: async () => [],
		changeCurrency: async (_user: number, type: number, amount: number) => {
			if (state.refuse.has(`currency:${type}`)) throw new WalletError('The player is in the hotel and the emulator cannot be reached; try again when they are offline.');
			state.given.push(`currency:${type}:${amount}`);
			return 'live';
		}
	};
});

const { deliver, readPrizes } = await import('./eventPrizes');

const form = (fields: Record<string, string>) => {
	const data = new FormData();
	for (const [key, value] of Object.entries(fields)) data.set(key, value);
	return data;
};
const TYPES = [-1, 0, 5];

describe('event prize form', () => {
	it('reads parts per position and skips the empty ones', () => {
		const prizes = readPrizes(form({ p1_1_kind: '-1', p1_1_value: '500', p1_2_kind: 'badge', p1_2_value: 'WIN1', p1_3_kind: '5', p1_3_value: '', p3_1_kind: '0', p3_1_value: '50' }), TYPES);
		expect(prizes).toEqual(
			new Map([
				[1, [{ kind: 'currency', type: -1, amount: 500 }, { kind: 'badge', code: 'WIN1' }]],
				[3, [{ kind: 'currency', type: 0, amount: 50 }]]
			])
		);
	});

	it('refuses an unknown currency, a bad amount or badge, and the same part twice', () => {
		expect(readPrizes(form({ p2_1_kind: '77', p2_1_value: '5' }), TYPES)).toEqual({ error: expect.stringMatching(/currency/), position: 2 });
		expect(readPrizes(form({ p1_1_kind: '-1', p1_1_value: '1.5' }), TYPES)).toMatchObject({ position: 1 });
		expect(readPrizes(form({ p1_1_kind: '-1', p1_1_value: '0' }), TYPES)).toMatchObject({ position: 1 });
		expect(readPrizes(form({ p1_1_kind: 'badge', p1_1_value: 'no spaces' }), TYPES)).toMatchObject({ position: 1 });
		expect(readPrizes(form({ p1_1_kind: '5', p1_1_value: '1', p1_2_kind: '5', p1_2_value: '2' }), TYPES)).toEqual({ error: expect.stringMatching(/once/), position: 1 });
	});
});

describe('handing a prize over', () => {
	it('gives every part it can and keeps the others, with why', async () => {
		state.refuse = new Set(['currency:5']);
		state.given = [];
		const outcome = await deliver(9, [
			{ kind: 'currency', type: -1, amount: 100 },
			{ kind: 'currency', type: 5, amount: 3 },
			{ kind: 'badge', code: 'WIN1' }
		]);
		expect(state.given).toEqual(['currency:-1:100', 'badge:WIN1']);
		expect(outcome.missed).toEqual([{ kind: 'currency', type: 5, amount: 3 }]);
		expect(outcome.reasons[0]).toMatch(/offline/);
	});
});
