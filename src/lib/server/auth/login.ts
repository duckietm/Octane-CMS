import type { Cookies, RequestEvent } from '@sveltejs/kit';
import { translate } from '../i18n/translate';
import { sql } from 'kysely';
import { db, now } from '../database';
import { hit, hitsOf, ipBucket } from '../ratelimit';
import { sign, unsign } from '../signed';
import { checkPassword, hashPassword } from './password';
import { startSession } from './session';
import { playerHome } from '../themeSettings';
import { storedUserName } from '../userNames';

export const TWO_FACTOR_COOKIE = 'octane_cms_two_factor';
/** How long a password-checked login may wait for its two-factor code. */
const TWO_FACTOR_SECONDS = 5 * 60;

/** Wrong passwords per account (from any address) before its logins wait. */
const LOGIN_FAILURES_PER_ACCOUNT = 30;
const LOGIN_FAILURE_WINDOW_MS = 15 * 60_000;

/**
 * Whether a real account has had LOGIN_FAILURES_PER_ACCOUNT wrong passwords in the window. Counted in the database
 * (as the two-factor codes): the in-memory count drops its oldest names under a flood, and this one does not.
 */
const accountLocked = async (userId: number): Promise<boolean> => {
	const row = await db()
		.selectFrom('octane_cms_login_failures')
		.select(['failures', 'window_start'])
		.where('user_id', '=', userId)
		.executeTakeFirst()
		.catch(() => undefined);
	return row !== undefined && Number(row.failures) >= LOGIN_FAILURES_PER_ACCOUNT && Number(row.window_start) * 1000 + LOGIN_FAILURE_WINDOW_MS > Date.now();
};

const recordAccountFailure = async (userId: number): Promise<void> => {
	const nowSeconds = Math.floor(Date.now() / 1000);
	const window = LOGIN_FAILURE_WINDOW_MS / 1000;
	await db().insertInto('octane_cms_login_failures').ignore().values({ user_id: userId, failures: 0, window_start: nowSeconds }).execute();
	await sql`UPDATE octane_cms_login_failures
		SET failures = IF(window_start + ${window} <= ${nowSeconds}, 1, failures + 1),
			window_start = IF(window_start + ${window} <= ${nowSeconds}, ${nowSeconds}, window_start)
		WHERE user_id = ${userId}`.execute(db());
};

export type LoginResult = { ok: true; redirect: string } | { ok: false; status: number; message: string };

interface PendingTwoFactor {
	uid: number;
	exp: number;
}

/**
 * Marks this browser as one that logged in to these accounts (the last few), signed so it cannot be made up. It
 * opens nothing by itself: it only lets the browser keep trying its password while the account's logins wait.
 */
export const KNOWN_DEVICE_COOKIE = 'octane_cms_known';
const KNOWN_DEVICE_SECONDS = 180 * 24 * 60 * 60;

const knownAccounts = (cookies: Cookies): number[] => {
	const value = unsign<{ ids: unknown }>(cookies.get(KNOWN_DEVICE_COOKIE), 'known-device');
	return Array.isArray(value?.ids) ? value.ids.filter((id): id is number => Number.isInteger(id)).slice(0, 5) : [];
};

const knownDevice = (cookies: Cookies, userId: number): boolean => knownAccounts(cookies).includes(userId);

const rememberDevice = (cookies: Cookies, userId: number, secure: boolean): void => {
	const ids = [userId, ...knownAccounts(cookies).filter((id) => id !== userId)].slice(0, 5);
	cookies.set(KNOWN_DEVICE_COOKIE, sign({ ids }, 'known-device'), { path: '/', httpOnly: true, sameSite: 'lax', secure, maxAge: KNOWN_DEVICE_SECONDS });
};

export const clientIp = (event: RequestEvent): string => {
	try {
		return event.getClientAddress();
	} catch {
		return '';
	}
};

export const isSecure = (event: RequestEvent): boolean => event.url.protocol === 'https:';

/** Starts the signed-in session and records the login on the player (last_login, ip_current). */
export const completeLogin = async (event: RequestEvent, userId: number, twoFactorPassed: boolean): Promise<void> => {
	const ip = clientIp(event);

	await startSession(event.cookies, userId, {
		ip,
		userAgent: event.request.headers.get('user-agent') ?? '',
		secure: isSecure(event),
		twoFactorPassed
	});

	rememberDevice(event.cookies, userId, isSecure(event));

	await db()
		.updateTable('users')
		.set({ last_login: now(), ...(ip ? { ip_current: ip.slice(0, 45) } : {}) })
		.where('id', '=', userId)
		.execute();
};

/**
 * Username + password, as AtomCMS (Fortify) checks them: five attempts a minute per username and address, the
 * same answer for an unknown name and a wrong password, and a two-factor step for players who turned it on.
 */
export const login = async (event: RequestEvent, username: string, password: string): Promise<LoginResult> => {
	const t = (text: string, replacements?: Record<string, string | number>) => translate(event.locals.locale, text, replacements);
	const ip = clientIp(event);

	if (!username || !password || username.length > 50 || password.length > 200) {
		return { ok: false, status: 400, message: t('These credentials do not match our records.') };
	}

	// Per address too, so one machine cannot try a password against many names (credential stuffing).
	if (!hit(`login-ip:${ipBucket(ip)}`, 20, 60_000)) {
		return { ok: false, status: 429, message: t('Too many login attempts. Please try again in :seconds seconds.', { seconds: 60 }) };
	}

	if (!hit(`login:${username.toLowerCase()}|${ipBucket(ip)}`, 5, 60_000)) {
		return { ok: false, status: 429, message: t('Too many login attempts. Please try again in :seconds seconds.', { seconds: 60 }) };
	}

	// Per account over every address: a botnet guessing one player's password gets at most this many wrong tries.
	const failuresKey = `login-fail:${username.toLowerCase()}`;

	const found = await db()
		.selectFrom('users')
		.select(['id', 'username', 'password', 'two_factor_secret', 'two_factor_confirmed_at', 'ip_current', 'ip_register'])
		.where('username', '=', await storedUserName(username))
		.executeTakeFirst();
	// The database compares names loosely (accents, some special characters): "àdmin" finds "admin". Only the name as
	// it is written counts, so the limits above (kept per typed name) cannot be dodged with look-alike spellings.
	const user = found && found.username.toLowerCase() === username.toLowerCase() ? found : undefined;
	const locked = hitsOf(failuresKey, LOGIN_FAILURE_WINDOW_MS) >= LOGIN_FAILURES_PER_ACCOUNT || (user !== undefined && (await accountLocked(user.id)));

	// That wait must not lock the player out too: anyone could keep it going with wrong passwords on their name.
	// A browser that logged in to this account before (its cookie), or the address the player last used, still
	// gets in, under a count of its own. Everyone else gets the same answer whether the name exists or not.
	let failuresCount = failuresKey;
	if (locked) {
		const known = user !== undefined && (knownDevice(event.cookies, user.id) || (ip !== '' && (ip === user.ip_current || ip === user.ip_register)));
		failuresCount = `login-fail-known:${username.toLowerCase()}|${ipBucket(ip)}`;
		if (!known || hitsOf(failuresCount, LOGIN_FAILURE_WINDOW_MS) >= LOGIN_FAILURES_PER_ACCOUNT) {
			return { ok: false, status: 429, message: t('Too many login attempts. Please try again in :seconds seconds.', { seconds: LOGIN_FAILURE_WINDOW_MS / 1000 }) };
		}
	}

	const check = await checkPassword(password, user?.password);

	if (!user || !check.valid) {
		hit(failuresCount, LOGIN_FAILURES_PER_ACCOUNT, LOGIN_FAILURE_WINDOW_MS);
		if (!locked && user) await recordAccountFailure(user.id).catch(() => undefined);
		return { ok: false, status: 400, message: t('These credentials do not match our records.') };
	}

	if (check.rehash) {
		await db().updateTable('users').set({ password: await hashPassword(password) }).where('id', '=', user.id).execute();
	}

	if (user.two_factor_secret && user.two_factor_confirmed_at) {
		setPendingTwoFactor(event.cookies, user.id, isSecure(event));

		return { ok: true, redirect: '/two-factor-challenge' };
	}

	await completeLogin(event, user.id, false);

	return { ok: true, redirect: playerHome() };
};

/** A page of this site to go back to after logging in ("/shop"), or null for anything else (other sites, "//host"). */
export const safeNext = (value: unknown): string | null =>
	typeof value === 'string' && /^\/(?![\/\\])[^\s\\]{0,200}$/.test(value) && !value.startsWith('/login') ? value : null;

export const setPendingTwoFactor = (cookies: Cookies, userId: number, secure: boolean): void => {
	cookies.set(TWO_FACTOR_COOKIE, sign({ uid: userId, exp: now() + TWO_FACTOR_SECONDS } satisfies PendingTwoFactor, 'two-factor'), {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure,
		maxAge: TWO_FACTOR_SECONDS
	});
};

/** The player whose password was checked and who still owes the two-factor code, or null. */
export const pendingTwoFactor = (cookies: Cookies): number | null => {
	const pending = unsign<PendingTwoFactor>(cookies.get(TWO_FACTOR_COOKIE), 'two-factor');

	return pending && Number.isInteger(pending.uid) && pending.exp > now() ? pending.uid : null;
};

export const clearPendingTwoFactor = (cookies: Cookies): void => {
	cookies.delete(TWO_FACTOR_COOKIE, { path: '/' });
};
