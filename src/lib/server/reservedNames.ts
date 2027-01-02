import { sql, type Kysely, type Transaction } from 'kysely';
import { db } from './database';
import type { Database } from './db/schema';

/**
 * Names that players had before and that the hotel keeps for them (users.name_change.reserved_names), so nobody can
 * take the old name of somebody else and pose as them. An emulator that does not have them yet has no table for it.
 */
const withoutTable = async <T>(asked: Promise<T>, without: T): Promise<T> => {
	try {
		return await asked;
	} catch (cause) {
		if ((cause as { code?: string } | null)?.code === 'ER_NO_SUCH_TABLE') return without;
		throw cause;
	}
};

/** Whether a name is kept for another player than this one (0: a new player). */
export const nameReserved = async (name: string, userId = 0, executor: Kysely<Database> = db()): Promise<boolean> => {
	const found = sql<{ id: number }>`SELECT kept.id FROM users_reserved_names kept INNER JOIN users ON users.id = kept.user_id WHERE kept.name = ${name} AND kept.user_id <> ${userId} LIMIT 1`.execute(executor);
	return (await withoutTable(found.then(({ rows }) => rows.length), 0)) > 0;
};

/** Keeps the name a player had for them when the hotel does so, as they take another one. */
export const reserveName = async (trx: Transaction<Database>, userId: number, old: string, name: string): Promise<void> => {
	const kept = await trx.selectFrom('emulator_settings').select('value').where('key', '=', 'users.name_change.reserved_names').executeTakeFirst();

	if (Number(kept?.value) > 0) {
		const keep = sql`INSERT INTO users_reserved_names (user_id, name, reserved_at) VALUES (${userId}, ${old}, ${Math.floor(Date.now() / 1000)}) ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), reserved_at = VALUES(reserved_at)`;
		await withoutTable(keep.execute(trx).then(() => undefined), undefined);
	}
	// What they are called now needs no keeping.
	await withoutTable(sql`DELETE FROM users_reserved_names WHERE user_id = ${userId} AND name = ${name}`.execute(trx).then(() => undefined), undefined);
};
