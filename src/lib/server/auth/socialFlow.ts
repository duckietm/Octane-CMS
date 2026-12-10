import type { Cookies, RequestEvent } from '@sveltejs/kit';
import { db, now } from '../database';
import { setting } from '../settings';
import { sign, unsign } from '../signed';
import { completeLogin, isSecure, setPendingTwoFactor } from './login';
import { authorizeUrl, link, linkedUser, newSignIn, touchLink, type Provider, type SignInState, type SocialProfile } from './social';
import { playerHome } from '../themeSettings';

/**
 * The browser side of a social sign-in: the state cookie between leaving for the provider and coming back, what
 * happens with the person who signed in, and the short-lived sign-up cookie while a new player picks a name.
 *
 * Apple answers with a form post from its own site, which carries no SameSite=Lax cookie, so on https the state
 * cookie is SameSite=None. Apple's post only trades the code; the result goes into that cookie and the browser is sent
 * on with a GET, so the session cookie is always set on a normal navigation.
 */
const STATE_COOKIE = 'octane_cms_social';
export const SIGNUP_COOKIE = 'octane_cms_social_signup';
const SIGNUP_SECONDS = 15 * 60;

export interface StoredState extends SignInState {
	/** Set once Apple's post has traded the code: who signed in. */
	profile?: SocialProfile;
}

export interface PendingSignup {
	provider: Provider;
	subject: string;
	email: string | null;
	name: string | null;
	exp: number;
}

const stateCookieOptions = (event: RequestEvent) => {
	const secure = isSecure(event);
	return { path: '/auth', httpOnly: true, secure, sameSite: secure ? ('none' as const) : ('lax' as const), maxAge: 10 * 60 };
};

/** Starts a sign-in; returns the provider's address to send the browser to. */
export const startSocialSignIn = (event: RequestEvent, provider: Provider, mode: 'login' | 'link'): string => {
	const signIn = newSignIn(provider, mode, mode === 'link' ? (event.locals.user?.id ?? null) : null);

	event.cookies.set(STATE_COOKIE, sign(signIn, 'social-state'), stateCookieOptions(event));

	return authorizeUrl(signIn);
};

/** The sign-in this browser started for this provider, when `state` matches it and it has not expired. */
export const readSignIn = (cookies: Cookies, provider: Provider, state: string | null): StoredState | null => {
	const stored = unsign<StoredState>(cookies.get(STATE_COOKIE), 'social-state');

	if (!stored || stored.provider !== provider || stored.exp < now() || !state || stored.state !== state) return null;

	return stored;
};

/** Apple's post: keeps who signed in (in the signed state cookie) for the GET that follows. */
export const rememberProfile = (event: RequestEvent, signIn: StoredState, profile: SocialProfile) => {
	event.cookies.set(STATE_COOKIE, sign({ ...signIn, profile } satisfies StoredState, 'social-state'), stateCookieOptions(event));
};

export const clearSignIn = (cookies: Cookies) => cookies.delete(STATE_COOKIE, { path: '/auth' });

export const pendingSignup = (cookies: Cookies): PendingSignup | null => {
	const pending = unsign<PendingSignup>(cookies.get(SIGNUP_COOKIE), 'social-signup');
	return pending && pending.exp > now() ? pending : null;
};

export const clearSignup = (cookies: Cookies) => cookies.delete(SIGNUP_COOKIE, { path: '/' });

/** Where the browser goes once the provider has said who signed in. */
export const afterSignIn = async (event: RequestEvent, signIn: StoredState, profile: SocialProfile): Promise<string> => {
	clearSignIn(event.cookies);

	if (signIn.mode === 'link') {
		const user = event.locals.user;

		if (!user || user.id !== signIn.uid) return '/user/settings/account?social=failed';

		return `/user/settings/account?social=${await link(user.id, profile)}`;
	}

	const owner = await linkedUser(profile.provider, profile.subject);

	if (owner !== null) {
		const player = await db().selectFrom('users').select(['id', 'two_factor_secret', 'two_factor_confirmed_at']).where('id', '=', owner).executeTakeFirst();

		if (!player) return '/auth/complete?notice=failed';

		await touchLink(profile.provider, profile.subject);
		clearSignup(event.cookies);

		if (player.two_factor_secret && player.two_factor_confirmed_at) {
			setPendingTwoFactor(event.cookies, player.id, isSecure(event));
			return '/two-factor-challenge';
		}

		await completeLogin(event, player.id, false);
		return playerHome();
	}

	// Signed in already: this is not a new player. Connecting happens in the settings, on purpose.
	if (event.locals.user) return '/user/settings/account?social=notlinked';

	// Never sign into an existing account because the mail matches: its owner connects the provider themselves.
	if (profile.email && (await db().selectFrom('users').select('id').where('mail', '=', profile.email).executeTakeFirst())) {
		return '/auth/complete?notice=exists';
	}

	if ((await setting('disable_registration')) === '1') return '/auth/complete?notice=closed';

	event.cookies.set(
		SIGNUP_COOKIE,
		sign({ provider: profile.provider, subject: profile.subject, email: profile.email, name: profile.name, exp: now() + SIGNUP_SECONDS } satisfies PendingSignup, 'social-signup'),
		{ path: '/', httpOnly: true, secure: isSecure(event), sameSite: 'lax', maxAge: SIGNUP_SECONDS }
	);

	return '/auth/complete';
};
