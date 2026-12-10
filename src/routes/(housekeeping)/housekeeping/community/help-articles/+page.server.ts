import { fail } from '@sveltejs/kit';
import { audit } from '#lib/server/housekeeping/audit.ts';
import { deleteArticle, deleteSection, listHelp, moveHelpItem, restoreStarterHelp, setArticlePublished } from '#lib/server/housekeeping/helpArticles.ts';
import { themeValues } from '#lib/server/themeSettings.ts';
import { themeName } from '#lib/theme.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const [sections, values] = await Promise.all([listHelp(), themeValues()]);
	return { sections, theme: themeName, enabled: values[themeName]?.help_articles === '1' };
};

const readId = async (request: Request) => {
	const form = await request.formData();
	const id = Number(form.get('id'));
	return { id: Number.isInteger(id) && id > 0 ? id : null, form };
};

export const actions: Actions = {
	deleteSection: async (event) => {
		const { id } = await readId(event.request);
		if (!id) return fail(422, { error: 'Unknown section.' });
		await deleteSection(id);
		await audit(event, 'community.help.section.delete', id);
		return { success: 'The section and its articles were removed.' };
	},
	deleteArticle: async (event) => {
		const { id } = await readId(event.request);
		if (!id) return fail(422, { error: 'Unknown article.' });
		await deleteArticle(id);
		await audit(event, 'community.help.article.delete', id);
		return { success: 'The article was removed.' };
	},
	publish: async (event) => {
		const { id, form } = await readId(event.request);
		if (!id) return fail(422, { error: 'Unknown article.' });
		const published = form.get('published') === '1';
		await setArticlePublished(id, published);
		await audit(event, 'community.help.article.publish', id, { published });
		return { success: published ? 'The article is on the site.' : 'The article is hidden.' };
	},
	move: async (event) => {
		const { id, form } = await readId(event.request);
		const kind = form.get('kind') === 'section' ? 'section' : 'article';
		if (!id) return fail(422, { error: 'Unknown item.' });
		await moveHelpItem(kind, id, form.get('by') === 'up' ? -1 : 1);
		return {};
	},
	restore: async (event) => {
		if (!(await restoreStarterHelp())) return fail(422, { error: 'The starter articles can only be put back when there are no sections.' });
		await audit(event, 'community.help.restore', null);
		return { success: 'The starter articles are back, in every language.' };
	}
};
