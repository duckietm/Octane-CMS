import { fail, type RequestEvent } from '@sveltejs/kit';
import { audit } from '#lib/server/housekeeping/audit.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import { paypalConfigured } from '#lib/server/paypal.ts';
import { hit } from '#lib/server/ratelimit.ts';
import { money } from '#lib/server/shop.ts';
import { stripeConfigured } from '#lib/server/stripe.ts';
import { deletePackage, MAX_PACKAGES, readPackage, savePackage, topupPackages } from '#lib/server/topup.ts';
import type { Actions, PageServerLoad } from './$types';

const plain = (cents: number) => (cents / 100).toFixed(2);

export const load: PageServerLoad = async ({ locals }) => ({
	packages: (await topupPackages()).map((pack) => ({ ...pack, priceText: plain(pack.price), bonusText: pack.bonus ? plain(pack.bonus) : '', priceMoney: money(pack.price, locals.locale), totalMoney: money(pack.price + pack.bonus, locals.locale) })),
	max: MAX_PACKAGES,
	providers: { stripe: stripeConfigured(), paypal: paypalConfigured() }
});

const guard = (event: RequestEvent) => ({
	t: (text: string) => translate(event.locals.locale, text),
	limited: !hit(`hk-topup:${event.locals.user!.id}`, 30, 60_000)
});

export const actions: Actions = {
	save: async (event) => {
		const { t, limited } = guard(event);
		if (limited) return fail(429, { error: t('Too many attempts. Please wait a minute and try again.') });
		const form = await event.request.formData();
		const input = readPackage(form);
		if (typeof input === 'string') return fail(422, { error: t(input) });
		const raw = Number(form.get('id') ?? 0);
		const id = Number.isInteger(raw) && raw > 0 ? raw : null;
		const saved = await savePackage(id, input);
		if (saved === null) return fail(id ? 404 : 422, { error: t(id ? 'Not found' : 'There are as many packages as there can be.') });
		await audit(event, id ? 'topup.package.update' : 'topup.package.create', saved, input);
		return { success: t('The package is saved. Payments already started keep their price and bonus.') };
	},
	delete: async (event) => {
		const { t, limited } = guard(event);
		if (limited) return fail(429, { error: t('Too many attempts. Please wait a minute and try again.') });
		const id = Number((await event.request.formData()).get('id'));
		if (!Number.isInteger(id) || id < 1 || !(await deletePackage(id))) return fail(404, { error: t('Not found') });
		await audit(event, 'topup.package.delete', id);
		return { success: t('The package is deleted.') };
	}
};
