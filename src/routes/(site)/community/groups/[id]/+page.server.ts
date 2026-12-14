import { error } from '@sveltejs/kit';
import { groupPage } from '#lib/server/groups.ts';
import type { PageServerLoad } from './$types';

/** One group: owner, room, members and, when this visitor may read it, its forum. */
export const load: PageServerLoad = async ({ params, locals }) => {
	const page = await groupPage(Number(params.id), locals.user?.id ?? null);
	if (!page) error(404, 'Not found');
import { translate } from '#lib/server/i18n/translate.ts';
import type { PageServerLoad } from './$types';

/** A group: who leads it, its members and its forum (when the viewer may read it). */
export const load: PageServerLoad = async ({ params, locals }) => {
	const id = Number(params.id);
	const page = Number.isSafeInteger(id) && id > 0 ? await groupPage(id, locals.user?.id ?? null) : null;
	if (!page) error(404, translate(locals.locale, 'This group does not exist.'));
	return page;
};
