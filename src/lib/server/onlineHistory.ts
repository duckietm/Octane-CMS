import { sql } from 'kysely';
import { db } from './database';
import { recordEconomyDay } from './housekeeping/economy';

/**
 * How many players were in the hotel, every five minutes (octane_cms_online_samples): the emulator keeps no history,
 * so the website writes one while it runs. Times are worked out in SQL, in UTC; the row for a five minutes is shared,
 * so two processes (or a restart) never count one twice, and the higher count of the two stays. Rows older than 90
 * days are deleted with each sample.
 */

const EVERY_MS = 5 * 60_000;
const KEEP_DAYS = 90;

/** One point of a chart: an instant (ISO, UTC) and its value. */
export interface Point {
	at: string;
	value: number;
}

export const sampleOnline = async (): Promise<void> => {
	const row = await db().selectFrom('users').select((eb) => eb.fn.countAll<number>().as('count')).where('online', '=', '1').executeTakeFirst();
	const online = Number(row?.count ?? 0);

	await sql`INSERT INTO octane_cms_online_samples (sampled_at, online)
		VALUES (UTC_TIMESTAMP() - INTERVAL MOD(UNIX_TIMESTAMP(), 300) SECOND, ${online})
		ON DUPLICATE KEY UPDATE online = GREATEST(online, VALUES(online))`.execute(db());
	await sql`DELETE FROM octane_cms_online_samples WHERE sampled_at < UTC_TIMESTAMP() - INTERVAL ${KEEP_DAYS} DAY`.execute(db());
};

let timer: ReturnType<typeof setInterval> | null = null;

/** Samples now and every five minutes (and, once a day, the economy); a sample that fails (database down) waits for the next. */
export const startOnlineSampler = (): void => {
	if (timer) return;
	const run = () => {
		void sampleOnline().catch((error) => console.error('[octane-cms] online sample failed:', (error as Error).message));
		void recordEconomyDay().catch((error) => console.error('[octane-cms] economy snapshot failed:', (error as Error).message));
	};
	run();
	timer = setInterval(run, EVERY_MS);
	timer.unref?.();
};

/** The last 24 hours, a point per five minutes that has a sample. */
export const onlineLastDay = async (): Promise<Point[]> => {
	const result = await sql<{ at: string; online: number }>`
		SELECT DATE_FORMAT(sampled_at, '%Y-%m-%dT%H:%i:00Z') AS at, online FROM octane_cms_online_samples
		WHERE sampled_at >= UTC_TIMESTAMP() - INTERVAL 1 DAY ORDER BY sampled_at`.execute(db());
	return result.rows.map((row) => ({ at: row.at, value: Number(row.online) }));
};

/** The busiest moment of each of the last `days` UTC days that have samples. */
export const onlinePeaks = async (days: number): Promise<Point[]> => {
	const result = await sql<{ day: string; peak: number }>`
		SELECT DATE_FORMAT(DATE(sampled_at), '%Y-%m-%dT00:00:00Z') AS day, MAX(online) AS peak FROM octane_cms_online_samples
		WHERE sampled_at >= UTC_DATE() - INTERVAL ${days - 1} DAY GROUP BY DATE(sampled_at) ORDER BY DATE(sampled_at)`.execute(db());
	return result.rows.map((row) => ({ at: row.day, value: Number(row.peak) }));
};

/** When the last sample was taken (ISO, UTC) and how many are kept, for the status page. */
export const samplerState = async (): Promise<{ last: string | null; samples: number }> => {
	const result = await sql<{ at: string | null; n: number }>`
		SELECT DATE_FORMAT(MAX(sampled_at), '%Y-%m-%dT%H:%i:00Z') AS at, COUNT(*) AS n FROM octane_cms_online_samples`.execute(db());
	return { last: result.rows[0]?.at ?? null, samples: Number(result.rows[0]?.n ?? 0) };
};
