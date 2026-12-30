import { DummyDriver, Kysely, MysqlAdapter, MysqlIntrospector, MysqlQueryCompiler, type CompiledQuery, type DatabaseConnection } from 'kysely';
import { describe, expect, it } from 'vitest';
import type { Database } from './db/schema';
import { checkTypeValue, reportBoughtCredits } from './shop';

describe('shop item values', () => {
	it('accepts what fulfilment understands', () => {
		expect(checkTypeValue('currency', 'credits:100')).toBeNull();
		expect(checkTypeValue('currency', 'diamonds:25')).toBeNull();
		expect(checkTypeValue('furniture', '202')).toBeNull();
		expect(checkTypeValue('badge', 'ADM; VIP1')).toBeNull();
		expect(checkTypeValue('rank', '2')).toBeNull();
	});

	it('refuses anything else', () => {
		expect(checkTypeValue('currency', 'gold:5')).not.toBeNull();
		expect(checkTypeValue('currency', 'credits:-5')).not.toBeNull();
		expect(checkTypeValue('furniture', '1;DROP')).not.toBeNull();
		expect(checkTypeValue('badge', '')).not.toBeNull();
		expect(checkTypeValue('badge', '<b>')).not.toBeNull();
		expect(checkTypeValue('rank', '0')).not.toBeNull();
		expect(checkTypeValue('wish', '1')).not.toBeNull();
	});
});

/** A database that answers the switch with `setting` (null = no such table) and keeps what was inserted. */
const hotel = (setting: string | null | undefined) => {
	const inserted: (readonly unknown[])[] = [];
	const connection = {
		executeQuery: async (query: CompiledQuery) => {
			if (query.sql.startsWith('SELECT')) {
				if (setting === null) throw new Error('no such table');
				return { rows: setting === undefined ? [] : [{ value: setting }] };
			}
			inserted.push(query.parameters);
			return { rows: [] };
		}
	} as unknown as DatabaseConnection;
	class Driver extends DummyDriver {
		override acquireConnection = async () => connection;
	}
	const database = new Kysely<Database>({
		dialect: {
			createAdapter: () => new MysqlAdapter(),
			createDriver: () => new Driver(),
			createIntrospector: (instance) => new MysqlIntrospector(instance),
			createQueryCompiler: () => new MysqlQueryCompiler()
		}
	});
	return { database, inserted };
};

describe('bought credits for the bonus rare', () => {
	it('are reported while the hotel counts them', async () => {
		const { database, inserted } = hotel('1');
		await reportBoughtCredits(database, 7, 250);
		await reportBoughtCredits(database, 7, 0);
		expect(inserted).toEqual([[7, 250]]);
	});

	it('are not reported when the switch is off or the hotel has none', async () => {
		for (const setting of ['0', '', undefined, null]) {
			const { database, inserted } = hotel(setting);
			await reportBoughtCredits(database, 7, 250);
			expect(inserted).toEqual([]);
		}
	});
});
