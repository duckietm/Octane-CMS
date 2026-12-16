import { error } from '@sveltejs/kit';
import { groupPage } from '#lib/server/groups.ts';
import type { PageServerLoad } from './$types';

/** One group: owner, room, members and, when this visitor may read it, its forum. */
export const load: PageServerLoad = async ({ params, locals }) => {
	const page = await groupPage(Number(params.id), locals.user?.id ?? null);
	if (!page) error(404, 'Not found');
	return page;
};
