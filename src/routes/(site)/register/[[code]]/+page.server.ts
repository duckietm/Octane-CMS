import { fail, redirect } from '@sveltejs/kit';
import { completeLogin, clientIp } from '#lib/server/auth/login.ts';
import { hashPassword } from '#lib/server/auth/password.ts';
import {
	containsFilteredWord,
	createPlayer,
	phpRegex,
	REGISTRATION_LOOKS,
	RegistrationError,
	validateRegistration,
	type FieldErrors
} from '#lib/server/auth/registration.ts';
import { captchaConfig, verifyCaptchas } from '#lib/server/captcha.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import { hit, ipBucket } from '#lib/server/ratelimit.ts';
import { setting } from '#lib/server/settings.ts';
import { startRegistration } from '#lib/server/auth/pendingRegistration.ts';
import { mailConfigured } from '#lib/server/mail.ts';
import type { Actions, PageServerLoad } from './$types';
import { playerHome } from '#lib/server/themeSettings.ts';

/** Why a confirmation link did not make the account (/register?confirm=...), as a text for the page. */
const CONFIRM_NOTICES: Record<string, string> = {
	expired: 'This link has expired or was already used. Sign up again to get a new one.',
	username: 'Someone took that name before you confirmed. Sign up again with another name.',
	mail: 'This mail address already has an account. Log in, or reset your password.',
	limit: 'You have reached the max amount of allowed account',
	beta: 'The beta code is invalid.',
	disabled: 'Registration is disabled.',
	busy: 'The hotel is busy, please try again.'
};

export const load: PageServerLoad = async ({ locals, params, url }) => {
	if (locals.user) redirect(303, playerHome());

	const notice = CONFIRM_NOTICES[url.searchParams.get('confirm') ?? ''];

	return {
		notice: notice ? translate(locals.locale, notice) : null,
		referralCode: (params.code ?? '').slice(0, 255),
		looks: REGISTRATION_LOOKS,
		requiresBetaCode: (await setting('requires_beta_code')) === '1',
		registrationDisabled: (await setting('disable_registration')) === '1',
		captcha: await captchaConfig()
	};
};

export const actions: Actions = {
	default: async (event) => {
		const t = (text: string, replacements?: Record<string, string | number>) => translate(event.locals.locale, text, replacements);
		const form = await event.request.formData();
		const field = (name: string) => String(form.get(name) ?? '').trim();
		const input = {
			username: field('username'),
			mail: field('mail'),
			password: String(form.get('password') ?? ''),
			passwordConfirmation: String(form.get('password_confirmation') ?? ''),
			terms: form.get('terms') !== null,
			gender: field('gender') === 'F' ? 'F' : 'M',
			look: field('look'),
			betaCode: field('beta_code'),
			referralCode: field('referral_code').slice(0, 255)
		};
		const values = { username: input.username, mail: input.mail, gender: input.gender, look: input.look, beta_code: input.betaCode };
		const failed = (status: number, errors: FieldErrors) =>
			fail(status, { values, errors: Object.fromEntries(Object.entries(errors).map(([key, text]) => [key, t(text, { hotel: '' })])) as FieldErrors });
		const ip = clientIp(event);

		if (!ip) {
			return failed(400, { registration: 'Your IP address seems to be invalid' });
		}

		if (!hit(`register:${ipBucket(ip)}`, 5, 60_000)) {
			return failed(429, { registration: 'Too many attempts. Please wait a minute and try again.' });
		}

		const errors = validateRegistration(input, phpRegex(await setting('username_regex')));

		if (!errors.username && (await containsFilteredWord(input.username))) {
			errors.username = t('You entered something that is not allowed on :hotel', { hotel: await setting('hotel_name', 'the hotel') });
		}

		if ((await setting('requires_beta_code')) === '1' && !input.betaCode) {
			errors.beta_code = 'The beta code field is required.';
		}

		if (Object.keys(errors).length > 0) {
			return failed(422, errors);
		}

		if (!(await verifyCaptchas(form, ip))) {
			return failed(422, { captcha: 'The captcha was not completed. Please try again.' });
		}

		// With mail set up, the account is made when the link in the mail is opened; the answer is the same whether
		// the address is free or already has an account (see pendingRegistration.ts).
		if (mailConfigured()) {
			try {
				await startRegistration(input, await hashPassword(input.password), ip, {
					confirm: {
						subject: t('Confirm your account'),
						heading: t('Welcome to :hotel!', { hotel: await setting('hotel_name', 'the hotel') }),
						body: t('Click the link to confirm your mail address and create your account. The link works for 24 hours.'),
						button: t('Create my account')
					},
					taken: {
						subject: t('Someone tried to sign up with your mail address'),
						heading: t('You already have an account'),
						body: t('Someone tried to create an account with this mail address, but it already has one. Was it you? Log in, or reset your password here. Was it not you? Then you can ignore this mail.'),
						button: t('Reset Password')
					}
				});
			} catch (error) {
				if (error instanceof RegistrationError) return failed(422, error.errors);
				throw error;
			}

			return { sent: true as const, message: t('Check your mail: we sent a link to :mail to finish creating your account.', { mail: input.mail }) };
		}

		let userId: number;

		try {
			userId = await createPlayer(input, await hashPassword(input.password), ip);
		} catch (error) {
			if (error instanceof RegistrationError) {
				return failed(422, error.errors);
			}

			throw error;
		}

		await completeLogin(event, userId, false);
		redirect(303, playerHome());
	}
};
