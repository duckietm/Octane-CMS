import type { CompiledQuery } from 'kysely';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { askedDatabase, type Answer } from '../askedDatabase';

const state = vi.hoisted(() => ({ answer: (_query: CompiledQuery): Answer | undefined => undefined, now: 1_800_000_000 }));
const hotel = askedDatabase((query) => state.answer(query) ?? (query.sql.includes('max(`id`)') ? [{ top: 9 }] : undefined));
const asked = hotel.asked;
vi.mock('../database', () => ({ db: () => hotel.database, now: () => state.now }));
vi.mock('../permissions', () => ({ hasPermission: async () => true, forgetRoleGrants: () => undefined }));
vi.mock('../rcon', () => {
	class RconError extends Error {}
	return { rconReachable: async () => false, sendCommand: async () => ({ status: 0 }), dispatchCommand: async () => undefined, RconError, RconUnreachableError: RconError, RconOutcomeUnknownError: RconError };
});
vi.mock('../bans', () => ({ activeAccountBan: async () => null }));

const { banUser, searchUsers, seesPrivate } = await import('./users');
const { updateRole } = await import('./roles');
const { sharedAccounts } = await import('./playerTools');
const { activityTab } = await import('./playerActivity');
const { reportDetail, readConversation } = await import('./reports');
const { resource, withoutUntouchedCounters, readForm } = await import('./resources');
const { awardWinner } = await import('./eventPrizes');

beforeEach(() => {
	asked.length = 0;
	state.answer = () => undefined;
});

describe('a website role that players below the staff ranks have', () => {
	const role = { name: 'Helper', description: '', color: '', permissions: ['housekeeping_users'] };
	const withMember = (member: boolean) => (state.answer = ({ sql }) => {
		if (sql.includes('from `octane_cms_user_roles`')) return member ? [{ id: 5 }] : [];
		if (sql.includes('from `website_permissions`')) return [{ permission: 'housekeeping_users', description: '' }];
		if (sql.includes('from `octane_cms_roles`')) return sql.includes('`name` =') ? [] : [{ id: 1 }];
		return undefined;
	});

	it('gets a housekeeping permission only from the owner', async () => {
		withMember(true);
		await expect(updateRole({ id: 1, rank: 7 }, 1, role)).rejects.toThrow('Only the owner can give a housekeeping permission');
		expect(asked.some(({ sql }) => sql.startsWith('insert') || sql.startsWith('update'))).toBe(false);
		expect((await updateRole({ id: 1, rank: 9 }, 1, role)).added).toEqual(['housekeeping_users']);
		withMember(false);
		expect((await updateRole({ id: 1, rank: 7 }, 1, role)).added).toEqual(['housekeeping_users']);
	});
});

describe('mail and addresses of other staff', () => {
	const people = [
		{ id: 1, username: 'Me', mail: 'me@x', rank: 6, online: '0', ip_current: '1.1.1.1', last_online: 0 },
		{ id: 2, username: 'Boss', mail: 'boss@x', rank: 7, online: '0', ip_current: '2.2.2.2', last_online: 0 },
		{ id: 3, username: 'Guest', mail: 'guest@x', rank: 1, online: '0', ip_current: '3.3.3.3', last_online: 0 }
	];

	it('stay out of the list and the search of players', async () => {
		state.answer = () => people;
		expect((await searchUsers('x', { id: 1, below: 6 })).map((user) => [user.mail, user.ip_current])).toEqual([['me@x', '1.1.1.1'], [null, ''], ['guest@x', '3.3.3.3']]);
		expect(asked[0].sql).toContain('((`rank` < ? or `id` = ?) and (`mail` like ? or `ip_current` = ?))');
		expect(seesPrivate({ id: 1, below: Number.MAX_SAFE_INTEGER }, { id: 2, rank: 9 })).toBe(true);
	});

	it('stay out of the other accounts of a player and of the list of sessions', async () => {
		state.answer = ({ sql }) => (sql.includes('`octane_cms_sessions`') ? [{ ip_address: '2.2.2.2', user_agent: '', created_at: 1, last_activity: 1, two_factor_passed: 0 }] : sql.startsWith('select') ? people : []);
		expect((await sharedAccounts({ id: 3, ip_current: '3.3.3.3', ip_register: '' }, 7)).map((account) => account.username)).toEqual(['Me']);
		const ip = async (addresses: boolean) => ((await activityTab('sessions', 2, { notes: false, addresses })) as { sessions: { ip: string }[] }).sessions[0].ip;
		expect(await ip(false)).toBe('–');
		expect(await ip(true)).toBe('2.2.2.2');
	});
});

describe('a ban while the emulator is down', () => {
	const ban = async (type: 'account' | 'machine', hours: number) => {
		state.answer = ({ sql }) => (sql.includes('machine_id FROM users') ? [{ machine_id: 'IID-1' }] : sql.startsWith('select') && sql.includes('`motto`') ? [{ id: 3, rank: 1, online: '0', ip_current: '3.3.3.3' }] : undefined);
		asked.length = 0;
		await banUser({ id: 1, rank: 7 }, 3, { hours, reason: 'x', type });
		const { sql, parameters } = asked.find((query) => query.sql.startsWith('insert into `bans`'))!;
		const names = /\(([^)]*)\) values/.exec(sql)![1].replaceAll('`', '').split(', ');
		return Object.fromEntries(names.map((name, index) => [name, parameters[index]]));
	};

	it('names the machine of a machine ban', async () => {
		expect(await ban('machine', 1)).toMatchObject({ machine_id: 'IID-1', ip: '', ban_expire: state.now + 3600 });
		expect(await ban('account', 1)).toMatchObject({ machine_id: '', ip: '' });
	});

	it('ends no later than the column can say', async () => {
		expect((await ban('account', 24 * 365 * 20)).ban_expire).toBe(2_147_483_647);
	});
});

describe('the chat with a report', () => {
	it('shows the last lines, in the order they were said', async () => {
		const ticket = { id: 1, state: 1, type: 1, timestamp: 1000, sender_id: 2, reported_id: 3, mod_id: 0, room_id: 4, sender: 'A', reported: 'B', moderator: null, topic: null, issue: '' };
		const lines = [9, 8].map((id) => ({ id, message: 'm', timestamp: 1000, user_from_id: 2, username: 'A', from_name: 'A' }));
		state.answer = ({ sql }) => (sql.includes('from `chatlogs_') ? [...lines] : sql.includes('`bans`') || sql.includes('`earlier`') ? [] : sql.includes('from `users`') ? [] : [ticket]);
		expect((await reportDetail(1))?.roomChat.map((line) => line.id)).toEqual([8, 9]);
		const talk = await readConversation(1, null);
		expect(talk.ok && talk.lines.map((line) => line.id)).toEqual([8, 9]);
		for (const { sql } of asked.filter((query) => query.sql.includes('from `chatlogs_'))) expect(sql).toContain('order by `c`.`id` desc');
	});
});

describe('numbers the shop counts by itself', () => {
	const vouchers = resource('vouchers', 'shop')!;
	const form = (used: string, was?: string) => {
		const data = new FormData();
		for (const [key, value] of Object.entries({ code: 'WELCOME', amount: '5', max_uses: '10', use_count: used, ...(was === undefined ? {} : { use_count__was: was }) })) data.set(key, value);
		return data;
	};

	it('are written only when staff changed them', () => {
		const values = { code: 'WELCOME', use_count: 2 };
		expect(withoutUntouchedCounters(vouchers, form('2', '2'), values)).toEqual({ code: 'WELCOME' });
		expect(withoutUntouchedCounters(vouchers, form('0', '2'), values)).toEqual(values);
		expect(withoutUntouchedCounters(vouchers, form('2'), values)).toEqual(values);
	});

	it('are never emptied', async () => {
		expect(await readForm(vouchers, form(''))).toEqual({ errors: { use_count: 'This field is required.' } });
	});
});

it('lets only the owner name themselves the winner of an event', async () => {
	state.answer = ({ sql }) => (sql.includes('from `users`') ? [{ id: 1 }] : []);
	expect(await awardWinner(4, 1, 'Me', { id: 1, owner: false })).toEqual({ result: 'self' });
	expect(await awardWinner(4, 1, 'Me', { id: 1, owner: true })).toEqual({ result: 'noPrize' });
});
