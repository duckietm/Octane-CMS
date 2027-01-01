import { describe, expect, it } from 'vitest';
import { decideAccess, type AccessFacts } from './guards';

const base: AccessFacts = {
	path: '/user/me',
	method: 'GET',
	user: { rank: 1, twoFactorEnabled: false },
	maintenance: { enabled: false, minRank: 5 },
	banned: { ip: false, account: false },
	staffTwoFactor: { required: false, minRank: 4 }
};
const facts = (change: Partial<AccessFacts>): AccessFacts => ({ ...base, ...change });

describe('access rules', () => {
	it('lets an ordinary visit through', () => {
		expect(decideAccess(base)).toEqual({ kind: 'allow' });
	});

	it('lets beta testers through maintenance when the hotel allows it', () => {
		const tester = { rank: 1, twoFactorEnabled: false, betaAccess: true };
		expect(decideAccess(facts({ maintenance: { enabled: true, minRank: 5, betaAccess: true }, user: tester }))).toEqual({ kind: 'allow' });
		expect(decideAccess(facts({ maintenance: { enabled: true, minRank: 5, betaAccess: true }, user: tester, path: '/maintenance' }))).toEqual({ kind: 'redirect', to: '/user/me' });
		// Turned off, or an account without a code: the maintenance page.
		expect(decideAccess(facts({ maintenance: { enabled: true, minRank: 5, betaAccess: false }, user: tester }))).toEqual({ kind: 'redirect', to: '/maintenance' });
		expect(decideAccess(facts({ maintenance: { enabled: true, minRank: 5, betaAccess: true } }))).toEqual({ kind: 'redirect', to: '/maintenance' });
	});

	it('sends players to the maintenance page, but not staff or the login steps', () => {
		const maintenance = { enabled: true, minRank: 5 };
		expect(decideAccess(facts({ maintenance }))).toEqual({ kind: 'redirect', to: '/maintenance' });
		expect(decideAccess(facts({ maintenance, method: 'POST', path: '/shop' }))).toMatchObject({ kind: 'deny', status: 503 });
		expect(decideAccess(facts({ maintenance, path: '/login', method: 'POST', user: null }))).toEqual({ kind: 'allow' });
		expect(decideAccess(facts({ maintenance, user: { rank: 7, twoFactorEnabled: true } }))).toEqual({ kind: 'allow' });
		expect(decideAccess(facts({ maintenance, path: '/maintenance' }))).toEqual({ kind: 'allow' });
		expect(decideAccess(facts({ path: '/maintenance' }))).toEqual({ kind: 'redirect', to: '/user/me' });
		expect(decideAccess(facts({ maintenance, path: '/assets/x.png' }))).toEqual({ kind: 'allow' });
		expect(decideAccess(facts({ maintenance, path: '/auth/google/callback', user: null }))).toEqual({ kind: 'allow' });
		expect(decideAccess(facts({ maintenance, path: '/auth/complete', user: null }))).toEqual({ kind: 'redirect', to: '/maintenance' });
		expect(decideAccess(facts({ maintenance, path: '/api/paypal/webhook', method: 'POST', user: null, banned: { ip: true, account: false } }))).toEqual({ kind: 'allow' });
		expect(decideAccess(facts({ maintenance, path: '/api/stripe/webhook', method: 'POST', user: null, banned: { ip: true, account: false } }))).toEqual({ kind: 'allow' });
	});

	it('keeps banned players and addresses on the banned page, except the help center', () => {
		expect(decideAccess(facts({ banned: { ip: false, account: true } }))).toEqual({ kind: 'redirect', to: '/banned' });
		expect(decideAccess(facts({ user: null, path: '/', banned: { ip: true, account: false } }))).toEqual({ kind: 'redirect', to: '/banned' });
		expect(decideAccess(facts({ user: null, path: '/', banned: { ip: false, account: true } }))).toEqual({ kind: 'allow' });
		expect(decideAccess(facts({ path: '/help-center/tickets', banned: { ip: true, account: true } }))).toEqual({ kind: 'allow' });
		expect(decideAccess(facts({ path: '/logout', banned: { ip: true, account: true } }))).toEqual({ kind: 'allow' });
		expect(decideAccess(facts({ path: '/banned' }))).toEqual({ kind: 'redirect', to: '/user/me' });
	});

	it('makes staff without two-factor set it up first', () => {
		const staffTwoFactor = { required: true, minRank: 4 };
		expect(decideAccess(facts({ staffTwoFactor, user: { rank: 5, twoFactorEnabled: false } }))).toEqual({ kind: 'redirect', to: '/user/settings/two-factor' });
		expect(decideAccess(facts({ staffTwoFactor, user: { rank: 5, twoFactorEnabled: false }, path: '/user/settings/two-factor', method: 'POST' }))).toEqual({ kind: 'allow' });
		expect(decideAccess(facts({ staffTwoFactor, user: { rank: 5, twoFactorEnabled: true } }))).toEqual({ kind: 'allow' });
		expect(decideAccess(facts({ staffTwoFactor, user: { rank: 2, twoFactorEnabled: false } }))).toEqual({ kind: 'allow' });
	});
});

describe("the theme's start page", () => {
	it('sends a player who leaves the maintenance or ban page there', () => {
		expect(decideAccess(facts({ path: '/banned', home: '/game/nitro' }))).toEqual({ kind: 'redirect', to: '/game/nitro' });
		expect(decideAccess(facts({ path: '/banned' }))).toEqual({ kind: 'redirect', to: '/user/me' });
	});
});
