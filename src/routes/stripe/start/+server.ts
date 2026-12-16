import { redirect } from '@sveltejs/kit';
import { hit } from '#lib/server/ratelimit.ts';
import { maxTopUp } from '#lib/server/paypal.ts';
import { createTopUp, stripeConfigured } from '#lib/server/stripe.ts';
import { activePackage } from '#lib/server/topup.ts';
import type { RequestHandler } from './$types';

/**
 * The top-up page posts here (a package, or a free amount in whole units up to PAYPAL_MAX_AMOUNT); the answer sends
 * the browser to Stripe's checkout page. (A plain 303 Response: SvelteKit's redirect() does not go to other sites, and
 * the link is checked to be https://checkout.stripe.com first.)
 */
export const POST: RequestHandler = async ({ locals, request }) => {
	if (!locals.user) redirect(303, '/');
	if (!stripeConfigured()) redirect(303, '/shop/topup?stripe=unavailable');
	if (!hit(`topup:${locals.user.id}`, 10, 60_000)) redirect(303, '/shop/topup?stripe=busy');

	const form = await request.formData();
	const packageId = Number(form.get('package') ?? 0);
	const pack = packageId ? await activePackage(packageId) : null;
	const raw = String(form.get('amount') ?? '').trim();
	const amount = /^\d{1,6}$/.test(raw) ? Number(raw) : 0;

	if (packageId && !pack) redirect(303, '/shop/topup?stripe=failed');
	if (!pack && (amount < 1 || amount > maxTopUp())) redirect(303, '/shop/topup?stripe=amount');

	let checkout: string;
	try {
		checkout = pack ? await createTopUp(locals.user.id, pack.price, pack.bonus, pack.id) : await createTopUp(locals.user.id, amount * 100);
	} catch (failure) {
		console.warn('[octane-cms] Stripe checkout creation failed', { userId: locals.user.id, message: (failure as Error).message });
		redirect(303, '/shop/topup?stripe=failed');
	}

	return new Response(null, { status: 303, headers: { location: checkout } });
};
