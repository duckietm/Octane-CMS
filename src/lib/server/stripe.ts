import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { db } from './database';
import { env } from './env';
import { minorDigits } from './paypal';
import { settings } from './settings';

/**
 * Stripe top-ups of the website balance, with Stripe Checkout over `fetch` (no SDK): Stripe hosts the payment page
 * (cards, Apple Pay, Google Pay, SEPA, iDEAL… whatever the Stripe account turns on), so no card number reaches the
 * hotel.
 *
 * 1. createTopUp: a Checkout Session for an amount the server decides (a package, or a free amount) and its row in
 *    octane_cms_stripe_payments.
 * 2. The player returns (finishReturn) or Stripe's webhook arrives (handleWebhook, signature checked with
 *    STRIPE_WEBHOOK_SECRET); both read the session back from Stripe with the hotel's key, so only its id is trusted.
 * 3. settleSession credits amount + bonus to website_balance exactly once: the row is locked, the amount, currency and
 *    reference must match, and one payment intent credits one row only. Anything odd is held for review.
 * 4. A refund or a dispute takes the credit back; a partial refund is held for staff.
 *
 * STRIPE_MODE says which keys are expected: in live mode a test key is refused, in test mode a live one, so a
 * misconfigured hotel can neither hand out balance for test payments nor take real money while testing.
 */

export type StripeStatus = 'CREATED' | 'PENDING' | 'COMPLETED' | 'FAILED' | 'EXPIRED' | 'REVIEW' | 'REFUNDED';
export class StripeError extends Error {}

const API = 'https://api.stripe.com';
/** Stripe's API, or a stand-in (STRIPE_API_URL) for local tests: honoured in test mode only. */
const apiBase = () => (stripeMode() === 'test' && env.stripeApiUrl) || API;
const ID = /^[A-Za-z0-9_]{1,255}$/;

export const stripeMode = (): 'test' | 'live' => (env.stripeMode === 'live' ? 'live' : 'test');

/** The secret key when it fits the mode (sk_/rk_ test keys in test mode, live keys in live mode), else null. */
export const stripeKey = (key = env.stripeSecretKey, mode = stripeMode()): string | null => {
	const match = /^(sk|rk)_(test|live)_[A-Za-z0-9]{10,}$/.exec(key);
	return match && match[2] === mode ? key : null;
};

export const stripeConfigured = (): boolean => stripeKey() !== null && minorDigits() === 2;

type Fetch = typeof fetch;

const call = async (method: 'GET' | 'POST', path: string, form?: URLSearchParams, idempotencyKey?: string, fetcher: Fetch = fetch): Promise<Record<string, unknown>> => {
	const key = stripeKey();
	if (!key) throw new StripeError('Stripe is not configured.');
	const response = await fetcher(`${apiBase()}${path}`, {
		method,
		headers: { authorization: `Bearer ${key}`, 'content-type': 'application/x-www-form-urlencoded', ...(idempotencyKey ? { 'idempotency-key': idempotencyKey } : {}) },
		body: form,
		signal: AbortSignal.timeout(15_000)
	});
	const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
	if (!response.ok || !body) throw new StripeError(`Stripe ${method} ${path.split('/').slice(0, 3).join('/')} failed (${response.status}).`);
	return body;
};

/** The checkout page, only when it really is on checkout.stripe.com over https. */
export const checkoutUrl = (value: unknown): string | null => {
	if (typeof value !== 'string') return null;
	try {
		const url = new URL(value);
		return url.protocol === 'https:' && url.hostname === 'checkout.stripe.com' ? url.href : null;
	} catch {
		return null;
	}
};

/** Starts a payment of `amount` cents (plus `bonus` cents of balance on top); returns where to send the player. */
export const createTopUp = async (userId: number, amount: number, bonus = 0, packageId: number | null = null, fetcher: Fetch = fetch): Promise<string> => {
	if (!stripeConfigured()) throw new StripeError('Stripe is not configured.');
	if (!Number.isInteger(amount) || amount < 50 || !Number.isInteger(bonus) || bonus < 0) throw new StripeError('Invalid amount.');

	const currency = env.shopCurrency;
	const stamp = new Date();
	// The row comes first: its id is the reference Stripe carries back, and checked against the session later.
	const reference = randomUUID();
	const rowId = Number(
		(
			await db()
				.insertInto('octane_cms_stripe_payments')
				.values({ user_id: userId, reference, session_id: null, package_id: packageId, amount, bonus, currency, status: 'CREATED', created_at: stamp, updated_at: stamp })
				.executeTakeFirst()
		).insertId
	);
	const hotel = ((await settings()).get('hotel_name') ?? 'Hotel').slice(0, 100);
	const form = new URLSearchParams({
		mode: 'payment',
		client_reference_id: reference,
		'metadata[reference]': reference,
		'payment_intent_data[metadata][reference]': reference,
		'line_items[0][quantity]': '1',
		'line_items[0][price_data][currency]': currency.toLowerCase(),
		'line_items[0][price_data][unit_amount]': String(amount),
		'line_items[0][price_data][product_data][name]': `${hotel} balance`.slice(0, 250),
		// Stripe puts the session id where the placeholder is.
		success_url: `${env.origin}/stripe/return?session={CHECKOUT_SESSION_ID}`,
		cancel_url: `${env.origin}/stripe/cancel?ref=${reference}`
	});

	try {
		const session = await call('POST', '/v1/checkout/sessions', form, `topup-${reference}`, fetcher);
		const url = checkoutUrl(session.url);
		if (typeof session.id !== 'string' || !ID.test(session.id) || !url) throw new StripeError('Stripe answered without a checkout page.');
		await db().updateTable('octane_cms_stripe_payments').set({ session_id: session.id, updated_at: new Date() }).where('id', '=', rowId).execute();
		return url;
	} catch (error) {
		await db().updateTable('octane_cms_stripe_payments').set({ status: 'FAILED', description: 'Stripe did not open a checkout page.', updated_at: new Date() }).where('id', '=', rowId).execute();
		throw error;
	}
};

export interface StripeSession {
	id: string;
	/** paid, unpaid (an async method still on its way), no_payment_required */
	paymentStatus: string;
	/** open, complete, expired */
	status: string;
	reference: string | null;
	amount: number | null;
	currency: string | null;
	paymentIntent: string | null;
}

export const readSession = (json: Record<string, unknown>, fallbackId: string): StripeSession => {
	const intent = json.payment_intent as string | { id?: unknown } | null | undefined;
	return {
		id: typeof json.id === 'string' ? json.id : fallbackId,
		paymentStatus: String(json.payment_status ?? ''),
		status: String(json.status ?? ''),
		reference: typeof json.client_reference_id === 'string' ? json.client_reference_id : null,
		amount: typeof json.amount_total === 'number' ? json.amount_total : null,
		currency: typeof json.currency === 'string' ? json.currency.toUpperCase() : null,
		paymentIntent: typeof intent === 'string' ? intent : typeof intent?.id === 'string' ? intent.id : null
	};
};

export const retrieveSession = async (sessionId: string, fetcher: Fetch = fetch): Promise<StripeSession> =>
	readSession(await call('GET', `/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, undefined, undefined, fetcher), sessionId);

export type SettleOutcome = 'credited' | 'pending' | 'failed' | 'expired' | 'missing' | 'review';

/**
 * What a session read back from Stripe means for its row (pure, for tests): credit it, wait, close it, or hold it for
 * a person because something does not match.
 */
export const judgeSession = (
	row: { reference: string; amount: number; currency: string; credited: boolean; paymentIntent: string | null },
	session: StripeSession,
	asyncFailed = false
): { action: 'credit' | 'already' | 'wait' | 'fail' | 'expire' } | { action: 'review'; reason: string } => {
	if (session.reference !== row.reference) return { action: 'review', reason: 'The Stripe session belongs to another payment.' };
	if (row.credited) return session.paymentIntent === row.paymentIntent ? { action: 'already' } : { action: 'review', reason: 'A credited payment was reported with another payment intent.' };
	if (asyncFailed) return { action: 'fail' };
	if (session.status === 'expired') return { action: 'expire' };
	if (session.paymentStatus !== 'paid') return { action: 'wait' };
	if (session.amount !== row.amount || session.currency !== row.currency) return { action: 'review', reason: 'The paid amount or currency did not match the payment.' };
	if (!session.paymentIntent || !ID.test(session.paymentIntent)) return { action: 'review', reason: 'Stripe reported a paid session without a payment intent.' };
	return { action: 'credit' };
};

/** Reads the session back from Stripe and settles its row, once. */
export const settleSession = async (sessionId: string, asyncFailed = false, fetcher: Fetch = fetch): Promise<SettleOutcome> => {
	if (!ID.test(sessionId)) return 'missing';
	const session = await retrieveSession(sessionId, fetcher);

	return db()
		.transaction()
		.execute(async (trx) => {
			const row = await trx.selectFrom('octane_cms_stripe_payments').selectAll().where('session_id', '=', sessionId).forUpdate().executeTakeFirst();
			if (!row) return 'missing' as const;
			const set = (status: StripeStatus, description: string | null) => trx.updateTable('octane_cms_stripe_payments').set({ status, description, updated_at: new Date() }).where('id', '=', row.id).execute();

			const verdict = judgeSession({ reference: row.reference, amount: row.amount, currency: row.currency, credited: row.credited_at !== null, paymentIntent: row.payment_intent }, session, asyncFailed);
			switch (verdict.action) {
				case 'already':
					return 'credited' as const;
				case 'wait':
					if (row.status === 'CREATED') await set('PENDING', 'Stripe is still confirming the payment.');
					return 'pending' as const;
				case 'fail':
					await set('FAILED', 'The payment method failed at Stripe.');
					return 'failed' as const;
				case 'expire':
					await set('EXPIRED', 'The checkout expired without a payment.');
					return 'expired' as const;
				case 'review':
					await set('REVIEW', verdict.reason);
					console.error(`[octane-cms] Stripe payment ${row.id} needs a manual review: ${verdict.reason}`);
					return 'review' as const;
			}

			if (await trx.selectFrom('octane_cms_stripe_payments').select('id').where('payment_intent', '=', session.paymentIntent).where('id', '<>', row.id).executeTakeFirst()) {
				await set('REVIEW', 'The payment intent was already assigned to another payment.');
				return 'review' as const;
			}
			const user = await trx.selectFrom('users').select('id').where('id', '=', row.user_id).forUpdate().executeTakeFirst();
			if (!user) {
				await set('REVIEW', 'The payment owner no longer exists.');
				return 'review' as const;
			}

			await trx
				.updateTable('users')
				.set((eb) => ({ website_balance: eb('website_balance', '+', row.amount + row.bonus) }))
				.where('id', '=', user.id)
				.execute();
			await trx.updateTable('octane_cms_stripe_payments').set({ payment_intent: session.paymentIntent, status: 'COMPLETED', description: null, credited_at: new Date(), updated_at: new Date() }).where('id', '=', row.id).execute();
			return 'credited' as const;
		});
};

export type ReturnResult = 'completed' | 'pending' | 'failed';

/** The player came back from Stripe with ?session=<id>; only their own payments are looked at. */
export const finishReturn = async (userId: number, sessionId: string): Promise<ReturnResult> => {
	const row = await db().selectFrom('octane_cms_stripe_payments').select(['credited_at']).where('session_id', '=', sessionId.slice(0, 255)).where('user_id', '=', userId).executeTakeFirst();
	if (!row) return 'failed';
	if (row.credited_at !== null) return 'completed';
	try {
		const outcome = await settleSession(sessionId);
		return outcome === 'credited' ? 'completed' : outcome === 'pending' || outcome === 'review' ? 'pending' : 'failed';
	} catch (error) {
		console.warn('[octane-cms] Stripe check on return failed', { message: (error as Error).message });
		return 'pending';
	}
};

export const cancelTopUp = async (userId: number, reference: string): Promise<void> => {
	await db()
		.updateTable('octane_cms_stripe_payments')
		.set({ status: 'EXPIRED', description: 'The player left the checkout.', updated_at: new Date() })
		.where('reference', '=', reference.slice(0, 36))
		.where('user_id', '=', userId)
		.where('credited_at', 'is', null)
		.where('status', '=', 'CREATED')
		.execute();
};

/**
 * Checks a webhook's Stripe-Signature (t=…,v1=…): an HMAC-SHA256 of "t.body" with the endpoint's secret, made at most
 * `toleranceSec` ago. The body must be the exact bytes Stripe sent.
 */
export const verifySignature = (payload: string, header: string | null, secret: string, nowSec = Math.floor(Date.now() / 1000), toleranceSec = 300): boolean => {
	if (!header || !secret) return false;
	const parts = header.split(',').map((part) => part.trim().split('='));
	const timestamp = Number(parts.find(([key]) => key === 't')?.[1]);
	const signatures = parts.filter(([key]) => key === 'v1').map(([, value]) => value ?? '');
	if (!Number.isInteger(timestamp) || signatures.length === 0 || Math.abs(nowSec - timestamp) > toleranceSec) return false;
	const expected = createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest();
	return signatures.some((signature) => {
		const given = Buffer.from(signature, 'hex');
		return given.length === expected.length && timingSafeEqual(given, expected);
	});
};

/**
 * Takes a refunded or disputed payment back from the player's balance, once (the balance may go below 0: then the
 * player cannot buy until it is topped up again), and marks it for staff.
 */
const takeBack = async (paymentIntent: string, how: string): Promise<void> => {
	await db()
		.transaction()
		.execute(async (trx) => {
			const row = await trx.selectFrom('octane_cms_stripe_payments').selectAll().where('payment_intent', '=', paymentIntent).forUpdate().executeTakeFirst();
			if (!row || row.credited_at === null || row.status === 'REFUNDED') return;
			const total = row.amount + row.bonus;
			await trx.updateTable('users').set((eb) => ({ website_balance: eb('website_balance', '-', total) })).where('id', '=', row.user_id).execute();
			await trx
				.updateTable('octane_cms_stripe_payments')
				.set({ status: 'REFUNDED', description: `The payment was ${how} at Stripe; ${total} cents were taken back from the balance.`, updated_at: new Date() })
				.where('id', '=', row.id)
				.execute();
			console.warn(`[octane-cms] Stripe payment ${row.id} was ${how}: ${total} cents taken back from user ${row.user_id}.`);
		});
};

const holdIntent = (paymentIntent: string, reason: string) =>
	db().updateTable('octane_cms_stripe_payments').set({ status: 'REVIEW', description: reason, updated_at: new Date() }).where('payment_intent', '=', paymentIntent).where('status', '=', 'COMPLETED').execute();

/** The events the webhook endpoint at Stripe should send. */
export const STRIPE_EVENTS = ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed', 'checkout.session.expired', 'charge.refunded', 'charge.dispute.created'] as const;

/**
 * A verified webhook. Only ids are taken from the event: what happened is read back from Stripe with the hotel's own
 * key, so a replayed or altered event changes nothing it should not.
 */
export const handleWebhook = async (event: { type?: unknown; data?: { object?: { id?: unknown } } }, fetcher: Fetch = fetch): Promise<string> => {
	const type = String(event.type ?? '');
	const id = event.data?.object?.id;
	if (typeof id !== 'string' || !ID.test(id)) return 'ignored';

	if (type.startsWith('checkout.session.')) return settleSession(id, type === 'checkout.session.async_payment_failed', fetcher);

	if (type === 'charge.refunded') {
		const charge = await call('GET', `/v1/charges/${encodeURIComponent(id)}`, undefined, undefined, fetcher);
		const intent = typeof charge.payment_intent === 'string' ? charge.payment_intent : null;
		if (!intent) return 'missing';
		if (charge.refunded === true) await takeBack(intent, 'refunded');
		// Part of it: how much balance that is worth is staff's call.
		else await holdIntent(intent, `Partly refunded at Stripe: ${Number(charge.amount_refunded ?? 0)} of ${Number(charge.amount ?? 0)} cents. Adjust the balance by hand.`);
		return 'refund';
	}

	if (type === 'charge.dispute.created') {
		const dispute = await call('GET', `/v1/disputes/${encodeURIComponent(id)}`, undefined, undefined, fetcher);
		if (typeof dispute.payment_intent !== 'string') return 'missing';
		await takeBack(dispute.payment_intent, 'disputed');
		return 'dispute';
	}

	return 'ignored';
};

/** Staff: read an open payment back from Stripe (credits it if it was paid). */
export const reconcile = async (sessionId: string): Promise<SettleOutcome> => settleSession(sessionId);

export const paymentPage = async (status: StripeStatus | 'all', page: number, perPage = 50) => {
	let query = db().selectFrom('octane_cms_stripe_payments as p').leftJoin('users as u', 'u.id', 'p.user_id');
	if (status !== 'all') query = query.where('p.status', '=', status);
	const total = Number((await query.select((eb) => eb.fn.countAll<number>().as('n')).executeTakeFirst())?.n ?? 0);
	const rows = await query
		.select(['p.id', 'p.session_id', 'p.payment_intent', 'u.username', 'p.user_id', 'p.status', 'p.description', 'p.amount', 'p.bonus', 'p.currency', 'p.created_at', 'p.credited_at'])
		.orderBy('p.id', 'desc')
		.limit(perPage)
		.offset((page - 1) * perPage)
		.execute();
	return { rows, page, pages: Math.max(1, Math.ceil(total / perPage)) };
};
