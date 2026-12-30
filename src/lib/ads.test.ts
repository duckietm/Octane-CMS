import { describe, expect, it } from 'vitest';
import { adsAllowed, adsFrom, adsPolicy, isAdPage, showsAds } from './ads';
import { ALL_COOKIES, MANDATORY_ONLY } from './consent';

const values = (more: Record<string, string> = {}) =>
	new Map(Object.entries({ enabled: '1', publisher_id: 'pub-1234567890123456', unit_top: '', unit_bottom: '1234567890', personalized: '0', age: '2', ...more }).map(([key, value]) => [`google_adsense_${key}`, value]));

describe('Google ads', () => {
	it('are on only with the switch, a publisher ID and an ad unit', () => {
		expect(adsFrom(values())).toEqual({ client: 'ca-pub-1234567890123456', top: '', bottom: '1234567890', personalized: false, age: '2' });
		expect(adsFrom(values({ publisher_id: 'ca-pub-1234567890123456' }))?.client).toBe('ca-pub-1234567890123456');
		for (const off of [{ enabled: '0' }, { publisher_id: '' }, { publisher_id: 'pub-1' }, { unit_bottom: '' }, { unit_bottom: '"><script>' }] as Record<string, string>[]) expect(adsFrom(values(off))).toBeNull();
		expect(adsFrom(new Map())).toBeNull();
	});

	it('show on public pages, never where a password is typed or something is paid', () => {
		for (const path of ['/community', '/community/articles', '/community/article/a-b', '/leaderboard', '/values/12', '/values/category/3']) expect(isAdPage(path), path).toBe(true);
		for (const path of ['/', '/login', '/register', '/user/me', '/user/settings/password', '/shop', '/shop/topup', '/game/nitro', '/games/lidodiving', '/housekeeping', '/community/photos', '/community/groups/1', '/home/Duck', '/help-center/tickets/create', '/two-factor-challenge']) expect(isAdPage(path), path).toBe(false);
	});

	it('wait for the visitor to allow targeting cookies', () => {
		const ads = adsFrom(values());
		expect([null, MANDATORY_ONLY, { ...ALL_COOKIES, targeting: false }].map((consent) => adsAllowed(ads, consent))).toEqual([false, false, false]);
		expect(adsAllowed(ads, ALL_COOKIES)).toBe(true);
		expect(adsAllowed(null, ALL_COOKIES)).toBe(false);
		const url = new URL('https://hotel.example/leaderboard');
		expect(showsAds({ ads, consent: ALL_COOKIES }, { url, error: null })).toBe(true);
		expect(showsAds({ ads, consent: ALL_COOKIES }, { url, error: { message: 'Not found' } })).toBe(false);
	});

	it('open the script rules only for scripts with the nonce of the page', () => {
		const policy = "default-src 'self'; script-src 'self' https://challenges.cloudflare.com 'nonce-abc=='; connect-src 'self' https://www.google.com; font-src 'self' data:; object-src 'none'; frame-ancestors 'self'";
		expect(adsPolicy(policy)).toBe("default-src 'self'; script-src 'nonce-abc==' 'strict-dynamic' 'unsafe-eval'; connect-src 'self' https:; font-src 'self' data: https:; object-src 'none'; frame-ancestors 'self'");
		expect(adsPolicy("default-src 'self'; script-src 'self'")).toBeNull();
	});
});
