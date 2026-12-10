import { randomBytes } from 'node:crypto';
import QRCode from 'qrcode';
import { db } from '../database';
import { env } from '../env';
import { laravelDecrypt, laravelEncrypt } from '../laravelCrypt';
import { newTotpSecret, verifyTotp } from './totp';

/** Fortify's recovery code shape: ten letters/digits, a dash, ten more. */
export const newRecoveryCode = (): string => {
	const part = () => {
		const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
		return [...randomBytes(10)].map((byte) => alphabet[byte % alphabet.length]).join('');
	};

	return `${part()}-${part()}`;
};

export interface TwoFactorState {
	enabled: boolean;
	pending: boolean;
	qrSvg: string | null;
	secret: string | null;
	recoveryCodes: string[];
}

/** Where the player stands: off, set up but not confirmed (QR shown), or on (recovery codes shown). */
export const twoFactorState = async (userId: number, username: string, hotel: string): Promise<TwoFactorState> => {
	const user = await db()
		.selectFrom('users')
		.select(['two_factor_secret', 'two_factor_recovery_codes', 'two_factor_confirmed_at'])
		.where('id', '=', userId)
		.executeTakeFirstOrThrow();

	if (!user.two_factor_secret) {
		return { enabled: false, pending: false, qrSvg: null, secret: null, recoveryCodes: [] };
	}

	const secret = laravelDecrypt(user.two_factor_secret, env.appKey);
	const codes = user.two_factor_recovery_codes ? (JSON.parse(laravelDecrypt(user.two_factor_recovery_codes, env.appKey)) as string[]) : [];

	if (user.two_factor_confirmed_at) {
		return { enabled: true, pending: false, qrSvg: null, secret: null, recoveryCodes: codes };
	}

	const label = encodeURIComponent(`${hotel}:${username}`);
	const url = `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(hotel)}`;

	return { enabled: false, pending: true, qrSvg: await QRCode.toString(url, { type: 'svg', margin: 1, width: 192 }), secret, recoveryCodes: [] };
};

/** Starts the setup (Fortify's EnableTwoFactorAuthentication): a new secret and eight recovery codes, unconfirmed. */
/** The recovery codes of a player with two-factor on; shown only right after it is confirmed or after the password. */
export const recoveryCodesOf = async (userId: number): Promise<string[]> => {
	const user = await db().selectFrom('users').select(['two_factor_recovery_codes', 'two_factor_confirmed_at']).where('id', '=', userId).executeTakeFirst();

	return user?.two_factor_confirmed_at && user.two_factor_recovery_codes ? (JSON.parse(laravelDecrypt(user.two_factor_recovery_codes, env.appKey)) as string[]) : [];
};

export const enableTwoFactor = async (userId: number): Promise<void> => {
	const codes = Array.from({ length: 8 }, newRecoveryCode);

	await db()
		.updateTable('users')
		.set({
			two_factor_secret: laravelEncrypt(newTotpSecret(), env.appKey),
			two_factor_recovery_codes: laravelEncrypt(JSON.stringify(codes), env.appKey),
			two_factor_confirmed_at: null
		})
		.where('id', '=', userId)
		.execute();
};

/** Confirms the setup with a code from the app. */
export const confirmTwoFactor = async (userId: number, code: string): Promise<boolean> => {
	const user = await db().selectFrom('users').select(['two_factor_secret']).where('id', '=', userId).executeTakeFirst();

	if (!user?.two_factor_secret || verifyTotp(laravelDecrypt(user.two_factor_secret, env.appKey), code.replace(/\s/g, '')) === null) {
		return false;
	}

	await db().updateTable('users').set({ two_factor_confirmed_at: new Date() }).where('id', '=', userId).execute();

	return true;
};

export const disableTwoFactor = async (userId: number): Promise<void> => {
	await db()
		.updateTable('users')
		.set({ two_factor_secret: null, two_factor_recovery_codes: null, two_factor_confirmed_at: null })
		.where('id', '=', userId)
		.execute();
};
