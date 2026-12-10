import { error, fail, redirect } from '@sveltejs/kit';
import { audit } from '#lib/server/housekeeping/audit.ts';
import { readSection, saveSection, sectionForEdit } from '#lib/server/housekeeping/helpArticles.ts';
import { locales } from '#lib/server/i18n/messages.ts';
import type { Actions, PageServerLoad } from './$types';

/** /housekeeping/community/help-articles/sections/new or /<id>. */
const sectionId = (param: string): number | null => (param === 'new' ? null : Number(param) > 0 ? Number(param) : error(404, 'Not found'));

export const load: PageServerLoad = async ({ params, url }) => {
	const id = sectionId(params.id);
	const section = id === null ? { id: null, position: 999, names: {} as Record<string, string> } : ((await sectionForEdit(id)) ?? error(404, 'Not found'));
	return { section, locales: locales(), saved: url.searchParams.has('saved') };
};

export const actions: Actions = {
	default: async (event) => {
		const id = sectionId(event.params.id);
		const { values, errors } = readSection(await event.request.formData());
		if (Object.keys(errors).length) return fail(422, { values: { ...values, id }, errors });

		const saved = await saveSection(id, values);
		if (saved === 'missing') error(404, 'Not found');
		await audit(event, id === null ? 'community.help.section.create' : 'community.help.section.update', saved, { name: values.names.en });
		redirect(303, `/housekeeping/community/help-articles/sections/${saved}?saved`);
	}
};
