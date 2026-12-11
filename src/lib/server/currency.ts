import { sql, type Transaction } from 'kysely';
import type { Database } from './db/schema';
import { db } from './database';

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
 * answers, else straight in the database, but never for a player who is in the hotel (the emulator would write
 * its own balance back over it).
 */
export const giveCurrency = async (userId: number, type: -1 | 0 | 5 | 101, amount: number): Promise<void> => {
	if (amount === 0) return;

	const { adjustCurrencyNow, rconReachable } = await import('./rcon');

	if (await rconReachable()) {
		await adjustCurrencyNow(userId, type, amount, false);
		return;
	}

	const user = await db().selectFrom('users').select('online').where('id', '=', userId).executeTakeFirst();

	if (!user || user.online !== '0') {
		throw new CurrencyGrantError(`Cannot change currency ${type} of online player ${userId} without a connected RCON.`);
	}

	if (type === -1) {
		await db().updateTable('users').set((eb) => ({ credits: eb('credits', '+', amount) })).where('id', '=', userId).execute();
		return;
	}

	const updated = await db()
		.updateTable('users_currency')
		.set((eb) => ({ amount: eb('amount', '+', amount) }))
		.where('user_id', '=', userId)
		.where('type', '=', type)
		.executeTakeFirst();

	if (Number(updated.numUpdatedRows) === 0) {
		await db().insertInto('users_currency').values({ user_id: userId, type, amount }).execute();
	}
};

/**
 * Runs `work` while the players' wallets are locked (a MySQL named lock per player, taken in id order). Player
 * payments and every offline purchase take it, so a payment's funds check and its debit cannot interleave with a
 * purchase spending the same balance. `busy` is the error thrown when a lock is not free within 5 seconds.
 */
export const withWallets = async <T>(ids: number[], work: () => Promise<T>, busy: () => Error): Promise<T> =>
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

/** How long after a game login ticket was made a purchase still waits (the emulator may still be logging in). */
export const LOGIN_GRACE_SECONDS = 60;

/**
 * Whether the player may be logging in to the hotel right now. The emulator reads the balance when the client logs
 * in and only marks the player online a moment later; a purchase in between would be written back over by the
 * emulator (the player keeps both the item and the money). A login needs a ticket, and a new ticket waits for the
 * purchase's lock on the player row: so while a ticket is out, or was made in the last minute, nothing is spent.
 */
const mayBeLoggingIn = async (trx: Transaction<Database>, authTicket: string, userId: number): Promise<boolean> => {
	const row = await trx
		.selectFrom('octane_cms_sso_tickets')
		.select(['ticket', 'issued_at'])
		.where('user_id', '=', userId)
		.executeTakeFirst()
		.catch(() => undefined);
	if (!row) return false;
	// The ticket this site made is still on the player, or one was made a moment ago (the emulator may have cleared
	// it on reading it, before it marks the player online). An old ticket of another site is cleared by the timer.
	return (authTicket !== '' && authTicket === row.ticket) || Number(row.issued_at) > Math.floor(Date.now() / 1000) - LOGIN_GRACE_SECONDS;
};

/**
 * Takes a price from an offline player inside the caller's transaction (home shop, badge drawer). The player row
 * and the currency row are locked; a player in the hotel is refused, since the emulator keeps their balance in memory
 * and would write it back over this change, and so is one who may be logging in (see mayBeLoggingIn). Run it in spendingTransaction, so a player payment cannot spend the
 * same balance at the same time.
 */
export const spendOffline = async (trx: Transaction<Database>, userId: number, type: -1 | 0 | 5 | 101, amount: number): Promise<void> => {
	const user = await trx.selectFrom('users').select(['online', 'credits', 'auth_ticket']).where('id', '=', userId).forUpdate().executeTakeFirst();

	if (!user || user.online !== '0' || (await mayBeLoggingIn(trx, user.auth_ticket ?? '', userId))) throw new SpendError('online');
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
