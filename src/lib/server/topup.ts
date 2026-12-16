import { db } from './database';

/**
 * Top-up packages: fixed amounts of real money a player can pay (with Stripe or PayPal) to fill their website balance,
 * each with an optional bonus on top, set by staff in Housekeeping → Shop → Top-up packages. Prices and bonuses are
 * cents of SHOP_CURRENCY, like the balance. A payment copies its package's price and bonus when it starts, so changing
 * or deleting a package later changes no payment.
 */

/** Below this, the providers' fees would eat the payment. */
export const MIN_PRICE = 50;
export const MAX_PRICE = 100_000_00;
export const MAX_PACKAGES = 24;

export interface TopupPackage {
	id: number;
	price: number;
	bonus: number;
	position: number;
	active: boolean;
}

const toPackage = (row: { id: number; price: number; bonus: number; position: number; active: number }): TopupPackage => ({
	id: Number(row.id),
	price: Number(row.price),
	bonus: Number(row.bonus),
	position: Number(row.position),
	active: Number(row.active) === 1
});

export const topupPackages = async (activeOnly = false): Promise<TopupPackage[]> => {
	let query = db().selectFrom('octane_cms_topup_packages').select(['id', 'price', 'bonus', 'position', 'active']);
	if (activeOnly) query = query.where('active', '=', 1);
	return (await query.orderBy('position').orderBy('price').orderBy('id').limit(MAX_PACKAGES * 2).execute()).map(toPackage);
};

/** An active package, or null: what a payment is started for. */
export const activePackage = async (id: number): Promise<TopupPackage | null> => {
	if (!Number.isInteger(id) || id < 1) return null;
	const row = await db().selectFrom('octane_cms_topup_packages').select(['id', 'price', 'bonus', 'position', 'active']).where('id', '=', id).where('active', '=', 1).executeTakeFirst();
	return row ? toPackage(row) : null;
};

/** "4.99" or "4,99" -> 499; null for anything else. */
export const parseMoney = (value: string): number | null => {
	const match = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(value.trim());
	return match ? Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')) : null;
};

export type PackageInput = Omit<TopupPackage, 'id'>;

/** Checks a package form; the package, or what is wrong with it (a text for staff). */
export const readPackage = (form: FormData): PackageInput | string => {
	const price = parseMoney(String(form.get('price') ?? ''));
	const bonusRaw = String(form.get('bonus') ?? '').trim();
	const bonus = bonusRaw === '' ? 0 : parseMoney(bonusRaw);
	const position = Number(form.get('position') ?? 0);
	if (price === null || price < MIN_PRICE || price > MAX_PRICE) return 'A price is from 0.50 to 100000, with at most two decimals.';
	if (bonus === null || bonus > price * 10) return 'A bonus is an amount with at most two decimals, at most ten times the price.';
	if (!Number.isInteger(position) || position < 0 || position > 10_000) return 'The order is a whole number from 0 to 10000.';
	return { price, bonus, position, active: ['on', '1', 'true'].includes(String(form.get('active') ?? '')) };
};

export const savePackage = async (id: number | null, input: PackageInput): Promise<number | null> => {
	const values = { price: input.price, bonus: input.bonus, position: input.position, active: input.active ? 1 : 0, updated_at: new Date() };
	if (id === null) {
		const count = Number((await db().selectFrom('octane_cms_topup_packages').select((eb) => eb.fn.countAll<number>().as('n')).executeTakeFirst())?.n ?? 0);
		if (count >= MAX_PACKAGES) return null;
		return Number((await db().insertInto('octane_cms_topup_packages').values({ ...values, created_at: new Date() }).executeTakeFirst()).insertId);
	}
	const result = await db().updateTable('octane_cms_topup_packages').set(values).where('id', '=', id).executeTakeFirst();
	return Number(result.numUpdatedRows) > 0 ? id : null;
};

export const deletePackage = async (id: number): Promise<boolean> => Number((await db().deleteFrom('octane_cms_topup_packages').where('id', '=', id).executeTakeFirst()).numDeletedRows) > 0;
