import { error, redirect } from '@sveltejs/kit';
import { helpArticle, helpArticlesEnabled, helpSlugId } from '#lib/server/help/articles.ts';
import type { PageServerLoad } from './$types';

/** One help article, with its section and the other articles in it. */
export const load: PageServerLoad = async ({ locals, params, url }) => {
	if (!(await helpArticlesEnabled())) error(404, 'Not found');

	const found = await helpArticle(helpSlugId(params.slug) ?? 0, locals.locale);
	if (!found) error(404, 'Not found');
	if (params.slug !== found.article.slug) redirect(301, `/help-center/articles/${found.article.slug}${url.search}`);

	return found;
};
