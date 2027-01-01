import { sql, type Transaction } from 'kysely';
import type { Database } from './db/schema';
import { loginUnderway } from './client';
import { db } from './database';
import { createSlots } from './slots';

/** Polaris' users_currency types, as AtomCMS' CurrencyTypes. */
export const CURRENCY_TYPE = { duckets: 0, diamonds: 5, points: 101 } as const;

export interface Balances {
	credits: number;
	duckets: number;
	diamonds: number;
	points: number;
}

export const balances = async (userId: number, credits: number): Promise<Balances> => {
	const rows = await db()
		.selectFrom('users_currency')
		.select(['type', 'amount'])
		.where('user_id', '=', userId)
		.where('type', 'in', Object.values(CURRENCY_TYPE))
		.execute();
	const amount = (type: number) => rows.find((row) => row.type === type)?.amount ?? 0;

	return {
		credits,
		duckets: amount(CURRENCY_TYPE.duckets),
		diamonds: amount(CURRENCY_TYPE.diamonds),
		points: amount(CURRENCY_TYPE.points)
	};
};

export class CurrencyGrantError extends Error {}

/**
 * Gives (or takes, with a negative amount) currency as AtomCMS' SendCurrency: live through RCON when the emulator
 * answers, else straight in the database, but never for a player who is in the hotel or may be logging in (the
 * emulator would write its own balance back over it; see loginUnderway).
 */
export const giveCurrency = async (userId: number, type: -1 | 0 | 5 | 101, amount: number): Promise<void> => {
	if (amount === 0) return;

	const { adjustCurrencyNow, rconReachable } = await import('./rcon');

	if (await rconReachable()) {
		await adjustCurrencyNow(userId, type, amount, false);
		return;
	}

	await db()
		.transaction()
		.execute(async (trx) => {
			// Locked: no new game ticket (so no login) can start while this is written.
			const user = await trx.selectFrom('users').select(['online', 'auth_ticket']).where('id', '=', userId).forUpdate().executeTakeFirst();

			if (!user || user.online !== '0' || (await loginUnderway(trx, userId, user.auth_ticket ?? ''))) {
				throw new CurrencyGrantError(`Cannot change currency ${type} of online player ${userId} without a connected RCON.`);
			}

			if (type === -1) {
				await trx.updateTable('users').set((eb) => ({ credits: eb('credits', '+', amount) })).where('id', '=', userId).execute();
				return;
			}

			const updated = await trx
				.updateTable('users_currency')
				.set((eb) => ({ amount: eb('amount', '+', amount) }))
				.where('user_id', '=', userId)
				.where('type', '=', type)
				.executeTakeFirst();

			if (Number(updated.numUpdatedRows) === 0) {
				await trx.insertInto('users_currency').values({ user_id: userId, type, amount }).execute();
			}
		});
};

const walletSlots = createSlots(3);

/**
 * Runs `work` while the players' wallets are locked (a MySQL named lock per player, taken in id order). Player
 * payments and every offline purchase take it, so a payment's funds check and its debit cannot interleave with a
 * purchase spending the same balance. `busy` is the error thrown when a lock is not free within 5 seconds. The lock
 * keeps a connection while `work` uses another, so only a few run at once (slots.ts).
 */
export const withWallets = async <T>(ids: number[], work: () => Promise<T>, busy: () => Error): Promise<T> => walletSlots(ids, () => lockedWallets(ids, work, busy), busy);

const lockedWallets = <T>(ids: number[], work: () => Promise<T>, busy: () => Error): Promise<T> =>
	db()
		.connection()
		.execute(async (connection) => {
			const held: string[] = [];

			try {
				for (const id of [...new Set(ids)].sort((a, b) => a - b)) {
					const name = `octane_cms_wallet_${id}`;
					const result = await sql<{ locked: number | null }>`SELECT GET_LOCK(${name}, 5) AS locked`.execute(connection);

					if (Number(result.rows[0]?.locked) !== 1) throw busy();

					held.push(name);
				}

				return await work();
			} finally {
				for (const name of held.reverse()) await sql`SELECT RELEASE_LOCK(${name})`.execute(connection);
			}
		});

/** A purchase paid with spendOffline: one transaction, run while the player's wallet is locked. */
export const spendingTransaction = <T>(userId: number, work: (trx: Transaction<Database>) => Promise<T>): Promise<T> =>
	withWallets([userId], () => db().transaction().execute(work), () => new SpendError('busy'));

export class SpendError extends Error {
	constructor(public readonly reason: 'online' | 'funds' | 'busy') {
		super(reason);
	}
}

/**
 * Takes a price from an offline player inside the caller's transaction (home shop, badge drawer). The player row
 * and the currency row are locked; a player in the hotel is refused, since the emulator keeps their balance in memory
 * and would write it back over this change, and so is one who may be logging in (see loginUnderway). Run it in
 * spendingTransaction, so a player payment cannot spend the same balance at the same time.
 */
export const spendOffline = async (trx: Transaction<Database>, userId: number, type: -1 | 0 | 5 | 101, amount: number): Promise<void> => {
	const user = await trx.selectFrom('users').select(['online', 'credits', 'auth_ticket']).where('id', '=', userId).forUpdate().executeTakeFirst();

	if (!user || user.online !== '0' || (await loginUnderway(trx, userId, user.auth_ticket ?? ''))) throw new SpendError('online');
	if (amount <= 0) return;

	if (type === -1) {
		if (user.credits < amount) throw new SpendError('funds');
		await trx.updateTable('users').set((eb) => ({ credits: eb('credits', '-', amount) })).where('id', '=', userId).execute();
		return;
	}

	const row = await trx.selectFrom('users_currency').select('amount').where('user_id', '=', userId).where('type', '=', type).forUpdate().executeTakeFirst();

	if ((row?.amount ?? 0) < amount) throw new SpendError('funds');
	await trx.updateTable('users_currency').set((eb) => ({ amount: eb('amount', '-', amount) })).where('user_id', '=', userId).where('type', '=', type).execute();
};

/** credits / duckets / diamonds / points -> currency type. */
export const currencyTypeOf = (name: string): -1 | 0 | 5 | 101 | null =>
	({ credits: -1, duckets: 0, diamonds: 5, points: 101 } as const)[name.trim().toLowerCase() as 'credits'] ?? null;
