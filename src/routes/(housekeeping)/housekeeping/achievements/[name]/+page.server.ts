import { error, fail, redirect } from '@sveltejs/kit';
import { audit } from '#lib/server/housekeeping/audit.ts';
import { ACHIEVEMENT_NAME, achievementLevels, categoriesFor, ContentError, deleteAchievement, MAX_LEVELS, readLevels, REWARD_TYPES, saveAchievement } from '#lib/server/housekeeping/hotelContent.ts';
import { reloadEmulator, type ReloadResult } from '#lib/server/housekeeping/hotel.ts';
import { readExternalTexts } from '#lib/server/drawnBadges.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import { settings } from '#lib/server/settings.ts';
import type { Actions, PageServerLoad, RequestEvent } from './$types';

const nameOf = (event: { params: { name: string } }) => {
	if (!ACHIEVEMENT_NAME.test(event.params.name)) error(404);
	return event.params.name;
};

export const load: PageServerLoad = async (event) => {
	const name = nameOf(event);
	const levels = await achievementLevels(name);

	if (levels.length === 0) error(404, 'This achievement does not exist.');

	const texts = await readExternalTexts();
	const text = (key: string) => (typeof texts?.[key] === 'string' ? (texts[key] as string) : '');

	return {
		name,
		category: levels[0].category,
		levels: levels.map((level) => ({ ...level, points: level.points ?? 0, title: text(`badge_name_ACH_${name}${level.level}`) })),
		categories: categoriesFor(levels[0].category),
		rewardTypes: REWARD_TYPES,
		maxLevels: MAX_LEVELS,
		badgesPath: ((await settings()).get('badges_path') ?? '/c_images/album1584/').replace(/\/?$/, '/'),
		created: event.url.searchParams.get('created') === '1'
	};
};

const reloaded = (event: RequestEvent, reload: ReloadResult, done: string) =>
	`${translate(event.locals.locale, done)} ${translate(event.locals.locale, reload === 'reloaded' ? 'The hotel uses it now.' : 'The hotel uses it after its next restart (the emulator could not be reached to reload).')}`;

export const actions: Actions = {
	save: async (event) => {
		const t = (text: string) => translate(event.locals.locale, text);
		const name = nameOf(event);
		const form = await event.request.formData();
		const category = String(form.get('category') ?? '');

		const current = (await achievementLevels(name))[0]?.category;

		if (!categoriesFor(current).includes(category)) return fail(422, { error: t('Choose a category.') });

		const read = readLevels(form);
		if ('error' in read) return fail(422, { error: t(read.error) });

		try {
			const result = await saveAchievement(name, category, read.levels);
			if (result.added + result.removed + result.changed === 0) return { success: t('Nothing was changed.') };
			const reload = await reloadEmulator('achievements');
			await audit(event, 'achievement.update', name, { category, ...result, reload });
			return { success: reloaded(event, reload, 'The achievement has been saved.') };
		} catch (problem) {
			if (problem instanceof ContentError) return fail(422, { error: t(problem.message) });
			throw problem;
		}
	},
	delete: async (event) => {
		const name = nameOf(event);
		const removed = await deleteAchievement(name);
		const reload = await reloadEmulator('achievements');
		await audit(event, 'achievement.delete', name, { levels: removed, reload });
		redirect(303, '/housekeeping/achievements');
	}
};
