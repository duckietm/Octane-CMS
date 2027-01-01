import { visibleBelow } from '#lib/server/housekeeping/addresses.ts';
import { isTopRank, searchUsers } from '#lib/server/housekeeping/users.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url, locals }) => {
	const query = url.searchParams.get('q') ?? '';

	const { id, rank } = locals.user!;

	return { query, users: await searchUsers(query, { id, below: visibleBelow(rank, await isTopRank(rank)) }) };
};
