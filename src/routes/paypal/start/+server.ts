import { redirect } from '@sveltejs/kit';
import { hit } from '#lib/server/ratelimit.ts';
import { createTopUp, maxTopUp, paypalConfigured } from '#lib/server/paypal.ts';
import { activePackage } from '#lib/server/topup.ts';
import type { RequestHandler } from './$types';

/**
 * The shop's top-up form posts here; the answer sends the browser to PayPal. (A plain 303 Response: SvelteKit's
 * redirect() does not go to other sites, and the PayPal link is checked to be https *.paypal.com first.)
 */
export const POST: RequestHandler = async ({ locals, request }) => {
	if (!locals.user) redirect(303, '/');
	if (!paypalConfigured()) redirect(303, '/shop?paypal=unavailable');
	if (!hit(`topup:${locals.user.id}`, 10, 60_000)) redirect(303, '/shop?paypal=busy');

	// A top-up package (its price and bonus), or a free amount in whole units.
	const form = await request.formData();
	const packageId = Number(form.get('package') ?? 0);
	const pack = packageId ? await activePackage(packageId) : null;
	const raw = String(form.get('amount') ?? '').trim();
	const amount = /^\d{1,6}$/.test(raw) ? Number(raw) : 0;

	if (packageId && !pack) redirect(303, '/shop?paypal=failed');
	if (!pack && (amount < 1 || amount > maxTopUp())) redirect(303, '/shop?paypal=amount');

	let approve: string;
	try {
		approve = await createTopUp(locals.user.id, amount, pack);
	} catch (failure) {
		console.warn('[octane-cms] PayPal order creation failed', { userId: locals.user.id, message: (failure as Error).message });
		redirect(303, '/shop?paypal=failed');
	}

	return new Response(null, { status: 303, headers: { location: approve } });
};
