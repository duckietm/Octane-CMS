import { redirect } from '@sveltejs/kit';
import { completeLogin } from '#lib/server/auth/login.ts';
import { confirmRegistration } from '#lib/server/auth/pendingRegistration.ts';
import { playerHome } from '#lib/server/themeSettings.ts';
import type { RequestHandler } from './$types';

/** The link in the sign-up mail: makes the account and logs the player in, or says on the sign-up page why not. */
export const GET: RequestHandler = async (event) => {
	const result = await confirmRegistration(event.params.token);

	if (!result.ok) redirect(303, `/register?confirm=${result.reason}`);

	await completeLogin(event, result.userId, false);
	redirect(303, playerHome());
};
