import { createHash, randomBytes } from 'node:crypto';
import { db } from '../database';
import { env } from '../env';
import { escapeHtml, sendMail } from '../mail';
import { hit } from '../ratelimit';
import { checkRegistration, createPlayer, RegistrationError, type RegistrationInput } from './registration';

/**
 * Sign-up confirmed by mail. The form's answer is the same whether the address is free or already has an account
 * ("check your mail"), so the form cannot be used to find out who plays here:
 * - a free address gets a link; the account is made when it is opened (confirmRegistration);
 * - an address with an account gets a note that someone tried to sign up with it, and where to reset the password.
 * Used when mail is set up (MAIL_HOST); without it the form makes the account at once, as before.
 */

/** How long a confirmation link works. */
export const PENDING_HOURS = 24;

/** Mails one address gets from the sign-up form per hour (either kind), so the form cannot flood a mailbox. */
const MAILS_PER_ADDRESS = 3;

const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex');

export interface SignUpMailTexts {
	confirm: { subject: string; heading: string; body: string; button: string };
	taken: { subject: string; heading: string; body: string; button: string };
}

const mailWith = (to: string, texts: SignUpMailTexts['confirm'], url: string) =>
	sendMail({
		to,
		subject: texts.subject,
		text: `${texts.heading}\n\n${texts.body}\n${url}\n`,
		html: `<h1>${escapeHtml(texts.heading)}</h1><p>${escapeHtml(texts.body)}</p><p><a href="${escapeHtml(url)}">${escapeHtml(texts.button)}</a></p>`
	});

/**
 * Checks the sign-up (everything but the mail address: RegistrationError as before) and then mails the address
 * a confirmation link, or, when it already has an account, a note. The mail is sent after the answer: it takes as
 * long either way, and a failing mail server does not show.
 */
export const startRegistration = async (input: RegistrationInput, passwordHash: string, ip: string, texts: SignUpMailTexts): Promise<void> => {
	const { mailTaken } = await checkRegistration(input, ip);
	const send = hit(`register-mail:${input.mail.toLowerCase()}`, MAILS_PER_ADDRESS, 3_600_000);

	await db()
		.deleteFrom('octane_cms_pending_registrations')
		.where('created_at', '<', Math.floor(Date.now() / 1000) - PENDING_HOURS * 3600)
		.execute();

	if (mailTaken) {
		if (send) void mailWith(input.mail, texts.taken, `${env.origin}/forgot-password`).catch((error) => console.error('Sign-up note mail failed', error));
		return;
	}

	// No mail goes out any more this hour: a new link would reach nobody, and making it would void the one that did.
	if (!send) return;

	const token = randomBytes(32).toString('base64url');
	// One waiting sign-up per address: a new one replaces the old link.
	await db().deleteFrom('octane_cms_pending_registrations').where('mail', '=', input.mail).execute();
	await db()
		.insertInto('octane_cms_pending_registrations')
		.values({
			token: hashToken(token),
			mail: input.mail,
			username: input.username,
			password: passwordHash,
			gender: input.gender === 'F' ? 'F' : 'M',
			look: input.look,
			beta_code: input.betaCode,
			referral_code: input.referralCode,
			ip,
			created_at: Math.floor(Date.now() / 1000)
		})
		.execute();

	void mailWith(input.mail, texts.confirm, `${env.origin}/register/confirm/${token}`).catch((error) => console.error('Sign-up confirmation mail failed', error));
};

export type ConfirmResult = { ok: true; userId: number } | { ok: false; reason: 'expired' | 'username' | 'mail' | 'limit' | 'beta' | 'disabled' | 'busy' };

/** Why a sign-up could not be finished, from createPlayer's error. */
const reasonOf = (error: RegistrationError): Exclude<ConfirmResult, { ok: true }>['reason'] => {
	if (error.errors.username) return 'username';
	if (error.errors.mail) return 'mail';
	if (error.errors.beta_code) return 'beta';
	const text = error.errors.registration ?? '';
	if (text.includes('disabled')) return 'disabled';
	if (text.includes('busy')) return 'busy';
	return 'limit';
};

/** Makes the account of a confirmation link: once (the link is used up), within PENDING_HOURS. */
export const confirmRegistration = async (token: string): Promise<ConfirmResult> => {
	if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return { ok: false, reason: 'expired' };

	const row = await db().selectFrom('octane_cms_pending_registrations').selectAll().where('token', '=', hashToken(token)).executeTakeFirst();
	if (!row || row.created_at < Math.floor(Date.now() / 1000) - PENDING_HOURS * 3600) return { ok: false, reason: 'expired' };

	// Used up first: two clicks at once make one account.
	const taken = await db().deleteFrom('octane_cms_pending_registrations').where('token', '=', row.token).executeTakeFirst();
	if (Number(taken.numDeletedRows) !== 1) return { ok: false, reason: 'expired' };

	const input: RegistrationInput = {
		username: row.username,
		mail: row.mail,
		password: '',
		passwordConfirmation: '',
		terms: true,
		gender: row.gender,
		look: row.look,
		betaCode: row.beta_code,
		referralCode: row.referral_code
	};

	try {
		return { ok: true, userId: await createPlayer(input, row.password, row.ip) };
	} catch (error) {
		if (error instanceof RegistrationError) return { ok: false, reason: reasonOf(error) };
		throw error;
	}
};
