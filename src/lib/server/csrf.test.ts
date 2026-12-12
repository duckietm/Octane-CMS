import { describe, expect, it } from 'vitest';
import { crossSiteForbidden } from '#lib/server/csrf.ts';

const site = new URL('https://hotel.test/');
const post = (path: string, origin: string | null, type = 'application/x-www-form-urlencoded', method = 'POST') => {
	const headers: Record<string, string> = { 'content-type': type };
	if (origin) headers.origin = origin;
	const url = new URL(path, site);
	return crossSiteForbidden(new Request(url, { method, headers, body: method === 'GET' ? undefined : 'a=1' }), url, path);
};

describe('cross-site form check', () => {
	it('lets the site post to itself', () => {
		expect(post('/user/settings/account?/update', 'https://hotel.test')).toBe(false);
	});

	it('refuses forms from other sites, and forms without an origin', () => {
		expect(post('/user/settings/account?/update', 'https://evil.test')).toBe(true);
		expect(post('/logout', null)).toBe(true);
		expect(post('/user/me', 'https://evil.test', 'multipart/form-data; boundary=x')).toBe(true);
		expect(post('/user/me', 'https://evil.test', 'text/plain')).toBe(true);
		expect(post('/user/me', 'https://evil.test', 'application/x-www-form-urlencoded', 'DELETE')).toBe(true);
	});

	it('trusts Apple only for its sign-in answer', () => {
		expect(post('/auth/apple/callback', 'https://appleid.apple.com')).toBe(false);
		expect(post('/user/settings/account?/update', 'https://appleid.apple.com')).toBe(true);
		expect(post('/auth/google/callback', 'https://appleid.apple.com')).toBe(true);
		expect(post('/auth/apple/callback', 'https://evil.test')).toBe(true);
	});

	it('leaves requests a browser cannot send cross-site without asking alone (JSON), and GET', () => {
		expect(post('/game/payments', 'https://evil.test', 'application/json')).toBe(false);
		expect(post('/user/me', 'https://evil.test', 'application/x-www-form-urlencoded', 'GET')).toBe(false);
	});
});
