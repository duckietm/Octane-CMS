import { error } from '@sveltejs/kit';
import { helpArticlesEnabled, helpSearch } from '#lib/server/help/articles.ts';
import type { PageServerLoad } from './$types';

/** Searches the help articles in the visitor's language: ?query=. */
export const load: PageServerLoad = async ({ locals, url }) => {
	if (!(await helpArticlesEnabled())) error(404, 'Not found');

	const query = (url.searchParams.get('query') ?? '').trim().slice(0, 100);
	return { query, results: query ? await helpSearch(query, locals.locale) : [] };
};
