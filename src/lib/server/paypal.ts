import { randomUUID } from 'node:crypto';
import { db } from './database';
import { env } from './env';
import { settings } from './settings';

/**
 * PayPal top-ups of the website balance (AtomCMS' PaypalPaymentService), on PayPal's REST API (Orders v2).
 *
 * 1. createTopUp: an order for the amount in SHOP_CURRENCY; the player approves it on paypal.com.
 * 2. The player returns (finishReturn) and the order is captured; or PayPal's webhook says so (handleWebhook,
 *    signature checked by PayPal's verify endpoint).
 * 3. creditCapture adds the captured amount to website_balance exactly once: the transaction row is locked, the amount
 *    and currency must match the order, and one capture id credits one order only. Anything odd is held for review.
 */
const MAX_AMOUNT_DEFAULT = 250;

export type PaypalStatus = 'CREATED' | 'COMPLETED' | 'CANCELLED' | 'VOIDED' | 'REVIEW' | 'REFUNDED';

export class PaypalError extends Error {}

const mode = () => (env.paypalMode === 'live' ? 'live' : 'sandbox');
const credentials = () => (mode() === 'live' ? { id: env.paypalLiveClientId, secret: env.paypalLiveClientSecret } : { id: env.paypalSandboxClientId, secret: env.paypalSandboxClientSecret });
const apiBase = () => env.paypalApiUrl || (mode() === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com');

/** The shop currency's minor units (2 for EUR / USD); PayPal top-ups need a currency with cents, as website_balance is in cents. */
export const minorDigits = (currency = env.shopCurrency): number => {
	try {
		return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
	} catch {
		return -1;
	}
};

export const paypalConfigured = (): boolean => {
	const { id, secret } = credentials();
	return id !== '' && secret !== '' && minorDigits() === 2;
};

export const maxTopUp = (): number => Math.max(1, Math.min(10_000, env.paypalMaxAmount || MAX_AMOUNT_DEFAULT));

/** "12.50" -> 1250; null for anything that is not a plain amount with at most two decimals. */
export const toCents = (value: unknown): number | null => {
	if (typeof value !== 'string' || !/^\d{1,9}(\.\d{1,2})?$/.test(value)) return null;
	const [whole, fraction = ''] = value.split('.');
	return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
};

let token: { value: string; until: number } | null = null;

const accessToken = async (): Promise<string> => {
	if (token && Date.now() < token.until) return token.value;

	const { id, secret } = credentials();
	const response = await fetch(`${apiBase()}/v1/oauth2/token`, {
		method: 'POST',
		headers: { authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`, 'content-type': 'application/x-www-form-urlencoded' },
		body: 'grant_type=client_credentials',
		signal: AbortSignal.timeout(10_000)
	});
	const body = (await response.json().catch(() => null)) as { access_token?: unknown; expires_in?: unknown } | null;

	if (!response.ok || typeof body?.access_token !== 'string') throw new PaypalError(`PayPal refused the credentials (${response.status}).`);

	token = { value: body.access_token, until: Date.now() + Math.max(60, Number(body.expires_in) || 300) * 1000 - 60_000 };
	return token.value;
};

const api = async (method: 'GET' | 'POST', path: string, body?: unknown, requestId?: string): Promise<Record<string, unknown>> => {
	const response = await fetch(`${apiBase()}${path}`, {
		method,
		headers: {
			authorization: `Bearer ${await accessToken()}`,
			'content-type': 'application/json',
			prefer: 'return=representation',
			...(requestId ? { 'paypal-request-id': requestId } : {})
		},
		body: body === undefined ? undefined : JSON.stringify(body),
		signal: AbortSignal.timeout(15_000)
	});
	const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;

	// An order captured before answers 422 ORDER_ALREADY_CAPTURED; the caller looks the order up instead.
	if (!response.ok && !(response.status === 422 && JSON.stringify(data).includes('ORDER_ALREADY_CAPTURED'))) throw new PaypalError(`PayPal ${method} ${path} failed (${response.status}).`);

	return data ?? {};
};

/** The approve link, only when it really points at paypal.com over https. */
export const approvalUrl = (links: unknown): string | null => {
	if (!Array.isArray(links)) return null;

	for (const link of links as { rel?: unknown; href?: unknown }[]) {
		if (link?.rel !== 'approve' && link?.rel !== 'payer-action') continue;
		if (typeof link.href !== 'string') continue;
		try {
			const url = new URL(link.href);
			if (url.protocol === 'https:' && (url.hostname === 'paypal.com' || url.hostname.endsWith('.paypal.com'))) return url.href;
		} catch {
			// not a URL
		}
	}

	return null;
};

/** Creates the order and its transaction row; returns where to send the player. */
export const createTopUp = async (userId: number, amount: number, pack: { id: number; price: number; bonus: number } | null = null): Promise<string> => {
	if (!paypalConfigured()) throw new PaypalError('PayPal is not configured.');
	// A free amount is whole units up to PAYPAL_MAX_AMOUNT; a package carries its own price (cents) and bonus.
	if (!pack && (!Number.isInteger(amount) || amount < 1 || amount > maxTopUp())) throw new PaypalError('Invalid amount.');
	const cents = pack ? pack.price : amount * 100;

	const currency = env.shopCurrency;
	const order = await api(
		'POST',
		'/v2/checkout/orders',
		{
			intent: 'CAPTURE',
			purchase_units: [{ amount: { currency_code: currency, value: (cents / 100).toFixed(2) }, custom_id: String(userId) }],
			application_context: {
				brand_name: ((await settings()).get('hotel_name') ?? 'Hotel').slice(0, 127),
				shipping_preference: 'NO_SHIPPING',
				user_action: 'PAY_NOW',
				return_url: `${env.origin}/paypal/return`,
				cancel_url: `${env.origin}/paypal/cancel`
			}
		},
		randomUUID()
	);
	const orderId = order.id;
	const url = approvalUrl(order.links);

	if (typeof orderId !== 'string' || !/^[A-Za-z0-9-]{1,64}$/.test(orderId) || !url) throw new PaypalError('PayPal answered without an order to approve.');

	const stamp = new Date();
	await db()
		.insertInto('website_paypal_transactions')
		.values({ user_id: userId, transaction_id: orderId, status: 'CREATED', amount: cents, bonus: pack?.bonus ?? 0, package_id: pack?.id ?? null, currency, created_at: stamp, updated_at: stamp })
		.execute();

	return url;
};

export type CreditOutcome = 'credited' | 'missing' | 'review';

const hold = (orderId: string, reason: string) =>
	db().updateTable('website_paypal_transactions').set({ status: 'REVIEW', description: reason, updated_at: new Date() }).where('transaction_id', '=', orderId).where('credited_at', 'is', null).execute();

/** Adds a completed capture to the player's balance, once. */
export const creditCapture = async (orderId: string, capture: unknown): Promise<CreditOutcome> => {
	const payload = capture as { id?: unknown; status?: unknown; amount?: { value?: unknown; currency_code?: unknown } } | null;
	const captureId = payload?.id;
	const cents = toCents(payload?.amount?.value);
	const currency = payload?.amount?.currency_code;

	if (typeof captureId !== 'string' || !/^[A-Za-z0-9-]{1,64}$/.test(captureId) || payload?.status !== 'COMPLETED' || cents === null || typeof currency !== 'string') {
		await hold(orderId, 'PayPal sent capture data that could not be read.');
		return 'review';
	}

	return db()
		.transaction()
		.execute(async (trx) => {
			const row = await trx.selectFrom('website_paypal_transactions').selectAll().where('transaction_id', '=', orderId).forUpdate().executeTakeFirst();

			if (!row) return 'missing' as const;
			if (row.credited_at !== null) return row.capture_id === captureId ? ('credited' as const) : ('review' as const);

			const review = async (reason: string) => {
				await trx.updateTable('website_paypal_transactions').set({ status: 'REVIEW', description: reason, updated_at: new Date() }).where('id', '=', row.id).execute();
				console.error(`[octane-cms] PayPal order ${orderId} needs a manual review: ${reason}`);
				return 'review' as const;
			};

			if (row.amount !== cents || row.currency !== currency) return review('Captured amount or currency did not match the order.');
			if (await trx.selectFrom('website_paypal_transactions').select('id').where('capture_id', '=', captureId).where('id', '<>', row.id).executeTakeFirst()) {
				return review('Capture ID was already assigned to another order.');
			}

			const user = await trx.selectFrom('users').select('id').where('id', '=', row.user_id).forUpdate().executeTakeFirst();
			if (!user) return review('The transaction owner no longer exists.');

			await trx.updateTable('users').set((eb) => ({ website_balance: eb('website_balance', '+', cents + row.bonus) })).where('id', '=', user.id).execute();
			await trx.updateTable('website_paypal_transactions').set({ capture_id: captureId, status: 'COMPLETED', description: null, credited_at: new Date(), updated_at: new Date() }).where('id', '=', row.id).execute();

			return 'credited' as const;
		});
};

/** Credits the order when its answer holds a completed capture. */
const applyOrder = async (orderId: string, order: Record<string, unknown>): Promise<CreditOutcome | null> => {
	if (order.id !== undefined && order.id !== orderId) throw new PaypalError('PayPal answered for another order.');

	const units = order.purchase_units as { payments?: { captures?: unknown[] } }[] | undefined;
	const completed = units?.[0]?.payments?.captures?.find((capture) => (capture as { status?: unknown })?.status === 'COMPLETED');

	return completed ? creditCapture(orderId, completed) : null;
};

/** Captures an approved order (idempotent per order) and credits it; true when the balance has it. */
export const captureOrder = async (orderId: string): Promise<boolean> => {
	const row = await db().selectFrom('website_paypal_transactions').select(['credited_at', 'status']).where('transaction_id', '=', orderId).executeTakeFirst();

	if (!row) return false;
	if (row.credited_at !== null) return true;

	const captured = await api('POST', `/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {}, `capture-${orderId}`);
	const outcome = (await applyOrder(orderId, captured)) ?? (await applyOrder(orderId, await api('GET', `/v2/checkout/orders/${encodeURIComponent(orderId)}`)));

	return outcome === 'credited';
};

export type ReturnResult = 'completed' | 'pending' | 'failed';

/** The player came back from PayPal with ?token=<order id>; only their own orders are captured. */
export const finishReturn = async (userId: number, orderId: string): Promise<ReturnResult> => {
	const row = await db().selectFrom('website_paypal_transactions').select(['credited_at']).where('transaction_id', '=', orderId.slice(0, 64)).where('user_id', '=', userId).executeTakeFirst();

	if (!row) return 'failed';
	if (row.credited_at !== null) return 'completed';

	try {
		return (await captureOrder(orderId)) ? 'completed' : 'pending';
	} catch (error) {
		console.warn('[octane-cms] PayPal capture on return failed', { orderId, message: (error as Error).message });
		return 'pending';
	}
};

export const cancelTopUp = async (userId: number, orderId: string): Promise<void> => {
	await db()
		.updateTable('website_paypal_transactions')
		.set({ status: 'CANCELLED', description: 'The user cancelled the transaction.', updated_at: new Date() })
		.where('transaction_id', '=', orderId.slice(0, 64))
		.where('user_id', '=', userId)
		.where('credited_at', 'is', null)
		.where('status', '=', 'CREATED')
		.execute();
};

const WEBHOOK_HEADERS = ['paypal-auth-algo', 'paypal-cert-url', 'paypal-transmission-id', 'paypal-transmission-sig', 'paypal-transmission-time'] as const;

/** Asks PayPal whether a webhook delivery is genuine (POST /v1/notifications/verify-webhook-signature). */
export const verifyWebhook = async (headers: Headers, event: unknown): Promise<boolean> => {
	const values = WEBHOOK_HEADERS.map((name) => headers.get(name));

	if (values.some((value) => !value)) return false;

	const [authAlgo, certUrl, transmissionId, transmissionSig, transmissionTime] = values as string[];
	const answer = await api('POST', '/v1/notifications/verify-webhook-signature', {
		auth_algo: authAlgo,
		cert_url: certUrl,
		transmission_id: transmissionId,
		transmission_sig: transmissionSig,
		transmission_time: transmissionTime,
		webhook_id: env.paypalWebhookId,
		webhook_event: event
	});

	return answer.verification_status === 'SUCCESS';
};

/** A verified webhook: an approved order is captured, a completed capture is credited. */
export const handleWebhook = async (event: Record<string, unknown>): Promise<void> => {
	const type = event.event_type;
	const resource = event.resource as Record<string, unknown> | undefined;

	if (typeof type !== 'string' || typeof resource !== 'object' || resource === null) throw new PaypalError('Unreadable webhook.');

	if (type === 'CHECKOUT.ORDER.APPROVED' && typeof resource.id === 'string') {
		await captureOrder(resource.id);
		return;
	}

	if (type === 'PAYMENT.CAPTURE.COMPLETED') {
		const orderId = (resource.supplementary_data as { related_ids?: { order_id?: unknown } } | undefined)?.related_ids?.order_id;
		if (typeof orderId === 'string' && orderId !== '') await creditCapture(orderId, resource);
		return;
	}

	// Money that went back to the buyer (a refund, or a chargeback PayPal reversed) is taken back from the balance.
	if (type === 'PAYMENT.CAPTURE.REVERSED' || type === 'PAYMENT.CAPTURE.REFUNDED') {
		const captureId = type === 'PAYMENT.CAPTURE.REVERSED' ? resource.id : captureOfRefund(resource);
		if (typeof captureId !== 'string' || !/^[A-Za-z0-9-]{1,64}$/.test(captureId)) return;
		if (type === 'PAYMENT.CAPTURE.REFUNDED' && (await holdPartRefund(captureId, refundedCents(resource)))) return;
		await takeBack(captureId, type === 'PAYMENT.CAPTURE.REVERSED' ? 'reversed' : 'refunded');
	}
};

/** What has been refunded of a capture in all, in cents (a second refund of a part counts the first), or null when PayPal does not say. */
export const refundedCents = (refund: Record<string, unknown>): number | null => {
	const breakdown = refund.seller_payable_breakdown as { total_refunded_amount?: { value?: unknown } } | undefined;
	return toCents(breakdown?.total_refunded_amount?.value) ?? toCents((refund.amount as { value?: unknown } | undefined)?.value);
};

/**
 * A refund of only a part of a top-up: how much balance that is worth is staff's call, so the payment is held for
 * them (as with Stripe) and nothing is taken. False when it was not a part.
 */
const holdPartRefund = async (captureId: string, refunded: number | null): Promise<boolean> => {
	const row = await db().selectFrom('website_paypal_transactions').select(['id', 'amount', 'status']).where('capture_id', '=', captureId).executeTakeFirst();
	if (!row || refunded === null || refunded >= row.amount) return false;
	if (row.status !== 'COMPLETED' && row.status !== 'REVIEW') return true;
	await db()
		.updateTable('website_paypal_transactions')
		.set({ status: 'REVIEW', description: `Partly refunded at PayPal: ${refunded} of ${row.amount} cents. Adjust the balance by hand.`, updated_at: new Date() })
		.where('id', '=', row.id)
		.where('status', '=', row.status)
		.execute();
	return true;
};

/** The capture a refund belongs to: its "up" link (.../v2/payments/captures/<id>). */
const captureOfRefund = (refund: Record<string, unknown>): string | null => {
	const links = Array.isArray(refund.links) ? (refund.links as { rel?: unknown; href?: unknown }[]) : [];
	const up = links.find((link) => link?.rel === 'up' && typeof link.href === 'string');
	return (typeof up?.href === 'string' && /\/captures\/([A-Za-z0-9-]{1,64})(?:$|[/?])/.exec(up.href)?.[1]) || null;
};

/**
 * Takes a refunded or reversed top-up back from the player's balance, once (the balance may go below 0: then the
 * player cannot buy until it is topped up again), and marks it for staff.
 */
const takeBack = async (captureId: string, how: 'refunded' | 'reversed'): Promise<void> => {
	await db()
		.transaction()
		.execute(async (trx) => {
			const row = await trx.selectFrom('website_paypal_transactions').selectAll().where('capture_id', '=', captureId).forUpdate().executeTakeFirst();
			if (!row || row.credited_at === null || row.status === 'REFUNDED') return;

			const total = row.amount + row.bonus;
			await trx.updateTable('users').set((eb) => ({ website_balance: eb('website_balance', '-', total) })).where('id', '=', row.user_id).execute();
			await trx
				.updateTable('website_paypal_transactions')
				.set({ status: 'REFUNDED', description: `The payment was ${how} at PayPal; ${total} cents were taken back from the balance.`, updated_at: new Date() })
				.where('id', '=', row.id)
				.execute();
			console.warn(`[octane-cms] PayPal capture ${captureId} was ${how}: ${total} cents taken back from user ${row.user_id}.`);
		});
};

/** Staff: look an open order up at PayPal again (credits it if it was paid). */
export const reconcile = async (orderId: string): Promise<boolean> => {
	const order = await api('GET', `/v2/checkout/orders/${encodeURIComponent(orderId)}`);

	if ((await applyOrder(orderId, order)) === 'credited') return true;
	if (order.status === 'APPROVED') return captureOrder(orderId);
	if (order.status === 'VOIDED') {
		await db().updateTable('website_paypal_transactions').set({ status: 'VOIDED', updated_at: new Date() }).where('transaction_id', '=', orderId).where('credited_at', 'is', null).execute();
	}

	return false;
};

export const transactionPage = async (status: PaypalStatus | 'all', page: number, perPage = 50) => {
	let query = db().selectFrom('website_paypal_transactions as t').leftJoin('users as u', 'u.id', 't.user_id');

	if (status !== 'all') query = query.where('t.status', '=', status);

	const total = Number((await query.select((eb) => eb.fn.countAll<number>().as('n')).executeTakeFirst())?.n ?? 0);
	const rows = await query
		.select(['t.id', 't.transaction_id', 't.capture_id', 'u.username', 't.user_id', 't.status', 't.description', 't.amount', 't.currency', 't.created_at', 't.credited_at'])
		.orderBy('t.id', 'desc')
		.limit(perPage)
		.offset((page - 1) * perPage)
		.execute();

	return { rows, page, pages: Math.max(1, Math.ceil(total / perPage)) };
};
