import { createHash, randomBytes } from 'node:crypto';
import { sql, type Kysely } from 'kysely';
import { db } from '../database';
import type { Database } from '../db/schema';
import { env } from '../env';
import { escapeHtml, mailConfigured, sendMail } from '../mail';
import { hit } from '../ratelimit';

/**
 * Checking that a player's mail address is theirs (users.mail_verified, the emulator's own flag). A player asks for a
 * link from their account settings; opening it marks the address verified. The link:
 * - works once and for VALID_HOURS; only its hash is stored (octane_cms_mail_verifications, one per player);
 * - is for the address it was sent to: if the player changed their address since, it does nothing.
 * An address is verified as well when a sign-up confirmed by mail makes the account, and stops being verified when it
 * changes (account settings or the housekeeping). Needs mail to be set up (MAIL_HOST).
 */

export const VALID_HOURS = 24;
/** Links one player may ask for per hour, so the button cannot flood a mailbox. */
const MAILS_PER_HOUR = 3;

const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex');
const nowSeconds = () => Math.floor(Date.now() / 1000);

export const isVerificationToken = (token: string): boolean => /^[A-Za-z0-9_-]{43}$/.test(token);

export interface VerificationMailTexts {
	subject: string;
	heading: string;
	body: string;
	button: string;
}

export interface MailCheck {
	/** Mail is set up, so a link can be sent. */
	available: boolean;
	verified: boolean;
	/** The player has an address at all. */
	hasMail: boolean;
}

export const mailCheck = async (userId: number): Promise<MailCheck> => {
	const row = await db().selectFrom('users').select(['mail', 'mail_verified']).where('id', '=', userId).executeTakeFirst();
	return { available: mailConfigured(), verified: row?.mail_verified === '1', hasMail: !!row?.mail };
};

export type SendResult = 'sent' | 'verified' | 'unavailable' | 'noMail' | 'limit';

/** Mails the player a link for their current address (a new one replaces any earlier link). */
export const sendVerification = async (userId: number, texts: VerificationMailTexts): Promise<SendResult> => {
	if (!mailConfigured()) return 'unavailable';
	const row = await db().selectFrom('users').select(['mail', 'mail_verified']).where('id', '=', userId).executeTakeFirst();
	if (!row?.mail) return 'noMail';
	if (row.mail_verified === '1') return 'verified';
	if (!hit(`verify-mail:${userId}`, MAILS_PER_HOUR, 3_600_000)) return 'limit';

	const token = randomBytes(32).toString('base64url');
	await sql`INSERT INTO octane_cms_mail_verifications (user_id, mail, token, created_at) VALUES (${userId}, ${row.mail}, ${hashToken(token)}, ${nowSeconds()})
		ON DUPLICATE KEY UPDATE mail = VALUES(mail), token = VALUES(token), created_at = VALUES(created_at)`.execute(db());

	const url = `${env.origin}/verify-mail/${token}`;
	// Sent after the answer: a slow or failing mail server does not hold up the page.
	void sendMail({
		to: row.mail,
		subject: texts.subject,
		text: `${texts.heading}\n\n${texts.body}\n${url}\n`,
		html: `<h1>${escapeHtml(texts.heading)}</h1><p>${escapeHtml(texts.body)}</p><p><a href="${escapeHtml(url)}">${escapeHtml(texts.button)}</a></p>`
	}).catch((error) => console.error('Mail verification mail failed', error));
	return 'sent';
};

export type ConfirmResult = 'verified' | 'expired' | 'changed';

/** Opens a link: used up at once; marks the address verified if it is still the player's address. */
export const confirmVerification = async (token: string): Promise<ConfirmResult> => {
	if (!isVerificationToken(token)) return 'expired';
	const hash = hashToken(token);
	const row = (await sql<{ user_id: number; mail: string; created_at: number }>`SELECT user_id, mail, created_at FROM octane_cms_mail_verifications WHERE token = ${hash}`.execute(db())).rows[0];
	if (!row) return 'expired';
	// Used up first: two clicks at once count once.
	const taken = await sql`DELETE FROM octane_cms_mail_verifications WHERE token = ${hash}`.execute(db());
	if (Number(taken.numAffectedRows ?? 0) !== 1) return 'expired';
	if (row.created_at < nowSeconds() - VALID_HOURS * 3600) return 'expired';

	const done = await db().updateTable('users').set({ mail_verified: '1' }).where('id', '=', row.user_id).where('mail', '=', row.mail).executeTakeFirst();
	return Number(done.numUpdatedRows) === 1 ? 'verified' : 'changed';
};

/** A sign-up confirmed by mail made this account: its address is proven. */
export const markVerified = async (userId: number): Promise<void> => {
	await db().updateTable('users').set({ mail_verified: '1' }).where('id', '=', userId).execute();
};

/** The address changed: it is not verified any more, and an earlier link is void. */
export const mailChanged = async (userId: number, executor: Kysely<Database> = db()): Promise<void> => {
	await executor.updateTable('users').set({ mail_verified: '0' }).where('id', '=', userId).execute();
	await sql`DELETE FROM octane_cms_mail_verifications WHERE user_id = ${userId}`.execute(executor);
};
