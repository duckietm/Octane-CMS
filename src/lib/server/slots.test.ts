import { DummyDriver, Kysely, MysqlAdapter, MysqlIntrospector, MysqlQueryCompiler, type CompiledQuery, type DatabaseConnection } from 'kysely';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Database } from './db/schema';
import { createSlots } from './slots';

/** A pool as the real one: ten connections, and who finds none waits. */
const pool = vi.hoisted(() => ({ free: 10, waiting: [] as (() => void)[], answer: (_sql: string): Record<string, unknown>[] => [] }));
const connection = {
	executeQuery: async (query: CompiledQuery) => {
		await new Promise((resolve) => setTimeout(resolve, 1));
		return { rows: query.sql.includes('GET_LOCK') ? [{ locked: 1 }] : pool.answer(query.sql), numAffectedRows: 1n };
	}
} as unknown as DatabaseConnection;
class Driver extends DummyDriver {
	override acquireConnection = async () => {
		if (pool.free > 0) pool.free--;
		else await new Promise<void>((resolve) => pool.waiting.push(resolve));
		return connection;
	};
	override releaseConnection = async () => {
		const next = pool.waiting.shift();
		if (next) next();
		else pool.free++;
	};
}
const database = new Kysely<Database>({
	dialect: { createAdapter: () => new MysqlAdapter(), createDriver: () => new Driver(), createIntrospector: (db) => new MysqlIntrospector(db), createQueryCompiler: () => new MysqlQueryCompiler() }
});
vi.mock('./database', () => ({ db: () => database, now: () => 1000 }));
vi.mock('./settings', () => ({ settings: async () => new Map([['referrals_needed', '1'], ['referral_reward_amount', '5']]), setting: async () => '' }));
vi.mock('./rcon', () => ({
	rconReachable: async () => false,
	adjustCurrencyNow: async () => undefined,
	RconInsufficientFundsError: class extends Error {},
	RconOutcomeUnknownError: class extends Error {}
}));
vi.mock('./client', () => ({ loginUnderway: async () => false }));
vi.mock('./themeSettings', () => ({ themeValues: async () => ({}) }));

const { spendingTransaction, withWallets } = await import('./currency');
const { buyGold } = await import('./battlePass');
const { claimReferralReward } = await import('./me');

const players = Array.from({ length: 30 }, (_, index) => index + 1);
const settled = (work: Promise<unknown>[]) => Promise.race([Promise.all(work).then(() => 'all done'), new Promise((resolve) => setTimeout(() => resolve('stuck'), 3000))]);

describe('a busy moment', () => {
	beforeEach(() => {
		pool.free = 10;
		pool.waiting.length = 0;
		pool.answer = (sql) =>
			sql.includes('octane_cms_bp_seasons')
				? [{ id: 1, name: 'S', starts_at: new Date(0), ends_at: new Date(Date.now() + 1e9), tier_xp: 1, tier_growth: 0, max_tier: 5, gold_price: 5, gold_currency: 'credits', accent: '' }]
				: sql.includes('user_referrals')
					? [{ id: 1, referrals_total: 5 }]
					: sql.includes('`online`')
						? [{ online: '0', credits: 100, auth_ticket: '' }]
						: [];
	});

	it('pays from many wallets at once without waiting for ever for a connection', async () => {
		expect(await settled(players.map((id) => spendingTransaction(id, async () => id)))).toBe('all done');
		expect(pool.free).toBe(10);
	});

	it('sells many Gold passes, hands out many referral rewards and pays from many wallets together', async () => {
		expect(await settled(players.flatMap((id) => [buyGold(id), claimReferralReward(id, '127.0.0.1'), withWallets([id, id + 1], async () => spendFrom(id), () => new Error('busy'))]))).toBe('all done');
		expect(pool.free).toBe(10);
	});
});
const spendFrom = (id: number) => database.selectFrom('users').select('id').where('id', '=', id).execute();

describe('slots', () => {
	it('runs a few at once and one at a time per key, and lets others pass who wait for nobody', async () => {
		const slots = createSlots(2, 1000);
		const order: string[] = [];
		let most = 0;
		let now = 0;
		const work = (name: string, ms: number) => async () => {
			most = Math.max(most, ++now);
			order.push(name);
			await new Promise((resolve) => setTimeout(resolve, ms));
			now--;
		};
		const busy = () => new Error('busy');
		await Promise.all([slots([1], work('a', 20), busy), slots([1, 2], work('b', 1), busy), slots([3], work('c', 1), busy), slots([4], work('d', 1), busy)]);
		expect(most).toBe(2);
		expect(order).toEqual(['a', 'c', 'd', 'b']);
	});

	it('says busy after the wait, and gives the slot back after a failure', async () => {
		const slots = createSlots(1, 10);
		let end = () => {};
		const long = slots([1], () => new Promise<void>((resolve) => (end = resolve)), () => new Error('busy'));
		await expect(slots([2], async () => 1, () => new Error('busy'))).rejects.toThrow('busy');
		end();
		await long;
		await expect(slots([1], () => Promise.reject(new Error('broken')), () => new Error('busy'))).rejects.toThrow('broken');
		expect(await slots([1], async () => 7, () => new Error('busy'))).toBe(7);
	});
});
