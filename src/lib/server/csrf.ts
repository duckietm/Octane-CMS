/**
 * The cross-site form check (SvelteKit's own, done here instead): a form POST, PUT, PATCH or DELETE whose Origin is
 * not this site is refused, so another site cannot make a visitor's browser change something here. SvelteKit can
 * only trust an origin for the whole site; Apple's sign-in posts its answer as a form (response_mode=form_post), so
 * Apple is trusted for that one address only. vite.config.ts turns SvelteKit's check off (trustedOrigins '*').
 */
const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Origins trusted for one path each. */
const TRUSTED: { origin: string; path: string }[] = [{ origin: 'https://appleid.apple.com', path: '/auth/apple/callback' }];

/** Content a browser may send to another site without asking first (a CORS preflight): a form or nothing. */
const simpleContent = (request: Request): boolean => {
	const type = (request.headers.get('content-type') ?? '').split(';', 1)[0].trim().toLowerCase();
	return type === '' || type === 'application/x-www-form-urlencoded' || type === 'multipart/form-data' || type === 'text/plain' || type === 'text/ping';
};

export const crossSiteForbidden = (request: Request, url: URL, path: string): boolean => {
	if (!MUTATING.has(request.method) || !simpleContent(request)) return false;
	const origin = request.headers.get('origin');
	if (origin === url.origin) return false;
	return !TRUSTED.some((trusted) => trusted.origin === origin && trusted.path === path);
};
