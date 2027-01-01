import { beforeEach, describe, expect, it, vi } from 'vitest';
import { askedDatabase, type Answer } from './askedDatabase';
import type * as Rcon from './rcon';

/** When the hotel does not answer, it may still have taken or given the money: nobody is told that it did not. */
const state = vi.hoisted(() => ({ answer: null as Error | null, reachable: true, underway: false, online: '0' }));

const hotel = askedDatabase((query): Answer | undefined => {
	if (query.sql.includes('GET_LOCK')) return [{ locked: 1 }];
	if (query.sql.includes('octane_cms_bp_seasons')) {
		const day = 86_400_000;
		return [{ id: 3, name: 'Winter', starts_at: new Date(Date.now() - day), ends_at: new Date(Date.now() + day), gold_price: 250, gold_currency: 'diamonds', tier_xp: 100, tier_growth: 0, max_tier: 5, enabled: 1 }];
	}
	if (query.sql.includes('permission_ranks')) return [{ id: 2, rank_name: 'VIP' }];
	if (query.sql.includes('for update')) return [{ online: state.online, auth_ticket: '' }];
	if (query.sql.includes('from `users`')) return [{ id: 7, username: 'Player', rank: 1, online: '0' }];
	return [];
});

vi.mock('./database', () => ({ db: () => hotel.database, now: () => 1000 }));
vi.mock('./client', () => ({ loginUnderway: async () => state.underway }));
vi.mock('./rcon', async (original) => ({
	...(await original<typeof Rcon>()),
	rconReachable: async () => state.reachable,
	adjustCurrencyNow: async () => {
		if (state.answer) throw state.answer;
	}
}));

const { RconError, RconOutcomeUnknownError } = await import('./rcon');
const { buyGold } = await import('./battlePass');
const { changeCurrency } = await import('./housekeeping/wallet');
const { setRank } = await import('./housekeeping/rankChanges');

beforeEach(() => {
	hotel.asked.length = 0;
	Object.assign(state, { answer: null, reachable: true, underway: false, online: '0' });
	vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('a payment the hotel does not confirm', () => {
	it('is not called refused when the Gold pass is bought', async () => {
		state.answer = new RconOutcomeUnknownError('timed out');
		await expect(buyGold(7)).rejects.toThrow('did not confirm the payment');
		expect(console.error).toHaveBeenCalledWith(expect.stringContaining('player 7'), 'timed out');
		state.answer = new RconError('economy ledger failed');
		await expect(buyGold(7)).rejects.toThrow('Nothing was changed');
		expect(hotel.asked.some(({ sql }) => sql.includes('INTO octane_cms_bp_players'))).toBe(false);
	});

	it('is not called refused when staff change a balance', async () => {
		state.answer = new RconOutcomeUnknownError('timed out');
		await expect(changeCurrency(7, 5, 10)).rejects.toThrow('before you try again');
		state.answer = new RconError('no');
		await expect(changeCurrency(7, 5, 10)).rejects.toThrow('refused the change');
	});
});

describe('a rank for somebody who is not in the hotel', () => {
	const give = () => setRank({ id: 1, rank: 7 }, 7, { rank: 2, days: null, reason: '' });
	const given = () => hotel.asked.some(({ sql }) => sql.startsWith('update `users` set `rank`'));

	it('is written down', async () => {
		await give();
		expect(given()).toBe(true);
	});

	it('waits while they are on their way in', async () => {
		state.underway = true;
		await expect(give()).rejects.toThrow('entering the hotel');
		state.underway = false;
		state.online = '1';
		await expect(give()).rejects.toThrow('entering the hotel');
		expect(given()).toBe(false);
	});
});
