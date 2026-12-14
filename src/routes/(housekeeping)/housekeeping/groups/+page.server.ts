import { pageNumber } from '#lib/server/community.ts';
import { groupList } from '#lib/server/groups.ts';
import type { PageServerLoad } from './$types';

/** Every group: ?q= a name or an owner's exact name, &page=N. */
export const load: PageServerLoad = async ({ url }) => {
	const list = await groupList(url.searchParams.get('q'), pageNumber(url.searchParams.get('page')), true);
	return { ...list, more: list.page < list.pages };
};
