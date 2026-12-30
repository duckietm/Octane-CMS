import { DummyDriver, Kysely, MysqlAdapter, MysqlIntrospector, MysqlQueryCompiler, type CompiledQuery } from 'kysely';
import { describe, expect, it, vi } from 'vitest';

/** The table of the games a day, as the three statements of countsToday use it. */
const rows = new Map<string, number>();
const run = ({ sql, parameters }: CompiledQuery) => {
	if (sql.startsWith('DELETE')) for (const key of rows.keys()) if (Number(key.split(':')[2]) < Number(parameters[0])) rows.delete(key);
	const key = parameters.slice(0, 3).join(':');
	if (sql.startsWith('INSERT IGNORE')) rows.set(key, rows.get(key) ?? 0);
	if (!sql.startsWith('UPDATE')) return { rows: [] };
	const free = rows.get(key)! < Number(parameters[3]);
	if (free) rows.set(key, rows.get(key)! + 1);
	return { rows: [], numAffectedRows: free ? 1n : 0n };
};
class Driver extends DummyDriver {
	override async acquireConnection() {
		return { executeQuery: async (query: CompiledQuery) => run(query), streamQuery: async function* () {} } as any;
	}
}
const fake = new Kysely<any>({ dialect: { createAdapter: () => new MysqlAdapter(), createDriver: () => new Driver(), createIntrospector: (db) => new MysqlIntrospector(db), createQueryCompiler: () => new MysqlQueryCompiler() } });
vi.mock('#lib/server/database.ts', () => ({ db: () => fake }));

import { countsToday, DAILY_SCORED, lostMonkeyPetName } from './index';

describe('the games scores', () => {
	it('count a player\'s first games of the day, per game, and again the next day', async () => {
		const day = 20_000 * 86_400_000;
		for (let n = 0; n < DAILY_SCORED; n++) expect(await countsToday('lostmonkey', 1, day + n)).toBe(true);
		expect(await countsToday('lostmonkey', 1, day + 1000)).toBe(false);
		// Another player, another game: their own count.
		expect(await countsToday('lostmonkey', 2, day + 1000)).toBe(true);
		expect(await countsToday('fastfood', 1, day + 1000)).toBe(true);
		// The next day it starts again.
		expect(await countsToday('lostmonkey', 1, day + 86_400_000)).toBe(true);
		// Days long gone are not kept.
		expect([...rows.keys()].every((key) => Number(key.split(':')[2]) >= 20_000)).toBe(true);
	});

	it('do not both take the last place when they end at the same moment', async () => {
		const day = 20_010 * 86_400_000;
		const counted = await Promise.all(Array.from({ length: DAILY_SCORED + 5 }, () => countsToday('snowstorm', 7, day)));
		expect(counted.filter(Boolean)).toHaveLength(DAILY_SCORED);
	});
});

describe('Lost Monkey pet name', () => {
	it('keeps letters and digits only, as the hotel takes them', () => {
		expect(lostMonkeyPetName('Coco')).toBe('Coco');
		expect(lostMonkeyPetName('Mr. Coco 2')).toBe('MrCoco2');
		expect(lostMonkeyPetName('Señor Bánana')).toBe('SeñorBánana');
		expect(lostMonkeyPetName('A very long monkey name')).toBe('Averylongmonkey');
	});

	it('falls back to Monkey when too little is left', () => {
		expect(lostMonkeyPetName('!!')).toBe('Monkey');
		expect(lostMonkeyPetName('Al')).toBe('Monkey');
	});
});
