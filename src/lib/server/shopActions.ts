import { fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { translate } from './i18n/translate';
import { hit, hitsOf, ipBucket } from './ratelimit';
import { clientIp } from './auth/login';
import { maxTopUp, paypalConfigured } from './paypal';
import { stripeConfigured } from './stripe';
import { topupPackages } from './topup';
import { money, purchasePackage, redeemVoucher, shopBalance, ShopError } from './shop';

/** The shop's form actions and its wallet data, shared by the Buy and Get prepaid pages. */

const PAYPAL_RESULTS = ['completed', 'pending', 'failed', 'cancelled', 'amount', 'busy', 'unavailable'] as const;

/** The balance (null for a guest) and the PayPal top-up state; `result` is where the player came back from PayPal. */
export const shopWallet = async (event: Pick<RequestEvent, 'locals' | 'url'>) => {
	const result = event.url.searchParams.get('paypal');

	return {
		balance: event.locals.user ? money(await shopBalance(event.locals.user.id), event.locals.locale) : null,
		paypal: { enabled: paypalConfigured(), max: maxTopUp(), result: (PAYPAL_RESULTS as readonly string[]).includes(result ?? '') ? (result as (typeof PAYPAL_RESULTS)[number]) : null },
		/** Whether the top-up page has more to offer than the PayPal amount above: Stripe, or packages with a bonus. */
		moreTopUps: stripeConfigured() || (paypalConfigured() && (await topupPackages(true)).length > 0)
	};
};

const STRIPE_RESULTS = ['completed', 'pending', 'failed', 'cancelled', 'amount', 'busy', 'unavailable'] as const;

/** The top-up page: packages (price and bonus as money), which providers are on, and where the player came back from. */
export const topupPage = async (event: Pick<RequestEvent, 'locals' | 'url'>) => {
	const result = event.url.searchParams.get('stripe');
	const packages = await topupPackages(true);
	const locale = event.locals.locale;

	return {
		...(await shopWallet(event)),
		stripe: { enabled: stripeConfigured(), result: (STRIPE_RESULTS as readonly string[]).includes(result ?? '') ? (result as (typeof STRIPE_RESULTS)[number]) : null },
		packages: packages.map((pack) => ({ id: pack.id, price: money(pack.price, locale), bonus: pack.bonus > 0 ? money(pack.bonus, locale) : null, total: money(pack.price + pack.bonus, locale) }))
	};
};

const translator = (event: RequestEvent) => (text: string, replacements?: Record<string, string | number>) => translate(event.locals.locale, text, replacements);

export const buyAction = async (event: RequestEvent) => {
	const user = event.locals.user ?? redirect(303, '/');
	const t = translator(event);

	if (!hit(`shop:${user.id}`, 10, 60_000)) return fail(429, { error: t('Too many attempts. Please wait a minute and try again.') });

	const form = await event.request.formData();

	try {
		const receipt = await purchasePackage(
			user.id,
			Number(form.get('package_id')) || 0,
			String(form.get('receiver') ?? '').slice(0, 50) || null,
			t('You are being disconnected so your package can be delivered safely. Please wait for the purchase to finish before reconnecting.')
		);

		return {
			success:
				receipt.receiver.toLowerCase() === user.username.toLowerCase()
					? t('You have successfully purchased the package :name', { name: receipt.packageName })
					: t('You have successfully purchased the package :name for :username', { name: receipt.packageName, username: receipt.receiver })
		};
	} catch (failure) {
		if (failure instanceof ShopError) return fail(422, { error: t(failure.message, failure.replacements) });
		throw failure;
	}
};

export const voucherAction = async (event: RequestEvent) => {
	const user = event.locals.user ?? redirect(303, '/');
	const t = translator(event);

	// Per player and per address, and at most 20 wrong codes an hour per player, so codes cannot be guessed.
	if (!hit(`voucher:${user.id}`, 5, 60_000) || !hit(`voucher-ip:${ipBucket(clientIp(event))}`, 10, 60_000) || hitsOf(`voucher-fail:${user.id}`, 3_600_000) >= 20) {
		return fail(429, { error: t('Too many attempts. Please wait a minute and try again.') });
	}

	const code = String((await event.request.formData()).get('code') ?? '').trim().slice(0, 255);

	try {
		const amount = await redeemVoucher(user.id, code, ipBucket(clientIp(event)).slice(0, 64));
		return { success: t('Your balance has been increased by :amount', { amount: money(amount, event.locals.locale) }) };
	} catch (failure) {
		if (failure instanceof ShopError) {
			hit(`voucher-fail:${user.id}`, 20, 3_600_000);
			return fail(422, { error: t(failure.message) });
		}
		throw failure;
	}
};
