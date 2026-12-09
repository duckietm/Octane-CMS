import { fail, redirect } from '@sveltejs/kit';
import { clientIp, login, safeNext } from '#lib/server/auth/login.ts';
import { verifyCaptchas } from '#lib/server/captcha.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import type { Actions, PageServerLoad } from './$types';
import { playerHome } from '#lib/server/themeSettings.ts';

/**
 * The theme's login page for a visitor (the address to go back to after it, when safe, as `next`); a player who is
 * already logged in goes to their home. The form posts here too, so without JavaScript a failed login shows its
 * message on this page.
 */
export const load: PageServerLoad = ({ locals, url }) => {
	if (locals.user) redirect(303, playerHome());
	return { next: safeNext(url.searchParams.get('next')) ?? '' };
};

export const actions: Actions = {
	default: async (event) => {
		const form = await event.request.formData();
		const username = String(form.get('username') ?? '').trim();

		// The bot check first (when its keys are in .env), so a script cannot try passwords without solving it.
		if (!(await verifyCaptchas(form, clientIp(event)))) {
			return fail(422, { loginError: translate(event.locals.locale, 'The captcha was not completed. Please try again.'), username });
		}

		const result = await login(event, username, String(form.get('password') ?? ''));

		if (!result.ok) {
			return fail(result.status, { loginError: result.message, username });
		}

		// A login from another page (the shop's login window) goes back there; two-factor still asks for its code first.
		const next = safeNext(form.get('next'));
		redirect(303, next && result.redirect === playerHome() ? next : result.redirect);
	}
};
