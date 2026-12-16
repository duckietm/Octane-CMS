import { error, fail, redirect } from '@sveltejs/kit';
import { checkPassword } from '#lib/server/auth/password.ts';
import { startSocialSignIn } from '#lib/server/auth/socialFlow.ts';
import { db } from '#lib/server/database.ts';
import { accountState, PREFERENCES, removeAllFriends, updateAccount, updatePreferences, type Preference, type Preferences } from '#lib/server/accountSettings.ts';
import { enabledProviders, isProvider, linksOf, unlink } from '#lib/server/auth/social.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import { hit } from '#lib/server/ratelimit.ts';
import type { Actions, PageServerLoad, RequestEvent } from './$types';
import { mailCheck, sendVerification } from '#lib/server/auth/mailVerification.ts';

/** What the browser comes back with after connecting a sign-in (`?social=`); only these fixed texts are shown. */
const SOCIAL_RESULTS = {
	linked: { ok: true, text: 'The sign-in has been connected to your account.' },
	already: { ok: true, text: 'This sign-in is already connected to your account.' },
	taken: { ok: false, text: 'This sign-in is already connected to another account.' },
	notlinked: { ok: false, text: 'This sign-in is not connected to an account yet. Connect it here.' },
	cancelled: { ok: false, text: 'The sign-in was cancelled.' },
	failed: { ok: false, text: 'The sign-in did not work. Please try again.' }
} as const;

export const load: PageServerLoad = async ({ locals, url }) => {
	const result = url.searchParams.get('social') ?? '';

	return {
		account: await accountState(locals.user!.id),
		mailCheck: await mailCheck(locals.user!.id),
		social: {
			providers: enabledProviders(),
			links: (await linksOf(locals.user!.id)).map((row) => ({ provider: row.provider, email: row.email, since: row.created_at.toISOString() })),
			result: result in SOCIAL_RESULTS ? SOCIAL_RESULTS[result as keyof typeof SOCIAL_RESULTS] : null
		}
	};
};

const me = (event: RequestEvent) => event.locals.user ?? error(401);

export const actions: Actions = {
	/**
	 * Connecting a Google / Facebook / Apple sign-in asks for the password first: a stolen session alone must not be
	 * able to add a sign-in of the thief's own that keeps working after the password is changed.
	 */
	linkSocial: async (event) => {
		const t = (text: string) => translate(event.locals.locale, text);
		const user = me(event);
		const form = await event.request.formData();
		const provider = String(form.get('provider') ?? '');

		if (!isProvider(provider) || !enabledProviders().includes(provider)) return fail(400, { action: 'linkSocial', errors: { social: t('The sign-in did not work. Please try again.') } });
		if (!hit(`link-social:${user.id}`, 5, 60_000)) return fail(429, { action: 'linkSocial', errors: { social: t('Too many attempts. Please wait a minute and try again.') } });

		const row = await db().selectFrom('users').select('password').where('id', '=', user.id).executeTakeFirst();
		if (!(await checkPassword(String(form.get('current_password') ?? ''), row?.password)).valid) {
			return fail(422, { action: 'linkSocial', errors: { social: t('It seems like your current password is wrong.') } });
		}

		// Only to the three sign-in pages (another address here would be a bug, and is refused).
		redirect(303, startSocialSignIn(event, provider, 'link'), { external: ['https://accounts.google.com', 'https://www.facebook.com', 'https://appleid.apple.com'] });
	},
	unlinkSocial: async (event) => {
		const user = me(event);
		const provider = String((await event.request.formData()).get('provider') ?? '');

		if (!isProvider(provider)) return fail(400, { action: 'unlinkSocial', errors: { social: translate(event.locals.locale, 'The sign-in did not work. Please try again.') } });

		await unlink(user.id, provider);

		return { action: 'unlinkSocial', success: translate(event.locals.locale, 'The sign-in has been disconnected from your account.') };
	},
	/** Mails a link that checks the player's address (account settings → Email). */
	verifyMail: async (event) => {
		const t = (text: string) => translate(event.locals.locale, text);
		const result = await sendVerification(me(event).id, {
			subject: t('Confirm your email address'),
			heading: t('Is this your email address?'),
			body: t('Open the link below to confirm that this address is yours. It works once, for 24 hours.'),
			button: t('Confirm my email address')
		});
		const refusals: Record<string, string> = {
			unavailable: 'The hotel cannot send mail right now.',
			noMail: 'Add an email address first.',
			verified: 'Your email address is already confirmed.',
			limit: 'You asked for several links already. Please wait an hour and try again.'
		};
		if (result !== 'sent') return fail(result === 'limit' ? 429 : 409, { action: 'verifyMail', errors: { verifyMail: t(refusals[result]!) } });
		return { action: 'verifyMail', success: t('We sent you a link. Check your mailbox, and your spam folder too.') };
	},
	update: async (event) => {
		const t = (text: string) => translate(event.locals.locale, text);
		const user = me(event);

		if (!hit(`account:${user.id}`, 10, 60_000)) return fail(429, { action: 'update', errors: { account: t('Too many attempts. Please wait a minute and try again.') } });

		const form = await event.request.formData();
		const errors = await updateAccount(user.id, {
			username: form.has('username') ? String(form.get('username')).trim() : null,
			mail: String(form.get('mail') ?? '').trim(),
			motto: String(form.get('motto') ?? '').trim(),
			currentPassword: String(form.get('current_password') ?? '')
		});

		if (Object.keys(errors).length > 0) {
			return fail(422, { action: 'update', errors: Object.fromEntries(Object.entries(errors).map(([key, text]) => [key, t(text)])) });
		}

		return { action: 'update', success: t('Your account settings has been updated') };
	},
	preferences: async (event) => {
		const form = await event.request.formData();
		const preferences = Object.fromEntries(Object.keys(PREFERENCES).map((name) => [name, form.has(name)])) as Record<Preference, boolean> as Preferences;

		const refused = await updatePreferences(me(event).id, preferences);
		if (refused) {
			const text = refused === 'online' ? 'You must be offline to change your preferences' : 'You are entering the hotel right now. Leave the hotel and try again in a minute.';
			return fail(409, { action: 'preferences', errors: { preferences: translate(event.locals.locale, text) } });
		}

		return { action: 'preferences', success: translate(event.locals.locale, 'Your preferences have been saved') };
	},
	removeFriends: async (event) => {
		const t = (text: string, replacements?: Record<string, number>) => translate(event.locals.locale, text, replacements);
		const user = me(event);

		if (!hit(`remove-friends:${user.id}`, 3, 60_000)) return fail(429, { action: 'removeFriends', errors: { friends: t('Too many attempts. Please wait a minute and try again.') } });

		const removed = await removeAllFriends(user.id);

		if (removed === 'online') return fail(409, { action: 'removeFriends', errors: { friends: t('You must be offline to remove your friends') } });
		if (removed === 'entering') return fail(409, { action: 'removeFriends', errors: { friends: t('You are entering the hotel right now. Leave the hotel and try again in a minute.') } });

		return { action: 'removeFriends', success: removed === 0 ? t('You had no friends to remove') : t(':count friends have been removed', { count: removed }) };
	}
};
