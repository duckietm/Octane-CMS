import { randomBytes } from 'node:crypto';
import { sql, type Kysely } from 'kysely';
import type { Database } from '../db/schema';
import { ipBucket } from '../ratelimit';
import { matchesFilter, plainWord } from '../wordFilter';
import { CURRENCY_TYPE } from '../currency';
import { db, now } from '../database';
import { setting, settings } from '../settings';

/** Player limits of the Arcturus / Polaris users table (AtomCMS' PlayerConstraints). */
export const LIMITS = { username: 25, mail: 255, motto: 127, look: 256 } as const;

/** The looks a new player may pick (AtomCMS config habbo.registration_looks); nothing else is accepted. */
export const REGISTRATION_LOOKS = {
	M: [
		'hr-100-61.hd-180-1.ch-210-66.lg-270-110.sh-305-62',
		'hr-165-45.hd-208-2.ch-250-64.lg-285-82.sh-290-64',
		'hr-155-42.hd-185-1370.ch-255-82.lg-285-64.sh-290-1408'
	],
	F: [
		'hr-515-33.hd-600-1.ch-635-70.lg-716-66-62.sh-735-68',
		'hr-890-45.hd-605-2.ch-665-92.lg-695-62.sh-725-68',
		'hr-545-31.hd-620-1370.ch-660-1408.lg-3216-110.sh-907-64'
	]
} as const;

export interface RegistrationInput {
	username: string;
	mail: string;
	password: string;
	passwordConfirmation: string;
	terms: boolean;
	gender: string;
	look: string;
	betaCode: string;
	referralCode: string;
}

export type FieldErrors = Partial<Record<'username' | 'mail' | 'password' | 'terms' | 'look' | 'beta_code' | 'registration' | 'captcha', string>>;

/** A PHP regex setting ("/^[a-z]+$/i") as a JavaScript RegExp; an unreadable one falls back to the default. */
export const phpRegex = (value: string | undefined, fallback = /^[a-zA-Z0-9_.-]+$/): RegExp => {
	const match = /^\/(.*)\/([a-z]*)$/s.exec(value?.trim() ?? '');

	if (!match) return fallback;

	try {
		return new RegExp(match[1], match[2].replace(/[^imsu]/g, ''));
	} catch {
		return fallback;
	}
};

export { passwordProblems } from '../../passwordStrength';
import { passwordProblems } from '../../passwordStrength';
import { nameReserved } from '../reservedNames';
import { nameTaken } from '../userNames';

const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** What is wrong with the form of a Habbo name (empty, too long, characters the hotel does not allow), or null. */
export const usernameFormatError = (username: string, usernamePattern: RegExp): string | null => {
	if (!username) return 'The username field is required.';
	if (username.length > LIMITS.username) return `The username field must not be greater than ${LIMITS.username} characters.`;
	if (!usernamePattern.test(username)) return 'The username field format is invalid.';
	return null;
};

/** The checks that need no database: format, lengths, password strength, terms, look. */
export const validateRegistration = (input: RegistrationInput, usernamePattern: RegExp): FieldErrors => {
	const errors: FieldErrors = {};

	const usernameError = usernameFormatError(input.username, usernamePattern);
	if (usernameError) errors.username = usernameError;

	if (!input.mail) errors.mail = 'The mail field is required.';
	else if (input.mail.length > LIMITS.mail || !MAIL.test(input.mail)) errors.mail = 'The mail field must be a valid email address.';

	const problems = passwordProblems(input.password);
	if (!input.password) errors.password = 'The password field is required.';
	else if (problems.length > 0) errors.password = problems[0];
	else if (input.password !== input.passwordConfirmation) errors.password = 'The password field confirmation does not match.';
	else if (input.password.length > 200) errors.password = 'The password field must not be greater than 200 characters.';

	if (!input.terms) errors.terms = 'The terms field must be accepted.';

	const gender = input.gender === 'F' ? 'F' : 'M';
	if (input.look && !(REGISTRATION_LOOKS[gender] as readonly string[]).includes(input.look)) errors.look = 'The selected look is invalid.';

	return errors;
};

export const containsFilteredWord = async (value: string): Promise<boolean> => {
	if ((await setting('website_wordfilter_enabled')) !== '1') return false;

	return matchesFilter(value, await filteredWords());
};

/** The word filter, read at most once a minute (every message, tag and note is checked against it; a change in
 * housekeeping counts within that minute). */
let wordCache: { at: number; words: Promise<string[]> } | null = null;
const filteredWords = (): Promise<string[]> => {
	if (!wordCache || Date.now() - wordCache.at > 60_000) {
		const words = db()
			.selectFrom('website_wordfilter')
			.select('word')
			.execute()
			.then((rows) => rows.map(({ word }) => plainWord(word)).filter((word) => word !== ''));
		wordCache = { at: Date.now(), words };
		words.catch(() => (wordCache = null));
	}
	return wordCache.words;
};

/**
 * Whether a new player could take this Habbo name, for the check while it is typed: the same format and word filter
 * checks as registering, then whether a player has it. Null when the name is free; else the text to show (a
 * translation key, `:hotel` for the hotel's name). Registering checks all of it again.
 */
export const usernameProblem = async (username: string): Promise<string | null> => {
	const format = usernameFormatError(username, phpRegex(await setting('username_regex')));
	if (format) return format;
	if (await containsFilteredWord(username)) return 'You entered something that is not allowed on :hotel';
	const taken = await db().selectFrom('users').select('id').where(nameTaken(username)).executeTakeFirst();
	return taken || (await nameReserved(username)) ? 'The username has already been taken.' : null;
};

const randomCode = (length: number): string => {
	const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
	return [...randomBytes(length)].map((byte) => alphabet[byte % alphabet.length]).join('');
};

export class RegistrationError extends Error {
	constructor(public readonly errors: FieldErrors) {
		super(Object.values(errors)[0] ?? 'Registration failed');
	}
}

/**
 * The accounts registered at or last seen on this address. An IPv6 address counts by its /64 network (one home gets
 * a whole /64, so a script could otherwise take a new address for every account): the rows sharing the address'
 * first two groups are read and compared by network.
 */
export const accountsAtAddress = async (connection: Kysely<Database>, ip: string): Promise<number> => {
	if (!ip.includes(':') || /^::ffff:/i.test(ip)) {
		const plain = ip.replace(/^::ffff:/i, '');
		const row = await connection
			.selectFrom('users')
			.select((eb) => eb.fn.countAll<number>().as('count'))
			.where((eb) => eb.or([eb('ip_current', '=', plain), eb('ip_register', '=', plain), eb('ip_current', '=', ip), eb('ip_register', '=', ip)]))
			.executeTakeFirst();
		return Number(row?.count ?? 0);
	}

	const network = ipBucket(ip);
	const head = network.split(':').slice(0, 2).join(':');
	const like = `${head.replace(/[\\%_]/g, (char) => `\\${char}`)}:%`;
	const rows = await connection
		.selectFrom('users')
		.select(['ip_current', 'ip_register'])
		.where((eb) => eb.or([eb('ip_current', 'like', like), eb('ip_register', 'like', like)]))
		.limit(5000)
		.execute();
	return rows.filter((row) => (row.ip_current && ipBucket(row.ip_current) === network) || (row.ip_register && ipBucket(row.ip_register) === network)).length;
};

/**
 * The sign-up checks that do not involve the mail address (registration open, accounts per address, the name, the
 * beta code), run before a confirmation mail is sent; createPlayer runs them all again when the link is used.
 * Returns whether the address already has an account, which the caller must not show.
 */
export const checkRegistration = async (input: RegistrationInput, ip: string): Promise<{ mailTaken: boolean }> => {
	const values = await settings();
	const executor = db();

	if (values.get('disable_registration') === '1') throw new RegistrationError({ registration: 'Registration is disabled.' });
	if ((await accountsAtAddress(executor, ip)) >= (Number(values.get('max_accounts_per_ip')) || 99)) {
		throw new RegistrationError({ registration: 'You have reached the max amount of allowed account' });
	}
	if ((await executor.selectFrom('users').select('id').where(nameTaken(input.username)).executeTakeFirst()) || (await nameReserved(input.username, 0, executor))) {
		throw new RegistrationError({ username: 'The username has already been taken.' });
	}
	if (values.get('requires_beta_code') === '1') {
		const code = await executor.selectFrom('website_beta_codes').select('id').where('code', '=', input.betaCode).where('user_id', 'is', null).executeTakeFirst();
		if (!code) throw new RegistrationError({ beta_code: 'The beta code is invalid.' });
	}

	return { mailTaken: (await executor.selectFrom('users').select('id').where('mail', '=', input.mail).executeTakeFirst()) !== undefined };
};

/** The most credits, duckets or diamonds a new player can start with (the columns hold about twice this). */
export const MAX_START_AMOUNT = 1_000_000_000;

/** A start_ setting as an amount: 0 is a choice (none), an empty or unreadable value gives the fallback. */
export const startAmount = (value: string | undefined, fallback: number): number => {
	const text = (value ?? '').trim();
	return /^\d+$/.test(text) ? Math.min(Number(text), MAX_START_AMOUNT) : fallback;
};

/**
 * Creates the player as AtomCMS' CreateNewUser does: registration open, at most max_accounts_per_ip accounts per
 * address, unique name and mail, beta code claimed when required, the hotel's starting values, a referral code,
 * and the referrer credited unless both accounts share an address. One registration at a time (a MySQL lock), so
 * two requests cannot both pass the checks.
 */
export const createPlayer = async (input: RegistrationInput, passwordHash: string, ip: string): Promise<number> => {
	const values = await settings();

	return db().connection().execute(async (connection) => {
		const lock = await sql<{ locked: number | null }>`SELECT GET_LOCK('octane_cms_registration', 10) AS locked`.execute(connection);

		if (Number(lock.rows[0]?.locked) !== 1) {
			throw new RegistrationError({ registration: 'The hotel is busy, please try again.' });
		}

		try {
			if (values.get('disable_registration') === '1') {
				throw new RegistrationError({ registration: 'Registration is disabled.' });
			}

			if ((await accountsAtAddress(connection, ip)) >= (Number(values.get('max_accounts_per_ip')) || 99)) {
				throw new RegistrationError({ registration: 'You have reached the max amount of allowed account' });
			}

			if ((await connection.selectFrom('users').select('id').where(nameTaken(input.username)).executeTakeFirst()) || (await nameReserved(input.username, 0, connection))) {
				throw new RegistrationError({ username: 'The username has already been taken.' });
			}

			if (await connection.selectFrom('users').select('id').where('mail', '=', input.mail).executeTakeFirst()) {
				throw new RegistrationError({ mail: 'The mail has already been taken.' });
			}

			return await connection.transaction().execute(async (trx) => {
				const time = now();
				const look = (input.look || values.get('start_look') || REGISTRATION_LOOKS.M[0]).slice(0, LIMITS.look);
				const inserted = await trx
					.insertInto('users')
					.values({
						username: input.username,
						mail: input.mail,
						password: passwordHash,
						account_created: time,
						last_login: time,
						motto: (values.get('start_motto') || 'Welcome to the hotel!').slice(0, LIMITS.motto),
						look,
						gender: input.gender === 'F' ? 'F' : 'M',
						credits: startAmount(values.get('start_credits'), 1000),
						ip_register: ip,
						ip_current: ip,
						home_room: Number(values.get('hotel_home_room')) || 0
					})
					.executeTakeFirstOrThrow();
				const userId = Number(inserted.insertId);

				await trx.updateTable('users').set({ referral_code: `${userId}${randomCode(8)}` }).where('id', '=', userId).execute();

				for (const currency of ['duckets', 'diamonds'] as const) {
					const amount = startAmount(values.get(`start_${currency}`), 0);
					if (amount > 0) await trx.insertInto('users_currency').values({ user_id: userId, type: CURRENCY_TYPE[currency], amount }).onDuplicateKeyUpdate({ amount }).execute();
				}

				if (values.get('requires_beta_code') === '1') {
					const claimed = await trx
						.updateTable('website_beta_codes')
						.set({ user_id: userId, updated_at: new Date() })
						.where('code', '=', input.betaCode)
						.where('user_id', 'is', null)
						.executeTakeFirst();

					if (Number(claimed.numUpdatedRows) !== 1) {
						throw new RegistrationError({ beta_code: 'The beta code is invalid.' });
					}
				}

				if (input.referralCode) {
					const referrer = await trx
						.selectFrom('users')
						.select(['id', 'ip_current', 'ip_register'])
						.where('referral_code', '=', input.referralCode)
						.forUpdate()
						.executeTakeFirst();

					// Compared by network (an IPv6 home has a whole /64), and one referral per network per referrer: alts made
					// from one place do not earn the reward.
					const bucket = ipBucket(ip);
					const earlier = referrer
						? await trx.selectFrom('referrals').select('referred_user_ip').where('user_id', '=', referrer.id).orderBy('id', 'desc').limit(2000).execute()
						: [];
					const fresh =
						referrer !== undefined &&
						ipBucket(referrer.ip_current ?? '') !== bucket &&
						ipBucket(referrer.ip_register ?? '') !== bucket &&
						!earlier.some((row) => ipBucket(row.referred_user_ip ?? '') === bucket);

					if (referrer && referrer.id !== userId && fresh) {
						const stamp = new Date();
						// Read before the transaction: here it would wait for a second connection. With a play time set, the referral waits (countReferrals) until the new player has played.
						const waits = (Number(values.get('referral_min_online_minutes')) || 0) > 0;
						await trx.insertInto('referrals').values({ user_id: referrer.id, referred_user_id: userId, referred_user_ip: ip, counted: waits ? 0 : 1, created_at: stamp, updated_at: stamp }).execute();
						if (waits) return userId;

						const updated = await trx
							.updateTable('user_referrals')
							.set((eb) => ({ referrals_total: eb('referrals_total', '+', 1), updated_at: stamp }))
							.where('user_id', '=', referrer.id)
							.executeTakeFirst();

						if (Number(updated.numUpdatedRows) === 0) {
							await trx.insertInto('user_referrals').values({ user_id: referrer.id, referrals_total: 1, created_at: stamp, updated_at: stamp }).execute();
						}
					}
				}

				return userId;
			});
		} finally {
			await sql`SELECT RELEASE_LOCK('octane_cms_registration')`.execute(connection);
		}
	});
};
