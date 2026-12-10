import { createHash, randomBytes } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import { db, ensureSchema, now } from '../database';
import type { SessionUser } from './types';

export const SESSION_COOKIE = 'octane_cms_session';

/** A login lasts 30 days, renewed on activity; a session idle for 7 days ends. */
const LIFETIME_SECONDS = 30 * 24 * 3600;
const IDLE_SECONDS = 7 * 24 * 3600;
/** last_activity is written at most once a minute per session. */
const TOUCH_SECONDS = 60;

/** Only the SHA-256 of the cookie's token is stored: a leaked sessions table logs nobody in. */
export const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex');

export const newToken = (): string => randomBytes(32).toString('base64url');

const cookieOptions = (secure: boolean) =>
	({ path: '/', httpOnly: true, sameSite: 'lax', secure, maxAge: LIFETIME_SECONDS }) as const;

export interface StartedSession {
	id: string;
}

/** Signs a user in: a new session row and cookie (a new token every login, so a planted cookie is worthless). */
export const startSession = async (
	cookies: Cookies,
	userId: number,
	request: { ip: string; userAgent: string; secure: boolean; twoFactorPassed: boolean }
): Promise<StartedSession> => {
	await ensureSchema();

	const token = newToken();
	const id = hashToken(token);
	const time = now();

	await db()
		.insertInto('octane_cms_sessions')
		.values({
			id,
			user_id: userId,
			ip_address: request.ip.slice(0, 45),
			user_agent: request.userAgent.slice(0, 255),
			two_factor_passed: request.twoFactorPassed ? 1 : 0,
			created_at: time,
			last_activity: time,
			expires_at: time + LIFETIME_SECONDS
		})
		.execute();

	cookies.set(SESSION_COOKIE, token, cookieOptions(request.secure));

	return { id };
};

export interface ResolvedSession {
	id: string;
	user: SessionUser;
	twoFactorPassed: boolean;
}

/** The session behind a cookie, or null (unknown, expired, idle too long, or the user is gone). */
export const resolveSession = async (token: string | undefined): Promise<ResolvedSession | null> => {
	if (!token || token.length > 200) {
		return null;
	}

	await ensureSchema();

	const id = hashToken(token);
	const time = now();
	const row = await db()
		.selectFrom('octane_cms_sessions as s')
		.innerJoin('users as u', 'u.id', 's.user_id')
		.select([
			's.id',
			's.last_activity',
			's.expires_at',
			's.two_factor_passed',
			'u.id as user_id',
			'u.username',
			'u.look',
			'u.motto',
			'u.rank',
			'u.credits',
			'u.pixels',
			'u.points',
			'u.online',
			'u.two_factor_confirmed_at'
		])
		.where('s.id', '=', id)
		.executeTakeFirst();

	if (!row || row.expires_at < time || row.last_activity + IDLE_SECONDS < time) {
		if (row) {
			await endSession(id);
		}

		return null;
	}

	if (row.last_activity + TOUCH_SECONDS < time) {
		await db().updateTable('octane_cms_sessions').set({ last_activity: time }).where('id', '=', id).execute();
	}

	return {
		id,
		twoFactorPassed: row.two_factor_passed === 1,
		user: {
			id: row.user_id,
			username: row.username,
			look: row.look,
			motto: row.motto,
			rank: row.rank,
			credits: row.credits,
			pixels: row.pixels,
			points: row.points,
			online: row.online !== '0',
			twoFactorEnabled: row.two_factor_confirmed_at !== null
		}
	};
};

export const endSession = async (id: string): Promise<void> => {
	await db().deleteFrom('octane_cms_sessions').where('id', '=', id).execute();
};

/** Ends every session of a user except (optionally) one, e.g. after a password change. */
export const endOtherSessions = async (userId: number, keepId?: string): Promise<void> => {
	let query = db().deleteFrom('octane_cms_sessions').where('user_id', '=', userId);

	if (keepId) {
		query = query.where('id', '!=', keepId);
	}

	await query.execute();
	// The ticket the game client signs in with is thrown away too: one copied from an address bar or a log is useless
	// after a password change or reset (the next visit to the client makes a new one).
	await db().updateTable('users').set({ auth_ticket: '' }).where('id', '=', userId).execute();
};

export const clearSessionCookie = (cookies: Cookies): void => {
	cookies.delete(SESSION_COOKIE, { path: '/' });
};
