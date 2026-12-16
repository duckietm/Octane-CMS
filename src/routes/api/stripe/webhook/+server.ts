import { json } from '@sveltejs/kit';
import { env } from '#lib/server/env.ts';
import { handleWebhook, verifySignature } from '#lib/server/stripe.ts';
import type { RequestHandler } from './$types';

/**
 * Stripe's webhook (the events are listed in .env.example; the endpoint's signing secret goes in
 * STRIPE_WEBHOOK_SECRET). The signature is checked over the exact body before anything happens; what an event means is
 * read back from Stripe with the hotel's own key. Stripe retries on 5xx.
 */
export const POST: RequestHandler = async ({ request }) => {
	if (!env.stripeWebhookSecret) {
		console.error('[octane-cms] Stripe webhook received, but STRIPE_WEBHOOK_SECRET is not set.');
		return json({ message: 'Webhook is not configured.' }, { status: 503 });
	}

	const body = await request.text();
	if (body.length > 256 * 1024) return json({ message: 'Too large.' }, { status: 413 });
	if (!verifySignature(body, request.headers.get('stripe-signature'), env.stripeWebhookSecret)) return json({ message: 'Invalid webhook signature.' }, { status: 400 });

	let event: { id?: unknown; type?: unknown; data?: { object?: { id?: unknown } } };
	try {
		event = JSON.parse(body);
	} catch {
		return json({ message: 'Invalid JSON.' }, { status: 400 });
	}

	try {
		return json({ result: await handleWebhook(event) });
	} catch (error) {
		console.warn('[octane-cms] verified Stripe webhook could not be processed', { id: event.id, type: event.type, message: (error as Error).message });
		return json({ message: 'Webhook processing failed.' }, { status: 503 });
	}
};
