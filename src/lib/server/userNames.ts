import { sql, type Expression, type ExpressionBuilder, type Kysely, type SqlBool } from 'kysely';
import { db } from './database';
import type { Database } from './db/schema';

/**
 * Player names typed in any case. Most hotels compare users.username without case (a _ci collation), but some have a
 * binary one (_bin), and the emulator's utf8mb4 migration keeps it that way: there "duckietm" found only a player
 * named exactly that, so DuckieTM could not log in with it, and a new player could register "duckietm" next to
 * "DuckieTM". The emulator logs in the same way since its database update (SessionEndpoints.loginName).
 */

/**
 * The name as it is stored for a name typed in any case: an exact match as it is, else the one player whose name
 * matches without case. Two names that differ only in case are left to the exact match, so neither account can be
 * reached through the other's spelling. An unknown name comes back as typed.
 */
export const storedUserName = async (typed: string, executor: Kysely<Database> = db()): Promise<string> => {
	if (await executor.selectFrom('users').select('id').where('username', '=', typed).executeTakeFirst()) return typed;
	const rows = await executor
		.selectFrom('users')
		.select('username')
		.where(sql`LOWER(username)`, '=', sql`LOWER(${typed})`)
		.limit(2)
		.execute();
	return rows.length === 1 ? rows[0].username : typed;
};

/** A where condition for "a player has this name", in any case: for checks that a name is still free. */
export const nameTaken =
	(name: string) =>
	(eb: ExpressionBuilder<Database, 'users'>): Expression<SqlBool> =>
		eb.or([eb('username', '=', name), eb(sql`LOWER(username)`, '=', sql`LOWER(${name})`)]);
