import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DummyDriver, Kysely, MysqlAdapter, MysqlIntrospector, MysqlQueryCompiler } from 'kysely';

const queued: unknown[][] = [];
const sent: Record<string, unknown>[] = [];
let answer: () => unknown = () => ({ status: 0, message: '' });

/** A database with only the hotel's achievements in it. */
class Driver extends DummyDriver {
	async acquireConnection() {
		return {
			executeQuery: async ({ sql, parameters }: { sql: string; parameters: readonly unknown[] }) => {
				if (sql.includes('users_achievements_queue')) queued.push([...parameters]);
				return { rows: sql.startsWith('select') && parameters[0] !== 'Missing' ? [{ id: parameters[0] === 'BattleBallWinner' ? 1230 : 2800 }] : [] };
			},
			streamQuery: async function* () {}
		} as any;
	}
}
const database = new Kysely<any>({ dialect: { createAdapter: () => new MysqlAdapter(), createDriver: () => new Driver(), createIntrospector: (db) => new MysqlIntrospector(db), createQueryCompiler: () => new MysqlQueryCompiler() } });

vi.mock('../database', () => ({ db: () => database }));
vi.mock('../rcon', () => {
	class RconUnreachableError extends Error {}
	class RconOutcomeUnknownError extends Error {}
	return {
		RconUnreachableError,
		RconOutcomeUnknownError,
		sendCommand: async (command: string, data: Record<string, unknown>) => {
			sent.push({ command, ...data });
			return answer();
		}
	};
});

const { progressAchievements } = await import('./achievements');
const { RconOutcomeUnknownError, RconUnreachableError } = await import('../rcon');

describe('the achievements of the games', () => {
	beforeEach(() => {
		queued.length = sent.length = 0;
		answer = () => ({ status: 0, message: '' });
		vi.spyOn(console, 'warn').mockImplementation(() => undefined);
	});

	it('are counted by the hotel, but for what is nothing, for robots and for ones it does not have', async () => {
		await progressAchievements(5, { BattleBallWinner: 1, BattleBallTilesLocked: 0, Missing: 3, SnowStormKnockout: 4 });
		await progressAchievements(-3, { BattleBallWinner: 1 });
		expect(sent).toEqual([
			{ command: 'progressachievement', user_id: 5, achievement_id: 1230, progress: 1 },
			{ command: 'progressachievement', user_id: 5, achievement_id: 2800, progress: 4 }
		]);
		expect(queued).toEqual([]);
	});

	it('wait for the next login when the hotel is down', async () => {
		answer = () => {
			throw new (RconUnreachableError as any)('down');
		};
		await progressAchievements(5, { SnowStormKnockout: 4 });
		expect(queued).toEqual([[5, 2800, 4, 4]]);
	});

	it('are never counted twice when the answer got lost', async () => {
		answer = () => {
			throw new (RconOutcomeUnknownError as any)('late');
		};
		await progressAchievements(5, { SnowStormKnockout: 4, BattleBallWinner: 1 });
		expect(sent).toHaveLength(2);
		expect(queued).toEqual([]);
	});
});
