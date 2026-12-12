import { error, fail } from '@sveltejs/kit';
import { checkPassword, hashPassword } from '#lib/server/auth/password.ts';
import { passwordProblems } from '#lib/server/auth/registration.ts';
import { endOtherSessions } from '#lib/server/auth/session.ts';
import { db } from '#lib/server/database.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import { hit } from '#lib/server/ratelimit.ts';
import type { Actions } from './$types';

export const actions: Actions = {
	default: async (event) => {
		const t = (text: string) => translate(event.locals.locale, text);
		const user = event.locals.user ?? error(401);

		if (!hit(`password:${user.id}`, 5, 60_000)) return fail(429, { error: t('Too many attempts. Please wait a minute and try again.') });

		const form = await event.request.formData();
		const password = String(form.get('password') ?? '');
		const row = await db().selectFrom('users').select('password').where('id', '=', user.id).executeTakeFirstOrThrow();

		if (!(await checkPassword(String(form.get('current_password') ?? ''), row.password)).valid) return fail(422, { error: t('The password is incorrect.') });

		const problem = passwordProblems(password)[0];
		if (problem) return fail(422, { error: t(problem) });
		if (password !== String(form.get('password_confirmation') ?? '')) return fail(422, { error: t('The password field confirmation does not match.') });
		if (password.length > 200) return fail(422, { error: t('The password field must not be greater than 200 characters.') });

		await db().updateTable('users').set({ password: await hashPassword(password) }).where('id', '=', user.id).execute();
		// Every other device is signed out; this one stays.
		await endOtherSessions(user.id, event.locals.sessionId ?? undefined);
		// Someone who knew the old password may have connected a sign-in of their own: that would let them back in.
		await db().deleteFrom('website_social_logins').where('user_id', '=', user.id).execute();

		return { success: t('Your password has been changed! Connected sign-ins (Google, Discord, ...) were removed: connect yours again in the account settings.') };
	}
};
