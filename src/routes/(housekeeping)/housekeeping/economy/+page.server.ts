import { change, readType, richest, supply, supplyHistory } from '#lib/server/housekeeping/economy.ts';
import { money } from '#lib/server/shop.ts';
import type { PageServerLoad } from './$types';

const DAYS = 90;

/** Economy → Overview: every currency's supply, and for one of them (?type=) its trend and its richest players. */
export const load: PageServerLoad = async ({ url, locals }) => {
	const overview = await supply();
	const type = readType(url.searchParams.get('type'), overview.currencies.map((c) => c.type));
	const [history, top] = await Promise.all([supplyHistory(type, DAYS).catch(() => []), richest(type, overview.minStaff)]);
	return {
		currencies: overview.currencies,
		balance: { holders: overview.balance.holders, total: money(overview.balance.total, locals.locale) },
		type,
		days: DAYS,
		history,
		change: change(history),
		richest: top
	};
};
