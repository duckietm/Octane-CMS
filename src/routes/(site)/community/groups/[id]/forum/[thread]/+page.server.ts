import { error } from '@sveltejs/kit';
import { threadPage } from '#lib/server/groups.ts';
import type { PageServerLoad } from './$types';

/** One thread of a group's forum, as the game shows it to this visitor. */
export const load: PageServerLoad = async ({ params, locals }) => {
	const page = await threadPage(Number(params.id), Number(params.thread), locals.user?.id ?? null);
	if (!page) error(404, 'Not found');
	return page;
};
