import { fail, redirect } from '@sveltejs/kit';
import { translate } from '#lib/server/i18n/translate.ts';
import { NOTIFICATION_KINDS, notificationFeed, openNotification, readAllNotifications, saveMutedKinds, type NotificationKind } from '#lib/server/notifications.ts';
import { hit } from '#lib/server/ratelimit.ts';
import type { Actions, PageServerLoad } from './$types';

/** The player's notifications, newest first (?page=N), and the kinds they want. */
export const load: PageServerLoad = async ({ locals, url }) => {
	if (!locals.user) redirect(303, '/');
	const feed = await notificationFeed(locals.user, Number(url.searchParams.get('page') ?? 1));
	return { feed, kinds: [...NOTIFICATION_KINDS] };
};

const limited = (userId: number) => !hit(`notifications:${userId}`, 60, 60_000);

export const actions: Actions = {
	/** Read it, then go where it leads. */
	open: async ({ request, locals }) => {
		if (!locals.user) redirect(303, '/');
		const t = (text: string) => translate(locals.locale, text);
		if (limited(locals.user.id)) return fail(429, { error: t('Too many attempts. Please wait a minute and try again.') });
		const href = await openNotification(locals.user, String((await request.formData()).get('key') ?? '').slice(0, 100));
		if (!href) return fail(404, { error: t('This notification is no longer there.') });
		redirect(303, href);
	},
	readAll: async ({ locals }) => {
		if (!locals.user) redirect(303, '/');
		const t = (text: string) => translate(locals.locale, text);
		if (limited(locals.user.id)) return fail(429, { error: t('Too many attempts. Please wait a minute and try again.') });
		await readAllNotifications(locals.user);
		return { success: t('Everything is marked as read.') };
	},
	/** The boxes are the kinds the player wants: an unticked kind is muted. */
	preferences: async ({ request, locals }) => {
		if (!locals.user) redirect(303, '/');
		const t = (text: string) => translate(locals.locale, text);
		if (limited(locals.user.id)) return fail(429, { error: t('Too many attempts. Please wait a minute and try again.') });
		const form = await request.formData();
		const muted: NotificationKind[] = NOTIFICATION_KINDS.filter((kind) => form.get(kind) !== 'on');
		await saveMutedKinds(locals.user.id, muted);
		return { success: t('Your choices are saved.') };
	}
};
