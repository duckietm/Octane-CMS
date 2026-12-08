import { sql } from 'kysely';
import { db } from '../database';
import { env } from '../env';
import { onlineLastDay, onlinePeaks, type Point } from '../onlineHistory';

/**
 * The housekeeping dashboard's charts: players online over the last day and the busiest moment of each of the last
 * 30 days (everyone in the housekeeping), new players per day (the players section) and PayPal top-ups per day (the
 * shop section). Days are UTC days, so every staff member sees the same ones.
 */

export const DAYS = 30;
const DAY_MS = 86_400_000;

/** The last `days` UTC days, oldest first, as "2026-12-01". */
export const lastDays = (days: number, now = new Date()): string[] => {
	const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
	return Array.from({ length: days }, (_, i) => new Date(today - (days - 1 - i) * DAY_MS).toISOString().slice(0, 10));
};

/** Every day of the window, a day without data counting as zero. */
export const fill = (days: string[], values: Map<string, number>): Point[] =>
	days.map((day) => ({ at: `${day}T00:00:00Z`, value: values.get(day) ?? 0 }));

/** Accounts created on each of the last `days` UTC days (account_created holds seconds). */
const signupsPerDay = async (days: number): Promise<Map<string, number>> => {
	const since = Math.floor(Date.parse(`${lastDays(days)[0]}T00:00:00Z`) / 1000);
	const result = await sql<{ day: string; n: number }>`
		SELECT DATE_FORMAT(DATE_ADD('1970-01-01', INTERVAL FLOOR(account_created / 86400) DAY), '%Y-%m-%d') AS day, COUNT(*) AS n
		FROM users WHERE account_created >= ${since} GROUP BY day`.execute(db());
	return new Map(result.rows.map((row) => [row.day, Number(row.n)]));
};

/**
 * PayPal top-ups credited on each day, in cents of the shop's currency; a top-up in another currency (from before the
 * currency was changed) is counted apart, not mixed in. Grouped here: the driver reads DATETIME as local time, and the
 * Date it gives is the right instant whatever the server's zone.
 */
export const incomePerDay = (rows: { amount: number; currency: string; credited_at: Date | null }[], currency: string) => {
	const income = new Map<string, number>();
	let otherCurrency = 0;
	for (const row of rows) {
		if (!row.credited_at) continue;
		if (row.currency.toUpperCase() !== currency) {
			otherCurrency += 1;
			continue;
		}
		const day = row.credited_at.toISOString().slice(0, 10);
		income.set(day, (income.get(day) ?? 0) + Number(row.amount));
	}
	return { income, otherCurrency };
};

export const dashboardTrends = async (may: { users: boolean; shop: boolean }) => {
	const days = lastDays(DAYS);
	const [lastDay, peaks, signups, topups] = await Promise.all([
		onlineLastDay(),
		onlinePeaks(DAYS),
		may.users ? signupsPerDay(DAYS) : null,
		may.shop
			? db()
					.selectFrom('website_paypal_transactions')
					.select(['amount', 'currency', 'credited_at'])
					.where('status', '=', 'COMPLETED')
					.where('credited_at', '>=', new Date(Date.parse(`${days[0]}T00:00:00Z`) - DAY_MS))
					.execute()
			: null
	]);
	const currency = env.shopCurrency;
	const shop = topups ? incomePerDay(topups, currency) : null;
	return {
		online: { lastDay, peaks },
		signups: signups ? fill(days, signups) : null,
		shop: shop && { currency, income: fill(days, shop.income), otherCurrency: shop.otherCurrency }
	};
};
