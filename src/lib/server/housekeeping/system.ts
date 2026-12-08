import { sql } from 'kysely';
import { db } from '../database';
import { errorSummary } from '../errorLog';
import { samplerState } from '../onlineHistory';
import { rconEndpoint, rconReachable } from '../rcon';

/**
 * The housekeeping's System → Status: whether each part the website leans on answers, and how it runs. Each check is
 * a promise of its own, started at once and not awaited, so the page shows each card as its answer comes and a slow
 * one (the emulator not answering) holds up nothing. A check never rejects: a failure reads as "not answering".
 */

type Check<T> = { ok: true; value: T } | { ok: false };

const check = async <T>(read: () => Promise<T>): Promise<Check<T>> => {
	try {
		return { ok: true, value: await read() };
	} catch {
		return { ok: false };
	}
};

export const systemStatus = () => {
	const memory = process.memoryUsage();
	return {
		process: {
			node: process.version,
			uptime: Math.round(process.uptime()),
			rss: memory.rss,
			heap: memory.heapUsed
		},
		database: check(async () => {
			const started = performance.now();
			const result = await sql<{ version: string }>`SELECT VERSION() AS version`.execute(db());
			return { version: result.rows[0]?.version ?? '', ms: Math.round(performance.now() - started) };
		}),
		migrations: check(async () => {
			const result = await sql<{ n: number; id: number | null; name: string | null; at: Date | null }>`
				SELECT COUNT(*) AS n, MAX(id) AS id, (SELECT name FROM octane_cms_migrations ORDER BY id DESC LIMIT 1) AS name, MAX(ran_at) AS at
				FROM octane_cms_migrations`.execute(db());
			const row = result.rows[0];
			return { applied: Number(row?.n ?? 0), last: row?.id ? `${row.id} · ${row.name}` : null, at: row?.at ?? null };
		}),
		hotel: check(async () => {
			const [endpoint, reachable, online] = await Promise.all([
				rconEndpoint(),
				rconReachable(),
				db().selectFrom('users').select((eb) => eb.fn.countAll<number>().as('count')).where('online', '=', '1').executeTakeFirst()
			]);
			return { rcon: !endpoint ? ('off' as const) : reachable ? ('up' as const) : ('down' as const), online: Number(online?.count ?? 0) };
		}),
		sampler: check(samplerState),
		errors: check(() => errorSummary())
	};
};
