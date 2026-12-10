import { error, json } from '@sveltejs/kit';
import { clientIp } from '#lib/server/auth/login.ts';
import { usernameProblem } from '#lib/server/auth/registration.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import { hit, ipBucket } from '#lib/server/ratelimit.ts';
import { setting } from '#lib/server/settings.ts';
import type { RequestHandler } from './$types';

/**
 * Whether a Habbo name is free, for the register form while the name is typed: `{ free: true }` or `{ free: false,
 * message }` (in the visitor's language). Only names: names are public anyway, an email address is only checked
 * after the captcha when registering.
 */
export const GET: RequestHandler = async (event) => {
	if (!hit(`name-check:${ipBucket(clientIp(event))}`, 40, 60_000)) error(429);

	const name = (event.url.searchParams.get('name') ?? '').trim();
	const problem = await usernameProblem(name.slice(0, 100));
	const headers = { 'cache-control': 'no-store' };

	if (!problem) return json({ free: true }, { headers });

	const message = translate(event.locals.locale, problem, { hotel: await setting('hotel_name', 'the hotel') });
	return json({ free: false, message }, { headers });
};
