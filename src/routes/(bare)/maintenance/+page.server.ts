import { fail, redirect } from '@sveltejs/kit';
import { sql } from 'kysely';
import { forgetBetaVerdict } from '#lib/server/access.ts';
import { clientIp, login } from '#lib/server/auth/login.ts';
import { verifyCaptchas } from '#lib/server/captcha.ts';
import { db } from '#lib/server/database.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import { hit, hitsOf, ipBucket } from '#lib/server/ratelimit.ts';
import { setting } from '#lib/server/settings.ts';
import type { Actions, PageServerLoad } from './$types';
import { playerHome } from '#lib/server/themeSettings.ts';
import { storedUserName } from '#lib/server/userNames.ts';

export const load: PageServerLoad = async () => {
	const tasks = await db()
		.selectFrom('website_maintenance_tasks as t')
		.leftJoin('users as u', (join) => join.on(sql`u.id`, '=', sql`t.user_id`))
		.select(['t.id', 't.task', 't.completed', 'u.username', 'u.look'])
		.orderBy('t.id')
		.limit(5)
		.execute()
		.catch(() => []);

	return {
		tasks: tasks.map((task) => ({ id: task.id, task: task.task, completed: task.completed === 1, username: task.username, look: task.look })),
		// Shown as text (line breaks kept), never as HTML.
		message: (await setting('maintenance_message')).replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, ''),
		/** Whether beta testers (an account holding a beta code) may log in during maintenance. */
		betaAccess: (await setting('maintenance_beta_access', '1')) !== '0'
	};
};

const BETA_CODE = /^[A-Za-z0-9_-]{4,255}$/;

/**
 * Claims an unused beta code for the player: true when the code is (now) theirs. The update only takes a code
 * nobody holds, so two players can never claim the same one.
 */
const claimBetaCode = async (userId: number, code: string): Promise<boolean> => {
	if (!BETA_CODE.test(code)) return false;

	const claimed = await db().updateTable('website_beta_codes').set({ user_id: userId, updated_at: new Date() }).where('code', '=', code).where('user_id', 'is', null).executeTakeFirst();
	const own = Number(claimed.numUpdatedRows) === 1 || !!(await db().selectFrom('website_beta_codes').select('id').where('code', '=', code).where('user_id', '=', userId).executeTakeFirst());

	if (own) forgetBetaVerdict(userId);
	return own;
};

/** At most 20 wrong codes an hour per player and per address, so codes cannot be guessed. */
const tooManyWrongCodes = (key: string) => hitsOf(`beta-fail:${key}`, 3_600_000) >= 20;
const wrongCode = (key: string) => hit(`beta-fail:${key}`, 20, 3_600_000);

export const actions: Actions = {
	/** Log in during maintenance (staff and beta testers), with a beta code to claim on the way in. */
	login: async (event) => {
		const t = (text: string) => translate(event.locals.locale, text);
		const form = await event.request.formData();
		const username = String(form.get('username') ?? '').trim();
		const code = String(form.get('beta_code') ?? '').trim();
		const address = ipBucket(clientIp(event));

		if (!(await verifyCaptchas(form, clientIp(event)))) return fail(422, { action: 'login', loginError: t('The captcha was not completed. Please try again.'), username });
		if (code && tooManyWrongCodes(address)) return fail(429, { action: 'login', loginError: t('Too many attempts. Please wait a minute and try again.'), username });

		const result = await login(event, username, String(form.get('password') ?? ''));
		if (!result.ok) return fail(result.status, { action: 'login', loginError: result.message, username });

		if (code) {
			const account = await db().selectFrom('users').select('id').where('username', '=', await storedUserName(username)).executeTakeFirst();
			if (!account || !(await claimBetaCode(account.id, code))) {
				wrongCode(address);
				// Logged in all the same: the page now offers the code field again.
				return fail(422, { action: 'redeem', betaError: t('This beta code is not valid or is already in use.') });
			}
		}

		redirect(303, result.redirect);
	},

	/** A logged-in player without access enters a beta code. */
	redeem: async (event) => {
		const t = (text: string) => translate(event.locals.locale, text);
		const user = event.locals.user;
		if (!user) return fail(401, { action: 'redeem', betaError: t('Log in first.') });
		if ((await setting('maintenance_beta_access', '1')) === '0') return fail(403, { action: 'redeem', betaError: t('Beta testers cannot log in during this maintenance.') });

		const key = `${user.id}`;
		if (!hit(`beta-redeem:${user.id}`, 5, 60_000) || tooManyWrongCodes(key) || tooManyWrongCodes(ipBucket(clientIp(event)))) {
			return fail(429, { action: 'redeem', betaError: t('Too many attempts. Please wait a minute and try again.') });
		}

		const code = String((await event.request.formData()).get('beta_code') ?? '').trim();
		if (!(await claimBetaCode(user.id, code))) {
			wrongCode(key);
			wrongCode(ipBucket(clientIp(event)));
			return fail(422, { action: 'redeem', betaError: t('This beta code is not valid or is already in use.') });
		}

		redirect(303, playerHome());
	}
};
