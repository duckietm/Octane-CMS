import { redirect } from '@sveltejs/kit';
import { finishReturn } from '#lib/server/stripe.ts';
import type { RequestHandler } from './$types';

/** Stripe sends the player back here (?session=<checkout session id>) after they paid. */
export const GET: RequestHandler = async ({ locals, url }) => {
	if (!locals.user) redirect(303, '/');

	const session = url.searchParams.get('session') ?? '';
	const result = /^[A-Za-z0-9_]{1,255}$/.test(session) ? await finishReturn(locals.user.id, session) : 'failed';

	redirect(303, `/shop/topup?stripe=${result}`);
};
