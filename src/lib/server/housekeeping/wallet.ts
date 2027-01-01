import { db } from '../database';
import { adjustCurrencyNow, RconInsufficientFundsError, RconOutcomeUnknownError, rconReachable } from '../rcon';
import { loginUnderway } from '../client';

/**
 * A player's hotel currencies for staff: credits plus every currency type the emulator knows (seasonal.types),
 * named after its seasonal.currency.<name> settings. A change goes through RCON (givecredits / givepoints, and the
 * take commands, which never go below zero) when the emulator answers; without it only an offline player is changed
 * in the database, since the emulator keeps an online player's balance in memory.
 */
export const MAX_CHANGE = 1_000_000;
const KNOWN: Record<number, string> = { [-1]: 'Credits', 0: 'Duckets', 5: 'Diamonds', 101: 'Points' };

export interface HotelCurrency {
	type: number;
	name: string;
}

const title = (name: string) => name.replace(/[_-]+/g, ' ').replace(/^./, (c) => c.toUpperCase());

/** Credits, then the emulator's currency types (seasonal.types) in its order; names from seasonal.currency.<name>, else the usual ones. */
export const currencyList = (rows: { key: string; value: string }[]): HotelCurrency[] => {
	const types = (rows.find((row) => row.key === 'seasonal.types')?.value ?? '0;5;101')
		.split(/[;,]/)
		.map((part) => Number.parseInt(part.trim(), 10))
		.filter((type) => Number.isInteger(type) && type >= 0 && type <= 1000);
	const names = new Map<number, string>();

	// seasonal.currency.<name> = <type>: the first name per type wins; credits, duckets, diamonds and points keep theirs.
	for (const row of rows) {
		if (!row.key.startsWith('seasonal.currency.')) continue;
		const name = row.key.slice('seasonal.currency.'.length);
		const type = Number.parseInt(row.value, 10);
		if (name && name !== 'names' && Number.isInteger(type) && !names.has(type) && !(type in KNOWN)) names.set(type, title(name));
	}

	return [{ type: -1, name: KNOWN[-1] }, ...[...new Set(types)].map((type) => ({ type, name: KNOWN[type] ?? names.get(type) ?? `Currency ${type}` }))];
};

export const hotelCurrencies = async (): Promise<HotelCurrency[]> =>
	currencyList(await db().selectFrom('emulator_settings').select(['key', 'value']).where((eb) => eb.or([eb('key', '=', 'seasonal.types'), eb('key', 'like', 'seasonal.currency.%')])).execute().catch(() => []));

/** Every currency of the hotel with the player's balance, plus any other type the player holds. */
export const walletOf = async (userId: number) => {
	const [currencies, user, rows] = await Promise.all([
		hotelCurrencies(),
		db().selectFrom('users').select(['credits', 'online']).where('id', '=', userId).executeTakeFirst(),
		db().selectFrom('users_currency').select(['type', 'amount']).where('user_id', '=', userId).execute()
	]);
	const held = new Map(rows.map((row) => [row.type, row.amount]));
	const list = currencies.map((currency) => ({ ...currency, amount: currency.type === -1 ? (user?.credits ?? 0) : (held.get(currency.type) ?? 0) }));

	for (const [type, amount] of held) if (!currencies.some((currency) => currency.type === type)) list.push({ type, name: `Currency ${type}`, amount });

	return { currencies: list, online: user?.online === '1' };
};

export class WalletError extends Error {}

/** Gives (positive) or takes (negative) currency; returns how it was done. */
export const changeCurrency = async (userId: number, type: number, amount: number): Promise<'live' | 'database'> => {
	if (!Number.isInteger(type) || type < -1 || type > 1000) throw new WalletError('This currency does not exist.');
	if (!Number.isInteger(amount) || amount === 0 || Math.abs(amount) > MAX_CHANGE) throw new WalletError(`Enter a whole number from -${MAX_CHANGE} to ${MAX_CHANGE}, not 0.`);

	if (await rconReachable()) {
		try {
			await adjustCurrencyNow(userId, type, amount, true);
		} catch (error) {
			if (error instanceof RconInsufficientFundsError) throw new WalletError('The player does not have that much to take.');
			if (error instanceof RconOutcomeUnknownError) throw new WalletError('The hotel did not confirm the change. Look at the balance of the player before you try again.');
			throw new WalletError(`The emulator refused the change: ${(error as Error).message}`);
		}
		return 'live';
	}

	await db()
		.transaction()
		.execute(async (trx) => {
			const user = await trx.selectFrom('users').select(['online', 'credits', 'auth_ticket']).where('id', '=', userId).forUpdate().executeTakeFirst();

			if (!user) throw new WalletError('Player not found');
			if (user.online !== '0') throw new WalletError('The player is in the hotel and the emulator cannot be reached; try again when they are offline.');
			if (await loginUnderway(trx, userId, user.auth_ticket ?? '')) throw new WalletError('The player is entering the hotel right now and the emulator cannot be reached; try again in a minute.');

			if (type === -1) {
				if (user.credits + amount < 0) throw new WalletError('The player does not have that much to take.');
				await trx.updateTable('users').set((eb) => ({ credits: eb('credits', '+', amount) })).where('id', '=', userId).execute();
				return;
			}

			const row = await trx.selectFrom('users_currency').select('amount').where('user_id', '=', userId).where('type', '=', type).forUpdate().executeTakeFirst();

			if ((row?.amount ?? 0) + amount < 0) throw new WalletError('The player does not have that much to take.');
			if (row) await trx.updateTable('users_currency').set((eb) => ({ amount: eb('amount', '+', amount) })).where('user_id', '=', userId).where('type', '=', type).execute();
			else await trx.insertInto('users_currency').values({ user_id: userId, type, amount }).execute();
		});

	return 'database';
};
