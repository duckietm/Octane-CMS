import { error, redirect } from '@sveltejs/kit';
import { helpArticlesEnabled, helpSection, helpSlugId } from '#lib/server/help/articles.ts';
import type { PageServerLoad } from './$types';

/** One section of the help articles with all its articles. */
export const load: PageServerLoad = async ({ locals, params, url }) => {
	if (!(await helpArticlesEnabled())) error(404, 'Not found');

	const section = await helpSection(helpSlugId(params.slug) ?? 0, locals.locale);
	if (!section) error(404, 'Not found');
	// An old or shortened address goes to the current one (the title is part of it, as on Zendesk).
	if (params.slug !== section.slug) redirect(301, `/help-center/sections/${section.slug}${url.search}`);

	return { section };
};
