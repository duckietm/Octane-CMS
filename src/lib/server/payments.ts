import { sql } from 'kysely';
import { activeAccountBan } from './bans';
import { withWallets } from './currency';
import { db } from './database';
import { env } from './env';
import { adjustCurrencyNow, alertUser, RconError, RconInsufficientFundsError, RconOutcomeUnknownError, RconUnreachableError, rconReachable, type CurrencyType } from './rcon';
import { storedUserName } from './userNames';

/**
 * "Pay a player" on the game page, as AtomCMS' PayPlayer: every rule first, RCON must answer before anything moves,
 * both wallets locked (MySQL named locks, so several site processes agree), the sender debited by RCON, and only
 * when the emulator confirms it, the recipient credited; a refused credit is refunded. When an answer is lost
 * nothing is guessed: the attempt is logged as "review" for staff.
 */
export const MAX_BALANCE = 2_147_483_647;

const TYPES: Record<string, CurrencyType> = { credits: -1, duckets: 0, diamonds: 5, points: 101 };
const ICONS: Record<string, string> = {
	credits: '/assets/images/icons/currency/credits.png',
	duckets: '/assets/images/icons/currency/duckets.png',
	diamonds: '/assets/images/icons/currency/diamonds.png',
	points: '/assets/images/icons/currency.png'
};

export interface PayCurrency {
	code: string;
	type: CurrencyType;
	label: string;
	icon: string;
	min: number;
	max: number;
	dailyLimit: number;
}

export const payCurrencies = (): PayCurrency[] => {
	const min = env.paymentsMin;
	const max = Math.min(MAX_BALANCE, Math.max(min, env.paymentsMax));

	return env.paymentsCurrencies
		.filter((code) => code in TYPES)
		.map((code) => ({ code, type: TYPES[code], label: code.charAt(0).toUpperCase() + code.slice(1), icon: ICONS[code], min, max, dailyLimit: env.paymentsDailyLimit }));
};

export const paymentsEnabled = (): boolean => env.paymentsEnabled && payCurrencies().length > 0;

export class PaymentError extends Error {
	constructor(
		message: string,
		public readonly status = 422,
		public readonly replacements: Record<string, string | number> = {}
	) {
		super(message);
	}
}

/** take (Polaris) or negative_give (Arcturus Morningstar); auto looks for Polaris' Flyway history table. */
let polaris: boolean | null = null;
export const debitTakes = async (): Promise<boolean> => {
	if (env.paymentsDebitCommand === 'take') return true;
	if (env.paymentsDebitCommand === 'negative_give') return false;

	if (polaris === null) {
		const row = await sql<{ found: number }>`SELECT COUNT(*) AS found FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'flyway_schema_history'`
			.execute(db())
			.catch(() => ({ rows: [{ found: 0 }] }));
		polaris = Number(row.rows[0]?.found) > 0;
	}

	return polaris;
};

const balance = async (userId: number, type: CurrencyType): Promise<number> => {
	if (type === -1) {
		return Number((await db().selectFrom('users').select('credits').where('id', '=', userId).executeTakeFirst())?.credits ?? 0);
	}

	return Number((await db().selectFrom('users_currency').select('amount').where('user_id', '=', userId).where('type', '=', type).executeTakeFirst())?.amount ?? 0);
};

export const sentToday = async (userId: number): Promise<Map<string, number>> => {
	const rows = await db()
		.selectFrom('website_player_payments')
		.select(['currency', (eb) => eb.fn.sum<number>('amount').as('total')])
		.where('sender_id', '=', userId)
		.where('status', 'in', ['completed', 'review'])
		.where('created_at', '>=', new Date(Date.now() - 24 * 3600 * 1000))
		.groupBy('currency')
		.execute();

	return new Map(rows.map((row) => [row.currency, Number(row.total)]));
};

export interface WalletRow {
	code: string;
	label: string;
	icon: string;
	balance: number;
	min: number;
	max: number;
	remaining_today: number | null;
}

/** The sender's balances as the pay window shows them (AtomCMS' currencies()). */
export const wallet = async (userId: number, translate: (text: string) => string): Promise<WalletRow[]> => {
	const sent = await sentToday(userId);

	return Promise.all(
		payCurrencies().map(async (currency) => ({
			code: currency.code,
			label: translate(currency.label),
			icon: currency.icon,
			balance: await balance(userId, currency.type),
			min: currency.min,
			max: currency.max,
			remaining_today: currency.dailyLimit > 0 ? Math.max(0, currency.dailyLimit - (sent.get(currency.code) ?? 0)) : null
		}))
	);
};

/** Holds both wallet locks (in id order, so two crossing payments cannot deadlock) while `work` runs. */
const whileLocked = <T>(ids: number[], work: () => Promise<T>): Promise<T> =>
	withWallets(ids, work, () => new PaymentError('Another payment is still being made. Please try again in a moment.', 409));

export interface PaymentResult {
	amount: number;
	currency: string;
	recipient: string;
}

interface Sender {
	id: number;
	username: string;
}

export const payPlayer = async (
	sender: Sender,
	recipientName: string,
	code: string,
	amount: number,
	ip: string,
	t: (text: string, replacements?: Record<string, string | number>) => string = (text) => text
): Promise<PaymentResult> => {
	if (!paymentsEnabled()) throw new PaymentError('Paying other players is turned off.', 403);

	const currency = payCurrencies().find((item) => item.code === code.trim().toLowerCase());

	if (!currency) throw new PaymentError('This currency cannot be paid.');
	if (!Number.isInteger(amount) || amount < currency.min || amount > currency.max) {
		throw new PaymentError('Enter an amount from :min to :max.', 422, { min: currency.min, max: currency.max });
	}

	const me = await db().selectFrom('users').select(['id', 'username', 'rank', 'account_created', 'online']).where('id', '=', sender.id).executeTakeFirst();

	if (!me) throw new PaymentError('That player does not exist.', 404);
	if (env.paymentsMinRank > 0 && me.rank < env.paymentsMinRank) throw new PaymentError('Your rank cannot pay other players yet.', 403);
	if (env.paymentsMinAccountAgeHours > 0 && (me.account_created <= 0 || me.account_created > Date.now() / 1000 - env.paymentsMinAccountAgeHours * 3600)) {
		throw new PaymentError('Your account must be at least :hours hours old to pay other players.', 403, { hours: env.paymentsMinAccountAgeHours });
	}

	const recipient = await db().selectFrom('users').select(['id', 'username', 'online']).where('username', '=', await storedUserName(recipientName.trim())).executeTakeFirst();

	if (!recipient) throw new PaymentError('That player does not exist.', 404);
	if (recipient.id === me.id) throw new PaymentError('You cannot pay yourself.');
	if (await activeAccountBan(recipient.id)) throw new PaymentError('This player cannot receive payments.');
	if (!(await rconReachable())) throw new PaymentError('The hotel cannot be reached right now. Nothing was changed.', 503);

	const take = await debitTakes();

	// Without the emulator's checked take, the only funds check is the database, and for a player in the hotel the
	// emulator holds the real balance (spent in the catalog, not yet saved): a negative give would let them pay
	// money they no longer have. Then only players who are not in the hotel can pay.
	if (!take && me.online !== '0') throw new PaymentError('Leave the hotel first: payments are checked against your saved balance.', 409);

	return whileLocked([me.id, recipient.id], async () => {
		const label = currency.label;

		if (currency.dailyLimit > 0) {
			const sent = (await sentToday(me.id)).get(currency.code) ?? 0;

			if (sent + amount > currency.dailyLimit) {
				throw new PaymentError('You can send at most :limit :currency per day. You can still send :left today.', 429, {
					limit: currency.dailyLimit,
					currency: label,
					left: Math.max(0, currency.dailyLimit - sent)
				});
			}
		}

		if ((await balance(me.id, currency.type)) < amount) throw new PaymentError('You do not have enough :currency.', 422, { currency: label });
		if ((await balance(recipient.id, currency.type)) > MAX_BALANCE - amount) throw new PaymentError('This player cannot hold that much :currency.', 422, { currency: label });

		const log = (status: 'completed' | 'refunded' | 'failed' | 'review', note: string | null = null) =>
			db()
				.insertInto('website_player_payments')
				.values({
					sender_id: me.id,
					sender_username: me.username,
					recipient_id: recipient.id,
					recipient_username: recipient.username,
					currency: currency.code,
					currency_type: currency.type,
					amount,
					status,
					note: note === null ? null : note.slice(0, 255),
					ip_address: ip.slice(0, 45) || null
				})
				.execute();

		// 1. Debit the sender.
		try {
			await adjustCurrencyNow(me.id, currency.type, -amount, take);
		} catch (error) {
			if (error instanceof RconInsufficientFundsError) {
				await log('failed', `debit refused, insufficient funds: ${error.message}`);
				throw new PaymentError('You do not have enough :currency.', 422, { currency: label });
			}
			if (error instanceof RconOutcomeUnknownError) {
				await log('review', `debit unconfirmed: ${error.message}`);
				console.error('A player payment needs review: the debit was not confirmed.', error.message);
				throw new PaymentError('The hotel did not confirm the payment, so nothing was sent to :name. If your balance changed, please contact staff.', 502, { name: recipient.username });
			}
			await log('failed', `debit refused: ${(error as Error).message}`);
			throw new PaymentError('The hotel did not take the payment. Nothing was changed.', 502);
		}

		// 2. Credit the recipient; refund the sender when the emulator refuses.
		try {
			await adjustCurrencyNow(recipient.id, currency.type, amount, take);
		} catch (creditError) {
			if (creditError instanceof RconOutcomeUnknownError) {
				await log('review', `debited, credit unconfirmed: ${creditError.message}`);
				console.error('A player payment needs review: the credit was not confirmed.', creditError.message);
				throw new PaymentError('The hotel did not confirm that :name received the payment. Staff have been asked to check it.', 502, { name: recipient.username });
			}

			try {
				await adjustCurrencyNow(me.id, currency.type, amount, take);
			} catch (refundError) {
				await log('review', `debited, credit refused, refund failed: ${(creditError as Error).message} / ${(refundError as Error).message}`);
				console.error('A player payment needs review: the refund failed.', (refundError as Error).message);
				throw new PaymentError('The payment to :name failed and the refund could not be confirmed. Staff have been asked to check it.', 502, { name: recipient.username });
			}

			await log('refunded', `credit refused: ${(creditError as Error).message}`);
			throw new PaymentError('The payment to :name failed, so the amount was given back to you.', 502, { name: recipient.username });
		}

		await log('completed');

		if (env.paymentsNotifyRecipient && recipient.online !== '0') {
			void alertUser(recipient.id, t(':sender paid you :amount :currency.', { sender: me.username, amount: amount.toLocaleString('en'), currency: t(label) }));
		}

		return { amount, currency: label, recipient: recipient.username };
	});
};

export { RconError, RconUnreachableError };
