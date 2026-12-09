import { error, fail, redirect } from '@sveltejs/kit';
import { audit } from '#lib/server/housekeeping/audit.ts';
import { articleForEdit, readArticle, saveArticle, sectionOptions } from '#lib/server/housekeeping/helpArticles.ts';
import { locales } from '#lib/server/i18n/messages.ts';
import type { Actions, PageServerLoad } from './$types';

/** /housekeeping/community/help-articles/new or /<id>. */
const articleId = (param: string): number | null => (param === 'new' ? null : Number(param) > 0 ? Number(param) : error(404, 'Not found'));

export const load: PageServerLoad = async ({ params, url }) => {
	const id = articleId(params.id);
	const sections = await sectionOptions();
	const article =
		id === null
			? { id: null, sectionId: Number(url.searchParams.get('section')) || (sections[0]?.id ?? 0), position: 999, published: true, texts: {} as Record<string, { title: string; body: string }> }
			: ((await articleForEdit(id)) ?? error(404, 'Not found'));
	return { article, sections, locales: locales(), saved: url.searchParams.has('saved') };
};

export const actions: Actions = {
	default: async (event) => {
		const id = articleId(event.params.id);
		const { values, errors } = readArticle(await event.request.formData());
		if (Object.keys(errors).length) return fail(422, { values: { ...values, id }, errors });

		const saved = await saveArticle(id, values);
		if (saved === 'missing') error(404, 'Not found');
		if (saved === 'no-section') return fail(422, { values: { ...values, id }, errors: { section_id: 'Choose a section.' } as Record<string, string> });
		await audit(event, id === null ? 'community.help.article.create' : 'community.help.article.update', saved, { title: values.texts.en?.title, published: values.published, languages: Object.keys(values.texts) });
		redirect(303, `/housekeeping/community/help-articles/${saved}?saved`);
	}
};
