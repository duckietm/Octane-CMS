import { randomBytes, timingSafeEqual } from 'node:crypto';
import { sql } from 'kysely';
import { db } from '../database';
import { env } from '../env';
import { laravelDecrypt, laravelEncrypt } from '../laravelCrypt';
import { verifyTotp } from './totp';

/** Wrong codes (app or recovery) a player may enter in FAILURE_WINDOW_SECONDS before the challenge waits. */
const MAX_FAILURES = 10;
const FAILURE_WINDOW_SECONDS = 15 * 60;

const ensureRow = (userId: number) => db().insertInto('octane_cms_two_factor').ignore().values({ user_id: userId, last_step: -1, failures: 0, window_start: 0 }).execute();

/** Seconds until this player may try codes again, or 0. Kept in the database, so a restart resets nothing. */
export const twoFactorWait = async (userId: number): Promise<number> => {
	const row = await db().selectFrom('octane_cms_two_factor').select(['failures', 'window_start']).where('user_id', '=', userId).executeTakeFirst();
	const ends = (row?.window_start ?? 0) + FAILURE_WINDOW_SECONDS;
	const now = Math.floor(Date.now() / 1000);
	return row && row.failures >= MAX_FAILURES && ends > now ? ends - now : 0;
};

const recordFailure = async (userId: number): Promise<void> => {
	await ensureRow(userId);
	const now = Math.floor(Date.now() / 1000);
	await sql`UPDATE octane_cms_two_factor
		SET failures = IF(window_start + ${FAILURE_WINDOW_SECONDS} <= ${now}, 1, failures + 1),
			window_start = IF(window_start + ${FAILURE_WINDOW_SECONDS} <= ${now}, ${now}, window_start)
		WHERE user_id = ${userId}`.execute(db());
};

const clearFailures = (userId: number) => db().updateTable('octane_cms_two_factor').set({ failures: 0 }).where('user_id', '=', userId).execute();

/**
 * Claims a time step for this player: true once per step and only for a step later than the last one accepted, so
 * a code is never accepted twice (Fortify does the same), also across restarts and several processes.
 */
const claimStep = async (userId: number, step: number): Promise<boolean> => {
	await ensureRow(userId);
	const result = await db().updateTable('octane_cms_two_factor').set({ last_step: step }).where('user_id', '=', userId).where('last_step', '<', step).executeTakeFirst();
	return Number(result.numUpdatedRows) === 1;
};

const recoveryCode = (): string => {
	const part = () => randomBytes(10).toString('base64url').replace(/[^A-Za-z0-9]/g, '').padEnd(10, 'x').slice(0, 10);
	return `${part()}-${part()}`;
};

const same = (a: string, b: string): boolean => {
	const x = Buffer.from(a);
	const y = Buffer.from(b);
	return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * Checks a two-factor code (six digits from the app) or a recovery code for a player, with the secrets AtomCMS
 * stored (Laravel-encrypted with APP_KEY). A used recovery code is replaced by a new one, as Fortify does.
 */
export const verifyTwoFactor = async (userId: number, input: { code?: string; recoveryCode?: string }): Promise<boolean> => {
	const valid = await checkTwoFactor(userId, input);
	if (valid) await clearFailures(userId);
	else await recordFailure(userId);
	return valid;
};

const checkTwoFactor = async (userId: number, input: { code?: string; recoveryCode?: string }): Promise<boolean> => {
	const user = await db()
		.selectFrom('users')
		.select(['two_factor_secret', 'two_factor_recovery_codes'])
		.where('id', '=', userId)
		.executeTakeFirst();

	if (!user?.two_factor_secret) return false;

	const code = input.code?.replace(/\s/g, '') ?? '';

	if (code) {
		const step = verifyTotp(laravelDecrypt(user.two_factor_secret, env.appKey), code);

		return step !== null && (await claimStep(userId, step));
	}

	const recovery = input.recoveryCode?.trim() ?? '';

	if (!recovery || !user.two_factor_recovery_codes) return false;

	const codes = JSON.parse(laravelDecrypt(user.two_factor_recovery_codes, env.appKey)) as unknown;

	if (!Array.isArray(codes)) return false;

	const index = codes.findIndex((stored) => typeof stored === 'string' && same(stored, recovery));

	if (index < 0) return false;

	codes[index] = recoveryCode();
	// Only when the list is still the one read above: two requests with the same code at once cannot both pass.
	const used = await db()
		.updateTable('users')
		.set({ two_factor_recovery_codes: laravelEncrypt(JSON.stringify(codes), env.appKey) })
		.where('id', '=', userId)
		.where('two_factor_recovery_codes', '=', user.two_factor_recovery_codes)
		.executeTakeFirst();

	return Number(used.numUpdatedRows) === 1;
};
