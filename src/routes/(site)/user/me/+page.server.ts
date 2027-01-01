import { fail, redirect } from '@sveltejs/kit';
import { passSummary } from '#lib/server/battlePass.ts';
import { tagsForArticles } from '#lib/server/articleTags.ts';
import { latestArticles } from '#lib/server/articles.ts';
import { clientIp } from '#lib/server/auth/login.ts';
import { env } from '#lib/server/env.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import { claimReferralReward, meOverview, onlineFriends, referralStatus } from '#lib/server/me.ts';
import { hit } from '#lib/server/ratelimit.ts';
import { reminderIds } from '#lib/server/eventReminders.ts';
import { upcomingEvents } from '#lib/server/events.ts';
import { settings } from '#lib/server/settings.ts';
import { themeValues } from '#lib/server/themeSettings.ts';
import { themeName } from '#lib/theme.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/');

	const userId = locals.user.id;
	const [friends, referrals, latest, values, overview, nextEvent, battlePass] = await Promise.all([
		onlineFriends(userId),
		referralStatus(userId),
		latestArticles(7),
		settings(),
		meOverview(userId),
		// The next event (null: none planned), when the theme's event calendar is on; undefined when it is off.
		themeValues().then(async (themes) => {
			if (themes[themeName]?.events !== '1') return undefined;
			const [event] = await upcomingEvents(1);
			if (!event) return null;
			return { ...event, reminded: (await reminderIds(userId)).includes(event.id) };
		}),
		// The player's battle pass (null: no season now), when the theme's battle pass is on; undefined when it is off.
		themeValues().then((themes) => (themes[themeName]?.battlepass === '1' ? passSummary(userId).catch(() => null) : undefined))
	]);
	const tags = await tagsForArticles(latest.map((article) => article.id));
	const articles = latest.map((article) => ({ ...article, tags: tags.get(article.id) ?? [] }));

	return {
		friends,
		overview,
		referrals: { ...referrals, link: referrals.code ? `${env.origin}/register/${encodeURIComponent(referrals.code)}` : '' },
		articles,
		nextEvent,
		battlePass,
		backdrop: values.get('cms_me_backdrop') ?? '',
		discordWidgetId: values.get('discord_widget_id') ?? ''
	};
};

export const actions: Actions = {
	claimReferral: async (event) => {
		const t = (text: string) => translate(event.locals.locale, text);

		if (!event.locals.user) redirect(303, '/');
		if (!hit(`claim-referral:${event.locals.user.id}`, 5, 60_000)) return fail(429, { error: t('Too many attempts. Please wait a minute and try again.') });

		const result = await claimReferralReward(event.locals.user.id, clientIp(event));

		if (result === 'not-enough') return fail(422, { error: t('You do not have enough referrals to claim your reward') });
		if (result === 'busy') return fail(429, { error: t('Too many attempts. Please wait a minute and try again.') });
		if (result === 'must-be-offline') return fail(409, { error: t('You must be offline to claim your reward') });

		return { success: t('Woah! You have successfully claimed your reward - Keep up the good work!') };
	}
};
