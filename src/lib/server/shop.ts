import { sql, type Kysely, type Transaction } from 'kysely';
import { db } from './database';
import type { Database } from './db/schema';
import { env } from './env';
import { iconResolver, pictureUrl } from './pictures';
import { dispatchCommand, rconReachable, sendCommand } from './rcon';
import { hit } from './ratelimit';
import { loginUnderway } from './client';
import { storedUserName } from './userNames';

/**
 * The shop, as AtomCMS' PurchaseShopPackage / FulfillPackage / RedeemVoucher: packages bought with the website
 * balance (cents), fulfilled straight into the database while the receiving player is offline (an online player is
 * disconnected first, or the emulator would write its own copy back), everything inside one transaction with the
 * buyer, the receiver and the package locked, so a balance or a stock can never be spent twice.
 */
export const money = (cents: number, locale = 'en'): string => new Intl.NumberFormat(locale, { style: 'currency', currency: env.shopCurrency }).format(cents / 100);

export class ShopError extends Error {
	constructor(message: string, public readonly replacements: Record<string, string | number> = {}) {
		super(message);
	}
}

const available = sql<boolean>`(p.available_from IS NULL OR p.available_from <= NOW()) AND (p.available_to IS NULL OR p.available_to > NOW())
	AND NOT EXISTS (SELECT 1 FROM website_shop_categories off WHERE off.id = p.website_shop_category_id AND off.is_active <> 1)`;

export const shopCatalog = async (categorySlug: string | null) => {
	const categories = await db()
		.selectFrom('website_shop_categories as c')
		.select(['c.id', 'c.name', 'c.slug', 'c.icon'])
		.where('c.is_active', '=', 1)
		.where((eb) => eb.exists(eb.selectFrom('website_shop_packages as p').select('p.id').whereRef('p.website_shop_category_id', '=', 'c.id')))
		.orderBy('c.sort_order')
		.execute();
	const category = categorySlug ? (categories.find((item) => item.slug === categorySlug) ?? null) : null;
	let query = db()
		.selectFrom('website_shop_packages as p')
		.select(['p.id', 'p.website_shop_category_id', 'p.name', 'p.description', 'p.image', 'p.price', 'p.min_rank', 'p.max_rank', 'p.limit_per_user', 'p.stock', 'p.is_giftable'])
		.where(available);

	if (category) query = query.where('p.website_shop_category_id', '=', category.id);

	const packages = await query.orderBy('p.sort_order').limit(200).execute();
	const items = packages.length
		? await db()
				.selectFrom('website_shop_package_items as pi')
				.innerJoin('website_shop_items as i', 'i.id', 'pi.website_shop_item_id')
				.select(['pi.website_shop_package_id as package_id', 'pi.quantity', 'i.name', 'i.image', 'i.type', 'i.type_value'])
				.where('pi.website_shop_package_id', 'in', packages.map((item) => item.id))
				.where('i.is_active', '=', 1)
				.orderBy('pi.id')
				.execute()
		: [];
	const icons = await iconResolver(items.filter((entry) => entry.type === 'furniture' && /^\d+$/.test(entry.type_value)).map((entry) => Number(entry.type_value)));
	/** What is inside, with its own picture and the icon that stands in when there is none (or it is not found). */
	const contents = items.map((entry) => {
		const icon = entry.type === 'currency' ? icons.currency(entry.type_value.split(':')[0]) : entry.type === 'badge' ? icons.badge(entry.type_value.split(';')[0].trim()) : entry.type === 'furniture' ? icons.furni(Number(entry.type_value)) : entry.type === 'rank' ? '/assets/images/icons/rank.png' : null;
		return { packageId: entry.package_id, name: entry.name, image: pictureUrl(entry.image) ?? icon, icon, type: entry.type, quantity: entry.quantity };
	});

	return {
		categories: categories.map((item) => ({ ...item, icon: pictureUrl(item.icon) })),
		category: category?.slug ?? null,
		packages: packages.map((item) => {
			const inside = contents.filter((entry) => entry.packageId === item.id);
			// A package without a picture shows the first thing in it, one whose picture is gone the icon of that.
			const first = inside.find((entry) => entry.image)?.image ?? null;
			const icon = inside.find((entry) => entry.icon)?.icon ?? first;
			return {
				id: item.id,
				categoryId: item.website_shop_category_id,
				name: item.name,
				description: item.description,
				image: pictureUrl(item.image) ?? first,
				icon,
				price: item.price,
				minRank: item.min_rank,
				maxRank: item.max_rank,
				limitPerUser: item.limit_per_user,
				stock: item.stock,
				giftable: item.is_giftable === 1,
				items: inside.map(({ packageId: _, ...entry }) => entry)
			};
		})
	};
};

export const shopBalance = async (userId: number): Promise<number> => Number((await db().selectFrom('users').select('website_balance').where('id', '=', userId).executeTakeFirst())?.website_balance ?? 0);

// ---------------------------------------------------------------- fulfilment

type Trx = Transaction<Database>;

const misconfigured = (itemId: number, detail: string): ShopError => {
	console.error(`[octane-cms] Misconfigured shop item ${itemId}: ${detail}`);
	return new ShopError('This package is currently unavailable');
};

const positive = (value: string): number | null => (/^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 2_147_483_647 ? Number(value) : null);

export const ITEM_TYPES = ['currency', 'furniture', 'badge', 'rank'] as const;

/** What a shop item's type_value must look like, per type (also used by the housekeeping). */
export const checkTypeValue = (type: string, value: string): string | null => {
	switch (type) {
		case 'currency': {
			const [name, amount] = value.split(':');
			return ['credits', 'duckets', 'diamonds', 'points'].includes(name) && positive(amount ?? '') !== null ? null : 'Currency:amount, like credits:100 or diamonds:25.';
		}
		case 'furniture':
		case 'rank':
			return positive(value) !== null ? null : 'A number (the furniture id from items_base, or the rank id).';
		case 'badge':
			return value.split(';').every((code) => /^[A-Za-z0-9_-]{1,32}$/.test(code.trim())) && value.trim() !== '' ? null : 'Badge codes, separated by ;';
		default:
			return 'Choose a type.';
	}
};

const CURRENCY_TYPES: Record<string, number> = { duckets: 0, diamonds: 5, points: 101 };

/** Rank items: the rank must exist, may not be a staff rank, and must be above the receiver's current rank. */
const rankFor = async (trx: Trx, itemId: number, value: string, currentRank: number): Promise<number> => {
	const rank = positive(value);
	const minStaff = Number((await trx.selectFrom('website_settings').select('value').where('key', '=', 'min_staff_rank').executeTakeFirst())?.value) || 4;

	if (rank === null || rank >= minStaff || !(await trx.selectFrom('permission_ranks').select('id').where('id', '=', rank).executeTakeFirst())) throw misconfigured(itemId, `rank ${value}`);
	if (currentRank >= rank) throw new ShopError('The account that receives this package already has this rank or a higher one');

	return rank;
};

/** The game server's switch for the bonus rare of the hotel view; a server without it has no users_credit_purchases. */
const BOUGHT_CREDITS_SETTING = 'hotelview.promotional.bought_credits.enabled';

/**
 * Tells the game server (Polaris) that a player bought credits, for the bonus rare of the hotel view: it takes the row
 * over at the player's next login. Written in the purchase's own transaction, so it counts exactly when the purchase
 * does (a free package is no purchase); nothing is written while the switch is off or missing.
 */
export const reportBoughtCredits = async (trx: Kysely<Database>, userId: number, credits: number): Promise<void> => {
	if (credits < 1) return;

	const value = await sql<{ value: string | null }>`SELECT \`value\` FROM emulator_settings WHERE \`key\` = ${BOUGHT_CREDITS_SETTING}`
		.execute(trx)
		.then((result) => result.rows[0]?.value ?? '')
		.catch(() => '');
	if (!['1', 'true'].includes(value.trim().toLowerCase())) return;

	await sql`INSERT INTO users_credit_purchases (user_id, credits, source, created_at) VALUES (${userId}, ${Math.min(credits, 2_147_483_647)}, 'shop', UNIX_TIMESTAMP())`.execute(trx);
};

/** Hands out what is in the package; returns how many credits were in it. */
const fulfil = async (trx: Trx, receiver: { id: number; rank: number }, packageId: number): Promise<number> => {
	const items = await trx
		.selectFrom('website_shop_package_items as pi')
		.innerJoin('website_shop_items as i', 'i.id', 'pi.website_shop_item_id')
		.select(['i.id', 'i.type', 'i.type_value', 'i.is_active', 'pi.quantity'])
		.where('pi.website_shop_package_id', '=', packageId)
		.execute();

	if (items.length === 0) throw new ShopError('This package is currently unavailable');

	let credits = 0;

	for (const item of items) {
		if (item.is_active !== 1 || item.quantity < 1 || checkTypeValue(item.type, item.type_value) !== null) throw misconfigured(item.id, `${item.type} => ${item.type_value}`);

		if (item.type === 'currency') {
			const [name, amountText] = item.type_value.split(':');
			const amount = Number(amountText) * item.quantity;

			if (name === 'credits') {
				credits += amount;
				await trx.updateTable('users').set((eb) => ({ credits: eb('credits', '+', amount) })).where('id', '=', receiver.id).execute();
			} else {
				const type = CURRENCY_TYPES[name];
				await sql`INSERT INTO users_currency (user_id, type, amount) VALUES (${receiver.id}, ${type}, ${amount}) ON DUPLICATE KEY UPDATE amount = amount + VALUES(amount)`.execute(trx);
			}
		} else if (item.type === 'furniture') {
			const baseId = Number(item.type_value);
			const rows = Array.from({ length: Math.min(item.quantity, 1000) }, () => ({ user_id: receiver.id, item_id: baseId }));
			for (let start = 0; start < rows.length; start += 200) await trx.insertInto('items').values(rows.slice(start, start + 200)).execute();
		} else if (item.type === 'badge') {
			for (const code of item.type_value.split(';').map((value) => value.trim()).filter(Boolean)) {
				const has = await trx.selectFrom('users_badges').select('id').where('user_id', '=', receiver.id).where('badge_code', '=', code).forUpdate().executeTakeFirst();
				if (!has) await trx.insertInto('users_badges').values({ user_id: receiver.id, slot_id: 0, badge_code: code }).execute();
			}
		} else if (item.type === 'rank') {
			const rank = await rankFor(trx, item.id, item.type_value, receiver.rank);
			await trx.updateTable('users').set({ rank }).where('id', '=', receiver.id).execute();
		}
	}

	return credits;
};

// ---------------------------------------------------------------- purchase

/** An online receiver is told and disconnected first (AtomCMS does the same); still online afterwards = refused. */
const takeOffline = async (receiver: { id: number; username: string; online: string }, message: string): Promise<void> => {
	if (receiver.online === '0') return;

	if (!(await rconReachable())) throw new ShopError('Please logout before purchasing a package');

	await dispatchCommand('alertuser', { user_id: receiver.id, message });
	await sendCommand('disconnect', { user_id: receiver.id, username: receiver.username }).catch(() => null);

	for (let attempt = 0; attempt < 10; attempt++) {
		const now = await db().selectFrom('users').select('online').where('id', '=', receiver.id).executeTakeFirst();
		if (now?.online === '0') return;
		await new Promise((resolve) => setTimeout(resolve, 300));
	}

	throw new ShopError('Please logout before purchasing a package');
};

/** How often a player received this package: bought for themselves or as a gift (a gift counts for the recipient). */
const receivedCount = async (executor: Kysely<Database>, receiverId: number, packageId: number): Promise<number> => {
	const row = await executor
		.selectFrom('website_shop_purchases')
		.select((eb) => eb.fn.countAll<number>().as('count'))
		.where('website_shop_package_id', '=', packageId)
		.where((eb) => eb.or([eb('gifted_to', '=', receiverId), eb.and([eb('user_id', '=', receiverId), eb('gifted_to', 'is', null)])]))
		.executeTakeFirst();
	return Number(row?.count ?? 0);
};

export interface Receipt {
	packageName: string;
	receiver: string;
	price: number;
}

export const purchasePackage = async (buyerId: number, packageId: number, receiverName: string | null, disconnectMessage: string): Promise<Receipt> => {
	const buyer = await db().selectFrom('users').select(['id', 'username', 'rank', 'online']).where('id', '=', buyerId).executeTakeFirstOrThrow();
	const gift = receiverName !== null && receiverName.trim() !== '' && receiverName.trim().toLowerCase() !== buyer.username.toLowerCase();
	const receiver = gift
		? ((await db().selectFrom('users').select(['id', 'username', 'rank', 'online']).where('username', '=', await storedUserName(receiverName!.trim())).executeTakeFirst()) ?? null)
		: buyer;

	if (!receiver) throw new ShopError('Recipient not found');

	const listed = await db()
		.selectFrom('website_shop_packages as p')
		.select(['p.is_giftable', 'p.price', 'p.min_rank', 'p.max_rank', 'p.limit_per_user', 'p.stock', sql<number>`${available}`.as('open')])
		.where('p.id', '=', packageId)
		.executeTakeFirst();
	if (!listed || Number(listed.open) !== 1) throw new ShopError('This package is no longer available');
	if (gift && listed.is_giftable !== 1) throw new ShopError('This package is not giftable');

	// Everything that can be checked without the recipient being offline, before anyone is disconnected: a gift
	// that would fail anyway must not kick the recipient out of the hotel (checked again, locked, below).
	if (receiver.online !== '0') {
		const balance = Number((await db().selectFrom('users').select('website_balance').where('id', '=', buyer.id).executeTakeFirst())?.website_balance ?? 0);
		if (balance < listed.price) throw new ShopError('You need to top-up your account with another :amount to purchase this package', { amount: money(listed.price - balance) });
		if (listed.stock !== null && listed.stock <= 0) throw new ShopError('This package is out of stock');
		if (listed.min_rank && receiver.rank < listed.min_rank) throw new ShopError(gift ? "The recipient's rank is too low to receive this package" : 'Your rank is too low to purchase this package');
		if (listed.max_rank && receiver.rank > listed.max_rank) throw new ShopError(gift ? "The recipient's rank is too high to receive this package" : 'Your rank is too high to purchase this package');
		if (listed.limit_per_user && (await receivedCount(db(), receiver.id, packageId)) >= listed.limit_per_user) throw new ShopError('You have already purchased this package the maximum number of times (:limit)', { limit: listed.limit_per_user });
		if (gift && !hit(`gift-kick:${receiver.id}`, 3, 10 * 60_000)) throw new ShopError('Please logout before purchasing a package');
	}

	// A player who is logging in is refused before anyone is disconnected (checked again, locked, below).
	const ticket = (await db().selectFrom('users').select('auth_ticket').where('id', '=', receiver.id).executeTakeFirst())?.auth_ticket ?? '';
	if (receiver.online === '0' && (await loginUnderway(db(), receiver.id, ticket))) {
		throw new ShopError(gift ? 'The recipient is entering the hotel right now. Try again in a minute.' : 'You are entering the hotel right now. Leave the hotel and try again in a minute.');
	}

	await takeOffline(receiver, disconnectMessage);

	return db()
		.transaction()
		.execute(async (trx) => {
			const ids = [...new Set([buyer.id, receiver.id])].sort((a, b) => a - b);
			const locked = await trx.selectFrom('users').select(['id', 'username', 'rank', 'online', 'website_balance', 'auth_ticket']).where('id', 'in', ids).orderBy('id').forUpdate().execute();
			const lockedBuyer = locked.find((row) => row.id === buyer.id);
			const lockedReceiver = locked.find((row) => row.id === receiver.id);
			const pack = await trx
				.selectFrom('website_shop_packages as p')
				.select(['p.id', 'p.name', 'p.price', 'p.min_rank', 'p.max_rank', 'p.limit_per_user', 'p.stock', 'p.is_giftable', sql<number>`${available}`.as('open')])
				.where('p.id', '=', packageId)
				.forUpdate()
				.executeTakeFirst();

			if (!lockedBuyer || !lockedReceiver) throw new ShopError('The buyer or recipient is no longer available');
			if (!pack || Number(pack.open) !== 1) throw new ShopError('This package is no longer available');
			if (gift && pack.is_giftable !== 1) throw new ShopError('This package is not giftable');
			if (lockedReceiver.online !== '0') throw new ShopError('Please logout before purchasing a package');
			// Credits and a rank are written on the player's row: one logging in right now would have them written over.
			if (await loginUnderway(trx, lockedReceiver.id, lockedReceiver.auth_ticket ?? '')) {
				throw new ShopError(gift ? 'The recipient is entering the hotel right now. Try again in a minute.' : 'You are entering the hotel right now. Leave the hotel and try again in a minute.');
			}
			if (pack.min_rank && lockedReceiver.rank < pack.min_rank) throw new ShopError(gift ? "The recipient's rank is too low to receive this package" : 'Your rank is too low to purchase this package');
			if (pack.max_rank && lockedReceiver.rank > pack.max_rank) throw new ShopError(gift ? "The recipient's rank is too high to receive this package" : 'Your rank is too high to purchase this package');

			if (pack.limit_per_user) {
				if ((await receivedCount(trx, lockedReceiver.id, pack.id)) >= pack.limit_per_user) throw new ShopError('You have already purchased this package the maximum number of times (:limit)', { limit: pack.limit_per_user });
			}

			if (Number(lockedBuyer.website_balance) < pack.price) {
				throw new ShopError('You need to top-up your account with another :amount to purchase this package', { amount: money(pack.price - Number(lockedBuyer.website_balance)) });
			}

			if (pack.stock !== null) {
				if (pack.stock <= 0) throw new ShopError('This package is out of stock');
				await trx.updateTable('website_shop_packages').set((eb) => ({ stock: eb('stock', '-', 1) })).where('id', '=', pack.id).execute();
			}

			const credits = await fulfil(trx, { id: lockedReceiver.id, rank: lockedReceiver.rank }, pack.id);
			if (pack.price > 0) await reportBoughtCredits(trx, lockedReceiver.id, credits);
			await trx.updateTable('users').set((eb) => ({ website_balance: eb('website_balance', '-', pack.price) })).where('id', '=', buyer.id).execute();

			const stamp = new Date();
			await trx.insertInto('website_shop_purchases').values({ user_id: buyer.id, website_shop_package_id: pack.id, gifted_to: gift ? receiver.id : null, created_at: stamp, updated_at: stamp }).execute();

			return { packageName: pack.name, receiver: lockedReceiver.username, price: pack.price };
		});
};

// ---------------------------------------------------------------- history

export interface HistoryEntry {
	kind: 'purchase' | 'gift-sent' | 'gift-received' | 'voucher' | 'topup';
	at: string | null;
	/** The package's name (empty for a voucher or top-up). */
	name: string;
	/** Cents: what the voucher or top-up added; a package's price as it is listed now. */
	amount: number | null;
	/** The other player of a gift. */
	other: string | null;
	/** A PayPal top-up's state (completed, pending, ...). */
	status: string | null;
}

/** What a player bought, was given, redeemed and topped up, newest first (the last 50 of each). */
export const shopHistory = async (userId: number): Promise<HistoryEntry[]> => {
	const [bought, received, vouchers, topups] = await Promise.all([
		db()
			.selectFrom('website_shop_purchases as s')
			.leftJoin('website_shop_packages as p', 'p.id', 's.website_shop_package_id')
			.leftJoin('users as u', 'u.id', 's.gifted_to')
			.select(['s.id', 's.created_at', 'p.name', 'p.price', 'u.username'])
			.where('s.user_id', '=', userId)
			.orderBy('s.id', 'desc')
			.limit(50)
			.execute(),
		db()
			.selectFrom('website_shop_purchases as s')
			.leftJoin('website_shop_packages as p', 'p.id', 's.website_shop_package_id')
			.leftJoin('users as u', 'u.id', 's.user_id')
			.select(['s.id', 's.created_at', 'p.name', 'u.username'])
			.where('s.gifted_to', '=', userId)
			.orderBy('s.id', 'desc')
			.limit(50)
			.execute(),
		db()
			.selectFrom('website_used_shop_vouchers as v')
			.leftJoin('website_shop_vouchers as c', 'c.id', 'v.voucher_id')
			.select(['v.id', 'v.created_at', 'c.amount'])
			.where('v.user_id', '=', userId)
			.orderBy('v.id', 'desc')
			.limit(50)
			.execute(),
		db().selectFrom('website_paypal_transactions').select(['id', 'created_at', 'amount', 'status']).where('user_id', '=', userId).orderBy('id', 'desc').limit(50).execute()
	]);
	const iso = (date: Date | null) => (date ? new Date(date).toISOString() : null);

	return [
		...bought.map((row): HistoryEntry => ({ kind: row.username ? 'gift-sent' : 'purchase', at: iso(row.created_at), name: row.name ?? '?', amount: row.price === null ? null : Number(row.price), other: row.username, status: null })),
		...received.map((row): HistoryEntry => ({ kind: 'gift-received', at: iso(row.created_at), name: row.name ?? '?', amount: null, other: row.username, status: null })),
		...vouchers.map((row): HistoryEntry => ({ kind: 'voucher', at: iso(row.created_at), name: '', amount: row.amount === null ? null : Number(row.amount), other: null, status: null })),
		...topups.map((row): HistoryEntry => ({ kind: 'topup', at: iso(row.created_at), name: '', amount: Number(row.amount), other: null, status: row.status }))
	].sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''));
};

// ---------------------------------------------------------------- vouchers

/** The most a shop balance may hold (the column is a signed INT of cents). */
const MAX_BALANCE_CENTS = 2_000_000_000;

/**
 * Adds the voucher's amount to the balance; each player uses a voucher once, max_uses in total, until it expires.
 * One use per voucher per internet connection too (`network`: an IPv4 address or an IPv6 /64), so one person with
 * many accounts gets it once. The voucher row stays locked until the end, so two redemptions never both pass.
 */
export const redeemVoucher = async (userId: number, code: string, network: string): Promise<number> =>
	db()
		.transaction()
		.execute(async (trx) => {
			const voucher = await trx.selectFrom('website_shop_vouchers').selectAll().where('code', '=', code.trim()).forUpdate().executeTakeFirst();

			if (!voucher || (voucher.expires_at && new Date(voucher.expires_at).getTime() <= Date.now()) || (voucher.max_uses && voucher.use_count >= voucher.max_uses)) {
				throw new ShopError('No active voucher with the given code was found');
			}

			const used = await trx.selectFrom('website_used_shop_vouchers').select('id').where('user_id', '=', userId).where('voucher_id', '=', voucher.id).executeTakeFirst();
			if (used) throw new ShopError('You can only use each shop voucher once');

			if (network && (await trx.selectFrom('website_used_shop_vouchers').select('id').where('voucher_id', '=', voucher.id).where('ip_address', '=', network).executeTakeFirst())) {
				throw new ShopError('This voucher has already been used from your internet connection.');
			}

			const me = await trx.selectFrom('users').select('website_balance').where('id', '=', userId).forUpdate().executeTakeFirst();
			if (!me) throw new ShopError('No active voucher with the given code was found');
			if (Number(me.website_balance) + Number(voucher.amount) > MAX_BALANCE_CENTS) throw new ShopError('Your balance cannot hold this voucher. Spend some of it first.');

			const stamp = new Date();
			await trx.insertInto('website_used_shop_vouchers').values({ user_id: userId, voucher_id: voucher.id, ip_address: network || null, created_at: stamp, updated_at: stamp }).execute();
			await trx.updateTable('users').set((eb) => ({ website_balance: eb('website_balance', '+', Number(voucher.amount)) })).where('id', '=', userId).execute();
			await trx.updateTable('website_shop_vouchers').set((eb) => ({ use_count: eb('use_count', '+', 1) })).where('id', '=', voucher.id).execute();

			return Number(voucher.amount);
		});

/** Staff: changes a player's shop balance by a signed amount of cents (never below 0). */
export const adjustBalance = async (userId: number, cents: number): Promise<number> =>
	db()
		.transaction()
		.execute(async (trx) => {
			const row = await trx.selectFrom('users').select('website_balance').where('id', '=', userId).forUpdate().executeTakeFirstOrThrow();
			const next = Math.max(0, Number(row.website_balance) + cents);
			await trx.updateTable('users').set({ website_balance: next }).where('id', '=', userId).execute();
			return next;
		});
