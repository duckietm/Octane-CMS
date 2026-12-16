import { fail } from '@sveltejs/kit';
import { audit } from '#lib/server/housekeeping/audit.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import { money } from '#lib/server/shop.ts';
import { paymentPage, reconcile, stripeConfigured, stripeMode, type StripeStatus } from '#lib/server/stripe.ts';
import type { Actions, PageServerLoad } from './$types';

const STATUSES = ['all', 'CREATED', 'PENDING', 'COMPLETED', 'REVIEW', 'FAILED', 'EXPIRED', 'REFUNDED'] as const;

export const load: PageServerLoad = async ({ url, locals }) => {
	const requested = url.searchParams.get('status') ?? 'all';
	const status = (STATUSES as readonly string[]).includes(requested) ? (requested as StripeStatus | 'all') : 'all';
	const page = Math.max(1, Math.min(10_000, Number.parseInt(url.searchParams.get('page') ?? '1', 10) || 1));
	const result = await paymentPage(status, page);

	return {
		status,
		statuses: [...STATUSES],
		configured: stripeConfigured(),
		mode: stripeMode(),
		...result,
		rows: result.rows.map((row) => ({
			...row,
			money: money(row.amount, locals.locale),
			bonusMoney: row.bonus > 0 ? money(row.bonus, locals.locale) : null,
			created_at: row.created_at?.toISOString() ?? null,
			credited_at: row.credited_at?.toISOString() ?? null
		}))
	};
};

export const actions: Actions = {
	reconcile: async (event) => {
		const session = String((await event.request.formData()).get('session') ?? '');
		const t = (text: string) => translate(event.locals.locale, text);

		if (!/^[A-Za-z0-9_]{1,255}$/.test(session)) return fail(422, { error: t('Not found') });

		try {
			const outcome = await reconcile(session);
			await audit(event, 'stripe.reconcile', session.slice(0, 64), { outcome });
			const text: Record<string, string> = {
				credited: 'The payment was found and the balance has it.',
				pending: 'Stripe is still confirming this payment.',
				failed: 'The payment failed at Stripe.',
				expired: 'The checkout expired without a payment.',
				review: 'Something did not match: the payment is held for review.',
				missing: 'Not found'
			};
			return { success: t(text[outcome]) };
		} catch (error) {
			return fail(502, { error: `${t('Stripe could not be reached.')} ${(error as Error).message}` });
		}
	}
};
