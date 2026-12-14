import { accountsAt, readAddressView, sharedAddresses, visibleBelow } from '#lib/server/housekeeping/addresses.ts';
import { isTopRank } from '#lib/server/housekeeping/users.ts';
import type { PageServerLoad } from './$types';

/** Players → Multi-accounts: shared addresses across the hotel and, for one of them (?at=), its accounts. */
export const load: PageServerLoad = async ({ url, locals }) => {
	const view = readAddressView(url.searchParams);
	const rank = locals.user!.rank;
	const below = visibleBelow(rank, await isTopRank(rank));
	const [list, accounts] = await Promise.all([sharedAddresses(view, below), view.at ? accountsAt(view.kind, view.at, below) : Promise.resolve(null)]);
	return { view, ...list, accounts };
};
