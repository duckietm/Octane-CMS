import { beforeEach, describe, expect, it, vi } from 'vitest';

/** Browser error reports: JSON from this site only, small, checked, limited. */
const state = vi.hoisted(() => ({ logged: [] as { source: string; event: string; message: string }[], allowed: true }));

vi.mock('#lib/server/errorLog.ts', () => ({
	logError: (source: string, event: string, error: Error) => state.logged.push({ source, event, message: error.message })
}));
vi.mock('#lib/server/ratelimit.ts', () => ({ hit: () => state.allowed, ipBucket: (ip: string) => ip }));
vi.mock('#lib/server/auth/login.ts', () => ({ clientIp: () => '203.0.113.9' }));
vi.mock('#lib/server/env.ts', () => ({ env: { origin: 'https://hotel.test' } }));

const { POST } = await import('./+server');

const url = new URL('https://hotel.test/api/client-errors');
const call = (body: unknown, headers: Record<string, string> = {}) =>
	POST({
		request: new Request(url, {
			method: 'POST',
			headers: { origin: 'https://hotel.test', 'content-type': 'application/json', ...headers },
			body: typeof body === 'string' ? body : JSON.stringify(body)
		}),
		url
	} as never);

const report = { where: 'dashboard chart', message: 'x is undefined', stack: 'TypeError: x is undefined', path: '/housekeeping' };

beforeEach(() => {
	state.logged = [];
	state.allowed = true;
});

describe('POST /api/client-errors', () => {
	it('keeps a report from this site as a browser error', async () => {
		expect((await call(report)).status).toBe(204);
		expect(state.logged).toEqual([{ source: 'browser', event: 'Browser dashboard chart', message: 'x is undefined' }]);
	});

	it('refuses another site, a form post, malformed and large bodies', async () => {
		expect((await call(report, { origin: 'https://evil.test' })).status).toBe(403);
		expect((await call(report, { 'content-type': 'text/plain' })).status).toBe(403);
		expect((await call('{not json')).status).toBe(400);
		expect((await call({ ...report, path: 'https://evil.test/' })).status).toBe(400);
		expect((await call({ ...report, stack: 'x'.repeat(9000) })).status).toBe(413);
		expect(state.logged).toEqual([]);
	});

	it('drops reports over the limit quietly', async () => {
		state.allowed = false;
		expect((await call(report)).status).toBe(204);
		expect(state.logged).toEqual([]);
	});
});
