import { randomUUID } from 'node:crypto';
import { sql, type Kysely, type Transaction } from 'kysely';
import type { Database } from './db/schema';
import { db } from './database';
import { env } from './env';
import { settings } from './settings';

/** The client languages the game page offers (AtomCMS config habbo.client_languages). */
export const CLIENT_LANGUAGES: Record<string, { label: string; flag: string }> = {
	it: { label: 'Italiano', flag: '/assets/images/flags/flag_icon_it.png' },
	en: { label: 'English', flag: '/assets/images/flags/flag_icon_en.png' },
	es: { label: 'Español', flag: '/assets/images/flags/flag_icon_es.png' },
	fr: { label: 'Français', flag: '/assets/images/flags/flag_icon_fr.png' },
	nl: { label: 'Nederlands', flag: '/assets/images/flags/flag_icon_nl.png' },
	de: { label: 'Deutsch', flag: '/assets/images/flags/flag_icon_de.png' },
	ar: { label: 'العربية', flag: '/assets/images/flags/flag_icon_ar.png' },
	tr: { label: 'Türkçe', flag: '/assets/images/flags/flag_icon_tr.png' }
};

export const CLIENT_LANGUAGE_COOKIE = 'client_lang';

export const resolveClientLanguage = (value: string | null | undefined): string | null => {
	const code = (value ?? '').trim().toLowerCase();
	return code in CLIENT_LANGUAGES ? code : null;
};

/**
 * Whether nitro_path may receive login tickets: a path on this site, or a URL on ORIGIN or an origin listed in
 * NITRO_ALLOWED_ORIGINS (as AtomCMS' WebsiteSettingRules ClientUrl). Anything else would hand tickets to a
 * stranger.
 */
export const clientPathAllowed = (path: string): boolean => {
	if (/[\s"'()<>\\`]/.test(path)) return false;
	if (path.startsWith('/') && !path.startsWith('//')) return true;

	try {
		const origin = new URL(path).origin;
		return origin === new URL(env.origin).origin || env.nitroAllowedOrigins.includes(origin);
	} catch {
		return false;
	}
};

/** How long after a game login ticket was made a purchase still waits (the emulator may still be logging in). */
export const LOGIN_GRACE_SECONDS = 60;

/**
 * Whether the player may be logging in to the hotel right now. The emulator reads the player's row (balance, rank)
 * when the client logs in and only marks them online a moment later; a change written in between is written back
 * over by the emulator: a purchase is undone (item and money kept), a gift lost. A login needs a ticket, and a new
 * ticket waits for the caller's lock on the player row (take it with FOR UPDATE first): so while a ticket this site
 * made is out, or one was made in the last minute, an offline player's row is not changed. `authTicket` is the
 * player's users.auth_ticket, read under that lock.
 */
export const loginUnderway = async (trx: Transaction<Database> | Kysely<Database>, userId: number, authTicket: string): Promise<boolean> => {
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

/** Notes when a ticket was made (and whether the player was in the hotel then), for expireTickets. */
const recordTicket = async (userId: number, ticket: string): Promise<void> => {
	const issued = Math.floor(Date.now() / 1000);
	await sql`INSERT INTO octane_cms_sso_tickets (user_id, ticket, issued_at, was_online)
		SELECT id, ${ticket}, ${issued}, online <> '0' FROM users WHERE id = ${userId}
		ON DUPLICATE KEY UPDATE ticket = VALUES(ticket), issued_at = VALUES(issued_at), was_online = VALUES(was_online)`
		.execute(db())
		.catch((error) => console.error('[octane-cms] SSO ticket not recorded:', (error as Error).message));
};

/**
 * Clears game login tickets that are no longer needed: used ones (the player came into the hotel after it was
 * made) and ones older than SSO_TICKET_MINUTES. The emulator only reads a ticket when the client logs in, so a
 * ticket that leaks afterwards (proxy logs, the browser history of the client address) no longer works. Only a
 * ticket this site issued and that is still on the player is cleared; returns how many were.
 */
export const expireTickets = async (nowSeconds = Math.floor(Date.now() / 1000)): Promise<number> => {
	const oldest = nowSeconds - env.ssoTicketMinutes * 60;
	const cleared = await sql`UPDATE users u JOIN octane_cms_sso_tickets s ON s.user_id = u.id AND BINARY u.auth_ticket = BINARY s.ticket
		SET u.auth_ticket = ''
		WHERE s.issued_at <= ${oldest} OR (s.was_online = 0 AND u.online <> '0')`.execute(db());
	// BINARY: an exact match, and the emulator's users table may use another collation than this site's tables.
	// Rows whose ticket is gone or replaced (cleared here, a logout, the emulator, a newer ticket) are done.
	// Kept an hour after: a purchase looks at when the last ticket was made (currency.ts, mayBeLoggingIn).
	await sql`DELETE s FROM octane_cms_sso_tickets s LEFT JOIN users u ON u.id = s.user_id AND BINARY u.auth_ticket = BINARY s.ticket
		WHERE u.id IS NULL AND s.issued_at <= ${nowSeconds - 3600}`.execute(db());
	return Number(cleared.numAffectedRows ?? 0);
};

/**
 * Clears tickets this site did not make (left from before, or from AtomCMS) on players who are not in the hotel:
 * expireTickets does not know when they were made, so they would never expire.
 */
export const clearOldTickets = async (): Promise<number> => {
	const cleared = await sql`UPDATE users u LEFT JOIN octane_cms_sso_tickets s ON s.user_id = u.id AND BINARY u.auth_ticket = BINARY s.ticket
		SET u.auth_ticket = '' WHERE u.auth_ticket <> '' AND u.online = '0' AND s.user_id IS NULL`.execute(db());
	return Number(cleared.numAffectedRows ?? 0);
};

let ticketTimer: ReturnType<typeof setInterval> | null = null;

/** Runs expireTickets every 30 seconds, and clearOldTickets at the start and every hour. */
export const startTicketTimer = (): void => {
	if (ticketTimer) return;
	let ticks = 0;
	const run = () => {
		expireTickets().catch((error) => console.error('[octane-cms] SSO ticket expiry failed:', (error as Error).message));
		if (ticks++ % 120 === 0) clearOldTickets().catch((error) => console.error('[octane-cms] clearing old SSO tickets failed:', (error as Error).message));
	};
	ticketTimer = setInterval(run, 30_000);
	ticketTimer.unref?.();
};

/** A fresh login ticket on the player (as AtomCMS' issueSso), also recording their address. */
export const issueTicket = async (userId: number, ip: string): Promise<string> => {
	const hotel = ((await settings()).get('hotel_name') ?? 'Atom').replace(/\s/g, '');

	for (let attempt = 0; attempt < 5; attempt++) {
		const ticket = `${hotel}-${randomUUID()}`;

		if (!(await db().selectFrom('users').select('id').where('auth_ticket', '=', ticket).executeTakeFirst())) {
			await db()
				.updateTable('users')
				.set({ auth_ticket: ticket, ...(ip ? { ip_current: ip.slice(0, 45) } : {}) })
				.where('id', '=', userId)
				.execute();
			await recordTicket(userId, ticket);

			return ticket;
		}
	}

	throw new Error('Failed to generate a unique SSO ticket after 5 attempts.');
};

/** The Nitro client address with the ticket (the chosen language, a room to enter), or null when nitro_path is not allowed. */
export const nitroUrl = async (userId: number, ip: string, language: string | null, room: number | null = null): Promise<string | null> => {
	const path = (await settings()).get('nitro_path') ?? '/client/nitro';

	if (!clientPathAllowed(path)) {
		console.error(`The website setting nitro_path (${path}) is not a path on this site or an allowed origin; no ticket was issued.`);
		return null;
	}

	const ticket = await issueTicket(userId, ip);
	const base = `${path.replace(/\/+$/, '')}/index.html?sso=${encodeURIComponent(ticket)}`;

	const withLanguage = language ? `${base}&lang=${encodeURIComponent(language)}` : base;

	// The Octane client enters this room after login (forward.type / forward.id).
	return room !== null && Number.isSafeInteger(room) && room > 0 ? `${withLanguage}&room=${room}` : withLanguage;
};
