import { redirect } from '@sveltejs/kit';
import { cancelTopUp } from '#lib/server/stripe.ts';
import type { RequestHandler } from './$types';

/** The player left Stripe's checkout without paying. */
export const GET: RequestHandler = async ({ locals, url }) => {
	if (!locals.user) redirect(303, '/');

	const reference = url.searchParams.get('ref') ?? '';
	if (/^[0-9a-f-]{36}$/.test(reference)) await cancelTopUp(locals.user.id, reference);

	redirect(303, '/shop/topup?stripe=cancelled');
};
