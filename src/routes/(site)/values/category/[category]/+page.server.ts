import { error } from '@sveltejs/kit';
import { allRareCategories, rareCategories } from '#lib/server/rareValues.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const [categories, nav] = await Promise.all([rareCategories({ categoryId: Number(params.category) || 0 }), allRareCategories()]);

	if (categories.length === 0) error(404, 'Category not found');

	return { categories, nav, search: '', title: categories[0].name };
};
