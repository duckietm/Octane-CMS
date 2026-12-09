import { allRareCategories, rareCategories } from '#lib/server/rareValues.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url }) => {
	const search = (url.searchParams.get('search') ?? '').trim().slice(0, 100);

	// Without a search every category is already in the list, so the menu needs no query of its own.
	const [categories, nav] = await Promise.all([rareCategories({ search: search || undefined }), search ? allRareCategories() : null]);

	return { categories, nav: nav ?? categories.map(({ id, name }) => ({ id, name })), search, title: null };
};
