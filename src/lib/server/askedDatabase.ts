import { DummyDriver, Kysely, MysqlAdapter, MysqlIntrospector, MysqlQueryCompiler, type CompiledQuery, type DatabaseConnection } from 'kysely';
import type { Database } from './db/schema';

/** What a query is answered with: its rows, or how many rows it changed. */
export type Answer = Record<string, unknown>[] | number;

/**
 * For tests: a database that keeps every query it is asked and answers it with `answer` (no rows, one changed, when
 * that says nothing).
 */
export const askedDatabase = (answer: (query: CompiledQuery) => Answer | undefined) => {
	const asked: { sql: string; parameters: readonly unknown[] }[] = [];
	const connection = {
		executeQuery: async (query: CompiledQuery) => {
			asked.push({ sql: query.sql, parameters: query.parameters });
			const given = answer(query) ?? [];
			return Array.isArray(given) ? { rows: given, numAffectedRows: 1n } : { rows: [], numAffectedRows: BigInt(given) };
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
	return { database, asked };
};
