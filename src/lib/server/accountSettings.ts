import { sql } from 'kysely';
import { db } from './database';
import { LIMITS, containsFilteredWord, phpRegex } from './auth/registration';
import { checkPassword } from './auth/password';
import { dispatchCommand, rconReachable } from './rcon';
import { setting } from './settings';
import { loginUnderway } from './client';
import { mailChanged } from './auth/mailVerification';
import { nameReserved, reserveName } from './reservedNames';
import { nameTaken } from './userNames';

/**
 * Account settings as AtomCMS' UpdateAccountSettings: mail, motto and (when the emulator granted a rename)
 * username; the hotel's switches in users_settings; removing every friend.
 */

/** users_settings columns per preference; `inverted` columns store "block" where the page asks "allow". */
export const PREFERENCES = {
	friend_requests: { column: 'block_friendrequests', inverted: true },
	room_invites: { column: 'block_roominvites', inverted: true },
	following: { column: 'block_following', inverted: true },
	camera_follow: { column: 'block_camera_follow', inverted: true },
	old_chat: { column: 'old_chat', inverted: false }
} as const;

export type Preference = keyof typeof PREFERENCES;
export type Preferences = Record<Preference, boolean>;

export interface AccountState {
	username: string;
	mail: string;
	motto: string;
	online: boolean;
	canChangeName: boolean;
	preferences: Preferences;
}

export const accountState = async (userId: number): Promise<AccountState> => {
	const [user, row] = await Promise.all([
		db().selectFrom('users').select(['username', 'mail', 'motto', 'online']).where('id', '=', userId).executeTakeFirstOrThrow(),
		db().selectFrom('users_settings').selectAll().where('user_id', '=', userId).executeTakeFirst()
	]);
	const preferences = Object.fromEntries(
		Object.entries(PREFERENCES).map(([name, { column, inverted }]) => {
			const on = row?.[column] === '1';
			return [name, inverted ? !on : on];
		})
	) as Preferences;

	return { username: user.username, mail: user.mail ?? '', motto: user.motto, online: user.online !== '0', canChangeName: row?.allow_name_change === '1', preferences };
};

export type AccountErrors = Partial<Record<'account' | 'username' | 'mail' | 'motto' | 'current_password', string>>;

export interface AccountInput {
	username: string | null;
	mail: string;
	motto: string;
	currentPassword: string;
}

const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Validates and saves; returns the errors (empty when saved). */
export const updateAccount = async (userId: number, input: AccountInput): Promise<AccountErrors> => {
	const current = await db().selectFrom('users').select(['username', 'mail', 'motto', 'online', 'password']).where('id', '=', userId).executeTakeFirstOrThrow();
	const errors: AccountErrors = {};
	const hotelName = await setting('hotel_name', 'the hotel');
	const filtered = `You entered something that is not allowed on ${hotelName}`;

	if (!input.mail || input.mail.length > LIMITS.mail || !MAIL.test(input.mail)) errors.mail = 'The mail field must be a valid email address.';
	else if (await containsFilteredWord(input.mail)) errors.mail = filtered;
	// Changing the mail address (what a password reset goes to) needs the current password, asked before the
	// address is looked up: without it this form would tell anyone logged in which addresses have an account.
	else if (input.mail !== current.mail && !(await checkPassword(input.currentPassword, current.password)).valid) errors.current_password = 'The password is incorrect.';
	else if (input.mail !== current.mail && (await db().selectFrom('users').select('id').where('mail', '=', input.mail).where('id', '!=', userId).executeTakeFirst())) {
		errors.mail = 'The mail has already been taken.';
	}

	if (input.motto.length > LIMITS.motto) errors.motto = `The motto field must not be greater than ${LIMITS.motto} characters.`;
	else if (input.motto && (await containsFilteredWord(input.motto))) errors.motto = filtered;

	const renaming = input.username !== null && input.username !== current.username;

	if (renaming && input.username !== null) {
		const pattern = phpRegex(await setting('username_regex'));

		if (input.username.length < 3 || input.username.length > LIMITS.username || !pattern.test(input.username)) errors.username = 'The username field format is invalid.';
		else if (await containsFilteredWord(input.username)) errors.username = filtered;
		else if (await db().selectFrom('users').select('id').where(nameTaken(input.username)).where('id', '!=', userId).executeTakeFirst()) errors.username = 'The username has already been taken.';
		else if (await nameReserved(input.username, userId)) errors.username = 'The username has already been taken.';
	}

	if (Object.keys(errors).length > 0) return errors;

	const connected = await rconReachable();

	if (!connected && current.online !== '0') return { account: 'You must be offline to change your account settings' };

	const refused = await db()
		.transaction()
		.execute(async (trx): Promise<AccountErrors | null> => {
			// Locked: no game ticket (so no login) can start while this is saved. The emulator reads the player's row
			// when they log in and writes it back later: a change made in between would be lost.
			const row = await trx.selectFrom('users').select(['online', 'auth_ticket']).where('id', '=', userId).forUpdate().executeTakeFirstOrThrow();
			if (row.online === '0' && (await loginUnderway(trx, userId, row.auth_ticket ?? ''))) return { account: 'You are entering the hotel right now. Leave the hotel and try again in a minute.' };
			if (!connected && row.online !== '0') return { account: 'You must be offline to change your account settings' };

			if (renaming && input.username !== null) {
				// The emulator keeps the name of a player in the hotel in memory.
				if (row.online !== '0') return { username: 'You must be offline to change your username' };
				// Used up here, once: two saves at the same time cannot both rename.
				const allowed = await trx.updateTable('users_settings').set({ allow_name_change: '0' }).where('user_id', '=', userId).where('allow_name_change', '=', '1').executeTakeFirst();
				if (Number(allowed.numUpdatedRows) !== 1) return { username: 'You are not allowed to change your username' };
				await trx.updateTable('users').set({ username: input.username }).where('id', '=', userId).execute();
				// As the hotel does it: the player's rooms show the new name, and staff can look the old one up.
				await sql`UPDATE rooms SET owner_name = ${input.username} WHERE owner_id = ${userId}`.execute(trx);
				await sql`INSERT INTO namechange_log (user_id, old_name, new_name, timestamp) VALUES (${userId}, ${current.username}, ${input.username}, ${Math.floor(Date.now() / 1000)})`.execute(trx);
				await reserveName(trx, userId, current.username, input.username);
			}

			await trx.updateTable('users').set({ mail: input.mail, motto: input.motto }).where('id', '=', userId).execute();
			if (input.mail !== current.mail) await mailChanged(userId, trx);
			return null;
		});

	if (refused) return refused;

	if (connected && input.motto !== current.motto) {
		await dispatchCommand('setmotto', { user_id: userId, motto: input.motto });
	}

	return {};
};

/**
 * Saves the preferences; only while offline: the emulator keeps a player's settings in memory while they are in the
 * hotel and writes them back when they leave, over what was saved here.
 */
export const updatePreferences = async (userId: number, preferences: Preferences): Promise<'online' | 'entering' | null> => {
	const values = Object.fromEntries(
		Object.entries(PREFERENCES).map(([name, { column, inverted }]) => {
			const on = preferences[name as Preference];
			return [column, (inverted ? !on : on) ? '1' : '0'];
		})
	);

	return db()
		.transaction()
		.execute(async (trx) => {
			const row = await trx.selectFrom('users').select(['online', 'auth_ticket']).where('id', '=', userId).forUpdate().executeTakeFirstOrThrow();
			if (row.online !== '0') return 'online';
			if (await loginUnderway(trx, userId, row.auth_ticket ?? '')) return 'entering';

			const updated = await trx.updateTable('users_settings').set(values).where('user_id', '=', userId).executeTakeFirst();

			if (Number(updated.numUpdatedRows) === 0 && !(await trx.selectFrom('users_settings').select('user_id').where('user_id', '=', userId).executeTakeFirst())) {
				await trx.insertInto('users_settings').values({ user_id: userId, ...values } as never).execute();
			}
			return null;
		});
};

/** Removes every friendship, both directions; only while offline (the emulator keeps friends in memory). */
export const removeAllFriends = async (userId: number): Promise<number | 'online' | 'entering'> =>
	db()
		.transaction()
		.execute(async (trx) => {
			const user = await trx.selectFrom('users').select(['online', 'auth_ticket']).where('id', '=', userId).forUpdate().executeTakeFirstOrThrow();

			if (user.online !== '0') return 'online';
			// A player logging in right now gets the friends list from before (checked under the lock, see loginUnderway).
			if (await loginUnderway(trx, userId, user.auth_ticket ?? '')) return 'entering';

			const result = await trx
				.deleteFrom('messenger_friendships')
				.where((eb) => eb.or([eb('user_one_id', '=', userId), eb('user_two_id', '=', userId)]))
				.executeTakeFirst();

			return Math.floor(Number(result.numDeletedRows) / 2);
		});
