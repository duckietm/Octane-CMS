import { beforeEach, describe, expect, it, vi } from 'vitest';
import { askedDatabase, type Answer } from './askedDatabase';

/** Another name is taken with what the hotel gives for it (allow_name_change), once, and as the hotel does it. */
const state = vi.hoisted(() => ({ allowed: 1 }));

const hotel = askedDatabase((query): Answer | undefined => {
	if (query.sql.includes('from `users_settings`')) return [{ allow_name_change: '1' }];
	if (query.sql.startsWith('update `users_settings`')) return state.allowed;
	if (query.sql.startsWith('select') && query.sql.includes('`motto`')) return [{ username: 'Old', mail: 'a@b.nl', motto: '', online: '0', password: '' }];
	if (query.sql.includes('for update')) return [{ online: '0', auth_ticket: '' }];
	return [];
});

vi.mock('./database', () => ({ db: () => hotel.database }));
vi.mock('./rcon', () => ({ rconReachable: async () => true, dispatchCommand: async () => undefined }));
vi.mock('./settings', () => ({ setting: async () => '/^[a-z]+$/i' }));
vi.mock('./client', () => ({ loginUnderway: async () => false }));
vi.mock('./userNames', () => ({ nameTaken: () => (eb: { lit: (value: boolean) => unknown }) => eb.lit(false) }));
vi.mock('./auth/mailVerification', () => ({ mailChanged: async () => undefined }));
vi.mock('./auth/password', () => ({ checkPassword: async () => ({ valid: true }) }));
vi.mock('./auth/registration', () => ({ LIMITS: { username: 25, mail: 255, motto: 127 }, containsFilteredWord: async () => false, phpRegex: () => /^[a-z]+$/i }));

const { accountState, updateAccount } = await import('./accountSettings');
const rename = () => updateAccount(7, { username: 'Fresh', mail: 'a@b.nl', motto: '', currentPassword: '' });
const changes = () => hotel.asked.filter(({ sql }) => /^(update|insert)/i.test(sql));

beforeEach(() => {
	hotel.asked.length = 0;
	state.allowed = 1;
});

describe('another name', () => {
	it('may be taken by whom the hotel allows it', async () => {
		expect((await accountState(7)).canChangeName).toBe(true);
	});

	it('uses up what the hotel gave for it, and goes onto the rooms and into the log of names', async () => {
		expect(await rename()).toEqual({});
		const [used, named, rooms, log] = changes();
		expect(used).toEqual({ sql: 'update `users_settings` set `allow_name_change` = ? where `user_id` = ? and `allow_name_change` = ?', parameters: ['0', 7, '1'] });
		expect(named).toMatchObject({ sql: expect.stringContaining('update `users`'), parameters: ['Fresh', 7] });
		expect(rooms).toEqual({ sql: 'UPDATE rooms SET owner_name = ? WHERE owner_id = ?', parameters: ['Fresh', 7] });
		expect(log.sql).toContain('INSERT INTO namechange_log');
		expect(log.parameters.slice(0, 3)).toEqual([7, 'Old', 'Fresh']);
	});

	it('is refused when the hotel does not allow it (any more)', async () => {
		state.allowed = 0;
		expect(await rename()).toEqual({ username: 'You are not allowed to change your username' });
		expect(changes()).toHaveLength(1);
	});
});
