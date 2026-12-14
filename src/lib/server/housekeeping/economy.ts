import { sql } from 'kysely';
import { CURRENCY_TYPE } from '../currency';
import { db } from '../database';
import type { Point } from '../onlineHistory';
import { notStaff } from '../rankings';
import { settings } from '../settings';

/**
 * Housekeeping → Economy: how much of each currency exists, who holds it and how that changes.
 *
 * - Supply: credits (on users), every users_currency type and the website balance, with the number of holders, what
 *   staff hold (staff balances are often huge and say nothing about players) and the share the ten richest players hold.
 * - The richest players of a currency, staff left out.
 * - A snapshot of each currency at the start of every UTC day (octane_cms_economy_days, migration 61), taken by the
 *   online sampler: the emulator keeps no history, so the website writes one. Kept 400 days.
 *
 * Read-only: balances are changed on a player's page.
 */

/** Credits live on users, not in users_currency: they get type -1 here, as giveCurrency does. */
export const CREDITS = -1;
const KEEP_DAYS = 400;

export interface Supply {
	type: number;
	/** credits, duckets, diamonds, points, or null for another type. */
	name: 'credits' | 'duckets' | 'diamonds' | 'points' | null;
	/** Players (not staff) holding some. */
	holders: number;
	total: number;
	/** Held by staff (min_staff_rank and up). */
	staff: number;
	/** Held by the ten richest players who are not staff. */
	topTen: number;
}

const NAMES: Record<number, Supply['name']> = { [CREDITS]: 'credits', [CURRENCY_TYPE.duckets]: 'duckets', [CURRENCY_TYPE.diamonds]: 'diamonds', [CURRENCY_TYPE.points]: 'points' };

const minStaffRank = async () => Number((await settings()).get('min_staff_rank')) || 4;

/** Share of `part` in `whole`, 0 when there is nothing. */
export const share = (part: number, whole: number): number => (whole > 0 ? part / whole : 0);

/** The four currencies every hotel has first, then the other types by number. */
export const bySupplyOrder = (a: Supply, b: Supply): number => {
	const order = [CREDITS, CURRENCY_TYPE.duckets, CURRENCY_TYPE.diamonds, CURRENCY_TYPE.points];
	const rank = (s: Supply) => (order.includes(s.type) ? order.indexOf(s.type) : order.length);
	return rank(a) - rank(b) || a.type - b.type;
};

export const supply = async (): Promise<{ currencies: Supply[]; balance: { holders: number; total: number }; minStaff: number }> => {
	const minStaff = await minStaffRank();
	const [credits, types, balance] = await Promise.all([
		sql<{ holders: number; total: string | number | null; staff: string | number | null }>`
			SELECT SUM(credits > 0 AND \`rank\` < ${minStaff}) AS holders, SUM(credits) AS total, SUM(IF(\`rank\` >= ${minStaff}, credits, 0)) AS staff FROM users`.execute(db()),
		sql<{ type: number; holders: number; total: string | number | null; staff: string | number | null }>`
			SELECT c.type, SUM(c.amount > 0 AND COALESCE(u.\`rank\`, 0) < ${minStaff}) AS holders, SUM(c.amount) AS total, SUM(IF(u.\`rank\` >= ${minStaff}, c.amount, 0)) AS staff
			FROM users_currency c LEFT JOIN users u ON u.id = c.user_id GROUP BY c.type ORDER BY c.type`.execute(db()),
		sql<{ holders: number; total: string | number | null }>`SELECT SUM(website_balance > 0) AS holders, SUM(website_balance) AS total FROM users`.execute(db())
	]);

	const topTen = async (type: number): Promise<number> => {
		const rows =
			type === CREDITS
				? await db().selectFrom('users').select('credits as amount').where(notStaff('id', minStaff)).orderBy('credits', 'desc').limit(10).execute()
				: await db().selectFrom('users_currency').select('amount').where('type', '=', type).where(notStaff('user_id', minStaff)).orderBy('amount', 'desc').limit(10).execute();
		return rows.reduce((sum, row) => sum + Math.max(0, Number(row.amount)), 0);
	};

	const rows = [{ type: CREDITS, ...credits.rows[0] }, ...types.rows];
	const currencies = await Promise.all(
		rows.map(async (row) => ({
			type: Number(row.type),
			name: NAMES[Number(row.type)] ?? null,
			holders: Number(row.holders ?? 0),
			total: Number(row.total ?? 0),
			staff: Number(row.staff ?? 0),
			topTen: await topTen(Number(row.type))
		}))
	);
	// A hotel where nobody holds duckets, diamonds or points yet still lists them.
	for (const type of Object.values(CURRENCY_TYPE)) {
		if (!currencies.some((c) => c.type === type)) currencies.push({ type, name: NAMES[type] ?? null, holders: 0, total: 0, staff: 0, topTen: 0 });
	}

	return {
		currencies: currencies.sort(bySupplyOrder),
		balance: { holders: Number(balance.rows[0]?.holders ?? 0), total: Number(balance.rows[0]?.total ?? 0) },
		minStaff
	};
};

/** Reads ?type= : a currency type the page lists, or credits. */
export const readType = (value: string | null, known: number[]): number => {
	const type = Number(value);
	return value !== null && value.trim() !== '' && Number.isInteger(type) && known.includes(type) ? type : CREDITS;
};

/** The richest players of one currency, staff left out. */
export const richest = async (type: number, minStaff: number, limit = 10) => {
	const rows =
		type === CREDITS
			? await db().selectFrom('users').select(['id', 'username', 'online', 'credits as amount']).where(notStaff('id', minStaff)).where('credits', '>', 0).orderBy('credits', 'desc').limit(limit).execute()
			: await db()
					.selectFrom('users_currency as c')
					.innerJoin('users as u', 'u.id', 'c.user_id')
					.select(['u.id', 'u.username', 'u.online', 'c.amount'])
					.where('c.type', '=', type)
					.where('c.amount', '>', 0)
					.where(notStaff('c.user_id', minStaff))
					.orderBy('c.amount', 'desc')
					.limit(limit)
					.execute();
	return rows.map((row) => ({ id: row.id, username: row.username, online: row.online !== '0', amount: Number(row.amount) }));
};

/**
 * Today's snapshot (UTC), once: the first sample of a day writes it and later ones find it there. Two processes
 * racing write the same figures, so the second is ignored.
 */
export const recordEconomyDay = async (): Promise<boolean> => {
	const today = await sql<{ n: number }>`SELECT COUNT(*) AS n FROM octane_cms_economy_days WHERE day = UTC_DATE()`.execute(db());
	if (Number(today.rows[0]?.n) > 0) return false;
	const minStaff = await minStaffRank();
	await sql`INSERT IGNORE INTO octane_cms_economy_days (day, type, holders, total, staff)
		SELECT UTC_DATE(), ${CREDITS}, COALESCE(SUM(credits > 0 AND \`rank\` < ${minStaff}), 0), COALESCE(SUM(credits), 0), COALESCE(SUM(IF(\`rank\` >= ${minStaff}, credits, 0)), 0) FROM users`.execute(db());
	await sql`INSERT IGNORE INTO octane_cms_economy_days (day, type, holders, total, staff)
		SELECT UTC_DATE(), c.type, SUM(c.amount > 0 AND COALESCE(u.\`rank\`, 0) < ${minStaff}), SUM(c.amount), SUM(IF(u.\`rank\` >= ${minStaff}, c.amount, 0))
		FROM users_currency c LEFT JOIN users u ON u.id = c.user_id GROUP BY c.type`.execute(db());
	await sql`DELETE FROM octane_cms_economy_days WHERE day < UTC_DATE() - INTERVAL ${KEEP_DAYS} DAY`.execute(db());
	return true;
};

/** One currency's total at the start of each day, players only (staff taken out), over the last `days` days. */
export const supplyHistory = async (type: number, days: number): Promise<Point[]> => {
	const result = await sql<{ at: string; value: string | number }>`
		SELECT DATE_FORMAT(day, '%Y-%m-%dT00:00:00Z') AS at, total - staff AS value FROM octane_cms_economy_days
		WHERE type = ${type} AND day >= UTC_DATE() - INTERVAL ${days - 1} DAY ORDER BY day`.execute(db());
	return result.rows.map((row) => ({ at: row.at, value: Number(row.value) }));
};

/** How the players' total moved between the first and the last snapshot, and over how many days; null with fewer than two. */
export const change = (points: Point[]): { from: number; to: number; ratio: number | null; days: number } | null => {
	if (points.length < 2) return null;
	const first = points[0]!;
	const last = points[points.length - 1]!;
	const days = Math.round((Date.parse(last.at) - Date.parse(first.at)) / 86_400_000);
	return { from: first.value, to: last.value, ratio: first.value > 0 ? (last.value - first.value) / first.value : null, days };
};
