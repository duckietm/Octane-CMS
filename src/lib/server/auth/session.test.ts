import { DummyDriver, Kysely, MysqlAdapter, MysqlIntrospector, MysqlQueryCompiler, type CompiledQuery } from 'kysely';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const time = () => Math.floor(Date.now() / 1000);
/** The sessions table: ids that are still signed in. */
const rows = new Set<string>();
let reads = 0;
/** Held back until called, to end a session while it is being read. */
let hold: Promise<void> | null = null;

const run = async ({ sql, parameters }: CompiledQuery) => {
	if (sql.startsWith('select')) {
		reads++;
		const id = String(parameters[0]);
		const found = rows.has(id) ? [{ id, last_activity: time(), expires_at: time() + 1000, two_factor_passed: 1, user_id: 7, username: 'Ann', look: '', motto: '', rank: 1, credits: 5, pixels: 0, points: 0, online: '0', two_factor_confirmed_at: null }] : [];
		if (hold) await hold;
		return { rows: found };
	}
	if (sql.startsWith('delete') && sql.includes('`id` = ?')) rows.delete(String(parameters[0]));
	else if (sql.startsWith('delete')) rows.clear();
	return { rows: [] };
};
class Driver extends DummyDriver {
	override async acquireConnection() {
		return { executeQuery: run, streamQuery: async function* () {} } as any;
	}
}
const fake = new Kysely<any>({ dialect: { createAdapter: () => new MysqlAdapter(), createDriver: () => new Driver(), createIntrospector: (db) => new MysqlIntrospector(db), createQueryCompiler: () => new MysqlQueryCompiler() } });
vi.mock('../database', () => ({ db: () => fake, ensureSchema: async () => undefined, now: time }));

const { endOtherSessions, endSession, hashToken, resolveGameSession, resolveSession } = await import('./session');

describe('the session of a player in a game', () => {
	const id = hashToken('token');
	beforeEach(async () => {
		await endSession(id);
		rows.add(id);
		reads = 0;
		hold = null;
	});

	it('is read once in five seconds, a page reads it every time', async () => {
		for (let at = 0; at < 5000; at += 125) expect((await resolveGameSession('token', at))?.user.id).toBe(7);
		expect(reads).toBe(1);
		await resolveGameSession('token', 5000);
		expect(reads).toBe(2);
		await resolveSession('token');
		await resolveSession('token');
		expect(reads).toBe(4);
	});

	it('is over at once after a logout, or when all sessions are ended', async () => {
		await resolveGameSession('token', 0);
		await endSession(id);
		expect(await resolveGameSession('token', 1)).toBeNull();
		rows.add(id);
		expect(await resolveGameSession('token', 2)).not.toBeNull();
		await endOtherSessions(7);
		expect(await resolveGameSession('token', 3)).toBeNull();
	});

	it('is not kept when it ended while it was being read', async () => {
		let release = () => {};
		hold = new Promise((resolve) => (release = resolve));
		const asked = resolveGameSession('token', 0);
		await vi.waitFor(() => expect(reads).toBe(1));
		await endSession(id);
		release();
		await asked;
		hold = null;
		expect(await resolveGameSession('token', 1)).toBeNull();
	});

	it('never lets one token in on another, and keeps no unknown one', async () => {
		await resolveGameSession('token', 0);
		expect(await resolveGameSession('other', 1)).toBeNull();
		expect(await resolveGameSession('other', 2)).toBeNull();
		expect(reads).toBe(3);
	});
});
