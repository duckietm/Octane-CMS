import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';

/** The mocked database answers every lookup with this row: the player, and their count of wrong passwords. */
const row = { id: 7, username: 'Player', password: 'hash', two_factor_secret: null, two_factor_confirmed_at: null, ip_current: '10.0.0.5', ip_register: '10.0.0.9', failures: 0, window_start: 0 };
const chain = (): unknown => new Proxy(() => undefined, { get: (_t, name) => (name === 'executeTakeFirst' ? async () => row : name === 'execute' ? async () => [] : name === 'then' ? undefined : () => chain()) });

vi.mock('../database', () => ({ db: () => chain(), now: () => Math.floor(Date.now() / 1000) }));
vi.mock('./password', () => ({ checkPassword: async (password: string) => ({ valid: password === 'right', rehash: false }), hashPassword: async () => 'hash' }));
vi.mock('./session', () => ({ startSession: async () => undefined }));
vi.mock('../themeSettings', () => ({ playerHome: () => '/user/me' }));
vi.mock('../i18n/translate', () => ({ translate: (_locale: string, text: string) => text }));
vi.mock('../env', () => ({ env: { appKey: `base64:${Buffer.alloc(32, 1).toString('base64')}` } }));

import { hit, resetLimits } from '../ratelimit';
import { login } from './login';

const visitor = (ip: string, jar = new Map<string, string>()) => ({
	jar,
	event: {
		getClientAddress: () => ip,
		url: new URL('https://hotel.test/login'),
		locals: { locale: 'en' },
		request: new Request('https://hotel.test/login'),
		cookies: { get: (name: string) => jar.get(name), set: (name: string, value: string) => void jar.set(name, value), delete: (name: string) => void jar.delete(name) }
	} as unknown as RequestEvent
});

/** Thirty wrong passwords on the name, from anywhere: the account's logins wait. */
const lockOut = () => {
	for (let i = 0; i < 30; i++) hit('login-fail:player', 30, 15 * 60_000);
};

describe('the wait after many wrong passwords on one account', () => {
	beforeEach(() => {
		resetLimits();
		row.failures = 0;
		row.window_start = 0;
	});

	it('holds when the count in memory was pushed out (a flood of made-up names), as the database keeps it', async () => {
		row.failures = 30;
		row.window_start = Math.floor(Date.now() / 1000) - 60;
		expect(await login(visitor('203.0.113.1').event, 'Player', 'right')).toMatchObject({ ok: false, status: 429 });
		expect(await login(visitor('10.0.0.5').event, 'Player', 'right')).toMatchObject({ ok: true });
	});

	it('ends with the window', async () => {
		row.failures = 30;
		row.window_start = Math.floor(Date.now() / 1000) - 16 * 60;
		expect(await login(visitor('203.0.113.1').event, 'Player', 'right')).toMatchObject({ ok: true });
	});

	it('stops a stranger, even with the right password', async () => {
		lockOut();
		expect(await login(visitor('203.0.113.1').event, 'Player', 'right')).toMatchObject({ ok: false, status: 429 });
	});

	it('still lets the player in from the address they last used', async () => {
		lockOut();
		expect(await login(visitor('10.0.0.5').event, 'Player', 'right')).toMatchObject({ ok: true });
	});

	it('still lets the player in from a browser that logged in before, on a new address', async () => {
		const first = visitor('198.51.100.2');
		expect(await login(first.event, 'Player', 'right')).toMatchObject({ ok: true });
		lockOut();
		expect(await login(visitor('198.51.100.77', first.jar).event, 'Player', 'right')).toMatchObject({ ok: true });
	});

	it('does not accept a made-up cookie', async () => {
		lockOut();
		const jar = new Map([['octane_cms_known', `${Buffer.from('{"ids":[7]}').toString('base64url')}.AAAA`]]);
		expect(await login(visitor('203.0.113.1', jar).event, 'Player', 'right')).toMatchObject({ ok: false, status: 429 });
	});

	it('gives a known address a count of its own, so it cannot guess without end either', async () => {
		lockOut();
		for (let i = 0; i < 30; i++) hit('login-fail-known:player|10.0.0.5', 30, 15 * 60_000);
		expect(await login(visitor('10.0.0.5').event, 'Player', 'right')).toMatchObject({ ok: false, status: 429 });
	});
});
