import { fail, redirect } from '@sveltejs/kit';
import { audit } from '#lib/server/housekeeping/audit.ts';
import { ACHIEVEMENT_CATEGORIES, ACHIEVEMENT_NAME, achievementExists, achievementGroups, saveAchievement } from '#lib/server/housekeeping/hotelContent.ts';
import { reloadEmulator } from '#lib/server/housekeeping/hotel.ts';
import { pageOf } from '#lib/server/housekeeping/moderation.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import { settings } from '#lib/server/settings.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url }) => {
	const search = (url.searchParams.get('q') ?? '').trim().slice(0, 64);
	const category = url.searchParams.get('category') ?? '';
	const page = pageOf(url.searchParams.get('page'));

	return {
		search,
		category,
		page,
		categories: ACHIEVEMENT_CATEGORIES,
		badgesPath: ((await settings()).get('badges_path') ?? '/c_images/album1584/').replace(/\/?$/, '/'),
		...(await achievementGroups(search, category, page))
	};
};

export const actions: Actions = {
	create: async (event) => {
		const t = (text: string) => translate(event.locals.locale, text);
		const form = await event.request.formData();
		const name = String(form.get('name') ?? '').trim().replace(/^ACH_/, '');
		const category = String(form.get('category') ?? '');

		if (!ACHIEVEMENT_NAME.test(name)) return fail(422, { error: t('An achievement name has only letters, digits and _, without ACH_ in front.'), name });
		if (!(ACHIEVEMENT_CATEGORIES as readonly string[]).includes(category)) return fail(422, { error: t('Choose a category.'), name });
		if (await achievementExists(name)) return fail(422, { error: t('This achievement already exists.'), name });

		await saveAchievement(name, category, [{ level: 1, reward_amount: 100, reward_type: 0, points: 10, progress_needed: 1 }]);
		const reload = await reloadEmulator('achievements');
		await audit(event, 'achievement.create', name, { category, reload });
		redirect(303, `/housekeeping/achievements/${encodeURIComponent(name)}?created=1`);
	}
};
