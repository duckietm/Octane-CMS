/**
 * Who may see what, as AtomCMS' maintenance, check.ban and force.staff.2fa middleware decide it. Pure, so the
 * rules are tested on their own; the request hook gathers the facts and acts on the answer.
 */
export interface AccessFacts {
	path: string;
	method: string;
	/** betaAccess: the account holds a claimed beta code (only looked up while maintenance is on). */
	user: { rank: number; twoFactorEnabled: boolean; betaAccess?: boolean } | null;
	/** betaAccess: beta code holders may use the site during maintenance (setting maintenance_beta_access). */
	maintenance: { enabled: boolean; minRank: number; betaAccess?: boolean };
	banned: { ip: boolean; account: boolean };
	staffTwoFactor: { required: boolean; minRank: number };
	/** Where a logged-in player lands (the theme's start page); the dashboard when not given. */
	home?: string;
}

export type AccessDecision = { kind: 'allow' } | { kind: 'redirect'; to: string } | { kind: 'deny'; status: number; reason: string };

const allow: AccessDecision = { kind: 'allow' };

/**
 * Paths every guard lets through: static files, signing out, SvelteKit's own files, and the webhooks of PayPal and
 * Stripe (they call it, not a player; each checks its own signature, and a paid top-up must be credited even during
 * maintenance).
 */
const always = (path: string): boolean =>
	path === '/logout' || path === '/api/paypal/webhook' || path === '/api/stripe/webhook' || path.startsWith('/assets/') || path.startsWith('/storage/') || path.startsWith('/_app/');

const under = (path: string, prefix: string): boolean => path === prefix || path.startsWith(`${prefix}/`);

const block = (facts: AccessFacts, to: string, status: number, reason: string): AccessDecision =>
	facts.method === 'GET' || facts.method === 'HEAD' ? { kind: 'redirect', to } : { kind: 'deny', status, reason };

export const decideAccess = (facts: AccessFacts): AccessDecision => {
	const { path, user } = facts;

	if (always(path)) return allow;

	// Maintenance: staff of min_maintenance_login_rank and up pass, and beta testers (an account holding a beta code)
	// when the hotel lets them; the login steps stay open so they can sign in.
	const staffPasses = user !== null && (user.rank >= facts.maintenance.minRank || (facts.maintenance.betaAccess === true && user.betaAccess === true));
	// Signing in with Google / Facebook / Apple is a login step too; picking a name for a new account is not.
	const loginStep = path === '/login' || path === '/two-factor-challenge' || (path.startsWith('/auth/') && path !== '/auth/complete');

	if (facts.maintenance.enabled && !staffPasses && !loginStep && path !== '/maintenance') {
		return block(facts, '/maintenance', 503, 'The hotel is under maintenance.');
	}

	if (path === '/maintenance' && (!facts.maintenance.enabled || staffPasses)) {
		return { kind: 'redirect', to: user ? (facts.home ?? '/user/me') : '/' };
	}

	// Bans: the help center stays open so a banned player can still ask about it.
	const banned = facts.banned.ip || (user !== null && facts.banned.account);

	if (!under(path, '/help-center') && path !== '/maintenance') {
		if (banned && path !== '/banned') return block(facts, '/banned', 403, 'This account or address is banned.');
		if (!banned && path === '/banned') return { kind: 'redirect', to: user ? (facts.home ?? '/user/me') : '/' };
	}

	// Staff must set up two-factor before anything else when the hotel asks for it.
	if (
		user !== null &&
		facts.staffTwoFactor.required &&
		user.rank >= facts.staffTwoFactor.minRank &&
		!user.twoFactorEnabled &&
		path !== '/user/settings/two-factor'
	) {
		return block(facts, '/user/settings/two-factor', 403, 'Two-factor authentication must be configured.');
	}

	return allow;
};
