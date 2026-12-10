import { createHmac, timingSafeEqual } from 'node:crypto';
import { appKeyBytes } from './laravelCrypt';
import { env } from './env';

/** A key for Octane CMS's own signatures, derived from APP_KEY (never the key itself). */
const signingKey = (): Buffer => createHmac('sha256', appKeyBytes(env.appKey)).update('octane-cms-signed-v1').digest();

const mac = (key: Buffer, purpose: string, body: string) => createHmac('sha256', key).update(`${purpose}.${body}`).digest();

/**
 * `data.signature`: the data is readable but cannot be changed or forged without APP_KEY. The purpose is part of the
 * signature, so a value signed for one use (the sign-in state) is never accepted for another (the two-factor step).
 */
export const sign = (data: object, purpose: string, key = signingKey()): string => {
	const body = Buffer.from(JSON.stringify(data)).toString('base64url');

	return `${body}.${mac(key, purpose, body).toString('base64url')}`;
};

export const unsign = <T>(value: string | undefined, purpose: string, key = signingKey()): T | null => {
	if (!value) return null;

	const [body, signature, extra] = value.split('.');

	if (!body || !signature || extra !== undefined) return null;

	const expected = mac(key, purpose, body);
	const given = Buffer.from(signature, 'base64url');

	if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

	try {
		return JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as T;
	} catch {
		return null;
	}
};
