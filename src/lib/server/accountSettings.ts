import { db } from './database';
import { LIMITS, containsFilteredWord, phpRegex } from './auth/registration';
import { checkPassword } from './auth/password';
import { dispatchCommand, rconReachable } from './rcon';
import { setting } from './settings';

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

	return { username: user.username, mail: user.mail ?? '', motto: user.motto, online: user.online !== '0', canChangeName: row?.can_change_name === '1', preferences };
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
		else if (await db().selectFrom('users').select('id').where('username', '=', input.username).where('id', '!=', userId).executeTakeFirst()) errors.username = 'The username has already been taken.';
	}

	if (Object.keys(errors).length > 0) return errors;

	const connected = await rconReachable();

	if (!connected && current.online !== '0') return { account: 'You must be offline to change your account settings' };

	if (renaming) {
		const settings = await db().selectFrom('users_settings').select('can_change_name').where('user_id', '=', userId).executeTakeFirst();

		if (settings?.can_change_name !== '1') return { username: 'You are not allowed to change your username' };
	}

	await db()
		.transaction()
		.execute(async (trx) => {
			await trx.updateTable('users').set({ mail: input.mail, motto: input.motto }).where('id', '=', userId).execute();

			if (renaming && input.username !== null) {
				await trx.updateTable('users').set({ username: input.username }).where('id', '=', userId).execute();
				await trx.updateTable('users_settings').set({ can_change_name: '0' }).where('user_id', '=', userId).execute();
			}
		});

	if (connected && input.motto !== current.motto) {
		await dispatchCommand('setmotto', { user_id: userId, motto: input.motto });
	}

	return {};
};

export const updatePreferences = async (userId: number, preferences: Preferences): Promise<void> => {
	const values = Object.fromEntries(
		Object.entries(PREFERENCES).map(([name, { column, inverted }]) => {
			const on = preferences[name as Preference];
			return [column, (inverted ? !on : on) ? '1' : '0'];
		})
	);

	const updated = await db().updateTable('users_settings').set(values).where('user_id', '=', userId).executeTakeFirst();

	if (Number(updated.numUpdatedRows) === 0 && !(await db().selectFrom('users_settings').select('user_id').where('user_id', '=', userId).executeTakeFirst())) {
		await db().insertInto('users_settings').values({ user_id: userId, can_change_name: '0', ...values } as never).execute();
	}
};

/** Removes every friendship, both directions; only while offline (the emulator keeps friends in memory). */
export const removeAllFriends = async (userId: number): Promise<number | 'online'> => {
	const user = await db().selectFrom('users').select('online').where('id', '=', userId).executeTakeFirstOrThrow();

	if (user.online !== '0') return 'online';

	const result = await db()
		.deleteFrom('messenger_friendships')
		.where((eb) => eb.or([eb('user_one_id', '=', userId), eb('user_two_id', '=', userId)]))
		.executeTakeFirst();

	return Math.floor(Number(result.numDeletedRows) / 2);
};
