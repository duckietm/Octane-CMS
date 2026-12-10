import { sql, type RawBuilder } from 'kysely';

/**
 * Leaves staff out of a ranking (the leaderboards): "not one of the staff players". Staff are a handful, so MariaDB
 * reads the ranking along its own index and stops at the last place; a "rank below" test on the joined users made it
 * sort every player in the hotel instead (measured: 0.4 ms against 230 ms with 100,000 players).
 */
export const notStaff = (idColumn: string, minStaff: number): RawBuilder<boolean> =>
	sql<boolean>`${sql.ref(idColumn)} NOT IN (SELECT id FROM users WHERE \`rank\` >= ${minStaff})`;
