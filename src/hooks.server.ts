import { resolve as resolvePath } from 'node:path';
import type { Handle, HandleServerError, ServerInit } from '@sveltejs/kit/hooks';
import { adsAllowed, adsFrom, adsPolicy, isAdPage } from '#lib/ads.ts';
import { CONSENT_COOKIE, parseConsent } from '#lib/consent.ts';
import { folderProblems } from '#lib/server/folders.ts';
import { ensureSchema } from '#lib/server/database.ts';
import { appKeyBytes } from '#lib/server/laravelCrypt.ts';
import { accessFor } from '#lib/server/access.ts';
import { canUse, sectionOf } from '#lib/server/housekeeping/access.ts';
import { forgetNavCounts } from '#lib/server/housekeeping/navCounts.ts';
import { LOCALE_COOKIE, locales } from '#lib/server/i18n/messages.ts';
import { siteLanguages } from '#lib/server/i18n/siteLanguages.ts';
import { parseSiteLanguages, pickLocale } from '#lib/siteLanguages.ts';
import { serveAsset } from '#lib/server/assets.ts';
import { clearSessionCookie, endSession, resolveGameSession, resolveSession, SESSION_COOKIE } from '#lib/server/auth/session.ts';
import { settings } from '#lib/server/settings.ts';
import { playerHome } from '#lib/server/themeSettings.ts';
import { env } from '#lib/server/env.ts';
import { clientIp } from '#lib/server/auth/login.ts';
import { hit, ipBucket } from '#lib/server/ratelimit.ts';
import { avatarImageResponse } from '#lib/server/imager/response.ts';
import { isPrivateHost } from '#lib/privateHost.ts';
import { startReminderTimer } from '#lib/server/eventReminders.ts';
import { startTicketTimer } from '#lib/server/client.ts';
import { crossSiteForbidden } from '#lib/server/csrf.ts';
import { loadHiddenOnline } from '#lib/server/hiddenOnline.ts';
import { startOnlineSampler } from '#lib/server/onlineHistory.ts';
import { logError } from '#lib/server/errorLog.ts';

/** Says at startup when an image folder is wrong, instead of every image quietly 404ing. */
export const init: ServerInit = async () => {
	for (const { variable, path, problem } of folderProblems()) {
		console.error(`[octane-cms] ${variable}=${path} ${problem}; files under it will not load.`);
	}

	try {
		appKeyBytes(env.appKey);
	} catch {
		console.error('[octane-cms] APP_KEY is missing or not a base64 32-byte key; logins with two-factor and signed cookies will fail. See .env.example.');
	}

	// Set up or update the database; when it cannot be reached yet, the first request tries again.
	await ensureSchema().catch((error) => console.error('[octane-cms] database setup failed:', (error as Error).message));

	// "Remind me" on the event calendar: an alert in the game when the event starts.
	startReminderTimer();
	// Game login tickets stop working once used or after SSO_TICKET_MINUTES.
	startTicketTimer();

	// Players online every five minutes, for the housekeeping's charts (the emulator keeps no history).
	startOnlineSampler();
};

/**
 * An unexpected error while answering (code that threw: kind `unknown`) goes to the housekeeping's error log
 * (System → Errors). A page that does not exist or an error raised on purpose is not a bug and is not kept.
 */
export const handleError: HandleServerError = ({ kind, error, event }) => {
	if (kind !== 'unknown') return;
	logError('server', `${event.request.method} ${event.route.id ?? event.url.pathname}`, error, { path: event.url.pathname });
};

const securityHeaders: Record<string, string> = {
	'x-content-type-options': 'nosniff',
	'referrer-policy': 'strict-origin-when-cross-origin',
	'x-frame-options': 'SAMEORIGIN',
	'permissions-policy': 'camera=(), microphone=(), geolocation=()',
	'cross-origin-opener-policy': 'same-origin'
};

/**
 * Per visitor (address, IPv6 by /64) and minute, before anything touches the database: pages and data 600 (a person
 * clicking and hovering stays far below; a script reloading in a loop does not), form posts 60, files 1500. Forms
 * with a stricter limit of their own (login, sign-up, shop, ...) keep it on top of this.
 * A game asks how it stands some eight times a second and posts every move: those have a count of their own, wide
 * enough for a few players in one house, and each game a limit per player on top.
 */
const LIMITS = { page: 600, post: 60, file: 1500, game: 4000 } as const;
const FILE_PATH = /^\/(assets|storage|themes|images|habbo-imaging)\//;

const tooMany = (): Response =>
	new Response('Too many requests. Please wait a minute and try again.', {
		status: 429,
		headers: { 'content-type': 'text/plain; charset=utf-8', 'retry-after': '60' }
	});

/**
 * A page from PUBLIC_DIR (the game client's index.html is opened with ?sso=<login ticket>): it sends no Referer, so
 * the ticket in its address never reaches the files and sites it loads, or their logs.
 */
const publicFile = (file: Response): Response => {
	if (file.headers.get('content-type')?.startsWith('text/html')) file.headers.set('referrer-policy', 'no-referrer');
	return file;
};

/** Opens the front page in the whole window (from inside the game's frame), with a link when scripts are off. */
const LEAVE_GAME_FRAME = '<!doctype html><meta charset="utf-8"><title>Hotel</title><script>window.top.location.replace("/")</script><a href="/" target="_top">Back to the hotel</a>';

let proxyWarned = false;
let originWarned = false;
let loopbackWarned = false;

/** The address as SvelteKit matches routes (decodeURI, %25 kept), or null for an address it cannot decode. */
const decodedPath = (pathname: string): string | null => {
	try {
		return decodeURI(pathname.replace(/%25/g, '%2525'));
	} catch {
		return null;
	}
};

const isHousekeepingPath = (path: string): boolean => {
	const lower = path.toLowerCase();
	return lower === '/housekeeping' || lower.startsWith('/housekeeping/');
};

export const handle: Handle = async ({ event, resolve }) => {
	const { pathname } = event.url;
	const routePath = decodedPath(pathname);
	if (routePath === null) return new Response('Bad request', { status: 400 });

	// Forms from other sites are refused here, not by SvelteKit (it can only trust Apple for the whole site): see csrf.ts.
	if (crossSiteForbidden(event.request, event.url, routePath)) {
		const message = `Cross-site ${event.request.method} form submissions are forbidden`;
		return event.request.headers.get('accept') === 'application/json' ? Response.json({ message }, { status: 403 }) : new Response(message, { status: 403 });
	}

	// Behind a proxy (traefik, nginx) every request seems to come from the proxy unless the site reads the visitor's
	// address from the proxy's header: then limits would count everyone as one visitor.
	if (!proxyWarned && !process.env.ADDRESS_HEADER && event.request.headers.has('x-forwarded-for')) {
		proxyWarned = true;
		console.warn('[octane-cms] Requests come through a proxy but ADDRESS_HEADER is not set: every visitor looks like the proxy. Set ADDRESS_HEADER=X-Forwarded-For and XFF_DEPTH=1 (one proxy) in .env.');
	}

	// ORIGIN (the site's own address, used for links, the client preload and e-mails) still on a local address while
	// visitors reach the site on a public one: their browsers would be sent to this computer or the local network.
	if (!originWarned && isPrivateHost(new URL(env.origin).hostname) && !isPrivateHost(event.url.hostname)) {
		originWarned = true;
		console.warn(`[octane-cms] ORIGIN is ${env.origin}, but visitors reach the site as ${event.url.origin}. Set ORIGIN=${event.url.protocol === 'http:' ? 'https:' : event.url.protocol}//${event.url.host} in .env (the address players type), then restart.`);
	}

	// An address that cannot be read (ADDRESS_HEADER set but the header missing: someone reaching Node directly) is
	// counted as one shared visitor, never as "no limit".
	const ip = clientIp(event);
	if (!loopbackWarned && !process.env.ADDRESS_HEADER && /^(127\.|::1$|::ffff:127\.)/.test(ip)) {
		loopbackWarned = true;
		console.warn('[octane-cms] Requests come from this machine itself (a proxy such as nginx?) but ADDRESS_HEADER is not set: every visitor looks like one, and the limits and IP bans count the whole hotel as one visitor. Set ADDRESS_HEADER=X-Forwarded-For and XFF_DEPTH=1 in .env, with proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; in nginx.');
	}
	const visitor = ipBucket(ip) || 'unknown';
	const method = event.request.method;
	const reading = method === 'GET' || method === 'HEAD';
	// A file this site has no page for (the Nitro client from PUBLIC_DIR, a picture copied to static/) counts as a file.
	const isFile = FILE_PATH.test(pathname) || (event.route.id === null && /\.[a-z0-9]{1,8}$/i.test(pathname));
	const isGame = event.route.id?.startsWith('/api/games/') ?? false;
	const allowed = isFile ? hit(`file:${visitor}`, LIMITS.file, 60_000) : isGame ? hit(`game:${visitor}`, LIMITS.game, 60_000) : hit(`page:${visitor}`, LIMITS.page, 60_000) && (reading || hit(`post:${visitor}`, LIMITS.post, 60_000));
	if (!allowed) return tooMany();

	// Files without a page of their own, served before any database work (session, bans, the 404 page).
	if (event.route.id === null && reading) {
		if (pathname.startsWith('/themes/') || pathname.startsWith('/images/')) {
			const file = await serveAsset(resolvePath('static'), pathname, '/', event.request);
			if (file) return file;
		}
		if (env.publicDir && !pathname.startsWith('/assets/') && !pathname.startsWith('/storage/') && pathname !== '/habbo-imaging/avatarimage') {
			const file = await serveAsset(env.publicDir, `/assets${pathname}`, '/assets/', event.request);
			if (file) return publicFile(file);
		}
	}

	// Habbo's avatar image address, drawn by this site (no session or page is needed for a picture).
	if (pathname === '/habbo-imaging/avatarimage') return avatarImageResponse(event);

	// /assets from AtomCMS' public/assets when no web server serves them.
	if (pathname.startsWith('/assets/') && env.assetsDir) {
		const asset = await serveAsset(env.assetsDir, pathname, '/assets/', event.request);

		return asset ?? new Response('Not found', { status: 404 });
	}

	// /storage (article images and other uploads) from AtomCMS' storage/app/public.
	if (pathname.startsWith('/storage/') && env.storageDir) {
		const upload = await serveAsset(env.storageDir, pathname, '/storage/', event.request);

		// Uploads are pictures; any other file in that folder (an .html or .svg from another tool) runs nothing.
		upload?.headers.set('content-security-policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
		return upload ?? new Response('Not found', { status: 404 });
	}

	try {
		await ensureSchema();
	} catch (error) {
		console.error('[octane-cms] database not ready:', (error as Error).message);

		return new Response('The hotel website cannot reach its database right now. Please try again in a moment.', {
			status: 503,
			headers: { 'content-type': 'text/plain; charset=utf-8', 'retry-after': '30' }
		});
	}

	// Language, among those staff offer (Housekeeping → Languages): ?lang=xx (remembered for a year), else the cookie,
	// else the first the browser asks for, else the default.
	const languages = await siteLanguages().catch(() => parseSiteLanguages(null, locales(), env.defaultLocale));
	const requested = event.url.searchParams.get('lang');
	if (requested && languages.offered.includes(requested)) {
		event.cookies.set(LOCALE_COOKIE, requested, { path: '/', sameSite: 'lax', httpOnly: false, maxAge: 365 * 24 * 3600 });
	}
	event.locals.locale = pickLocale(languages, requested, event.cookies.get(LOCALE_COOKIE), event.request.headers.get('accept-language'));
	event.locals.languages = languages.offered;

	// The signed-in user (null for visitors, an expired session clears its cookie).
	event.locals.user = null;
	event.locals.sessionId = null;
	const token = event.cookies.get(SESSION_COOKIE);
	if (token) {
		const session = await (isGame ? resolveGameSession(token) : resolveSession(token));

		if (session) {
			event.locals.user = session.user;
			event.locals.sessionId = session.id;
		} else {
			clearSessionCookie(event.cookies);
		}
	}

	// The game client's "Back to the hotel" (shown when the hotel went away or the login ticket was refused) opens the
	// front page inside the game's frame. The whole window goes to the front page instead; with a theme that sends
	// players straight to the game (simple-theme), the player is logged out first, as the client says ("log in again"),
	// so they get the login screen rather than a new client that fails the same way.
	const dest = event.request.headers.get('sec-fetch-dest');
	if (pathname === '/' && event.request.method === 'GET' && (dest === 'iframe' || dest === 'frame')) {
		if (event.locals.sessionId && playerHome().startsWith('/game/')) {
			await endSession(event.locals.sessionId);
			clearSessionCookie(event.cookies);
		}
		return new Response(LEAVE_GAME_FRAME, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
	}

	// Maintenance, bans and the staff two-factor rule (AtomCMS' middleware), before any page runs.
	const access = await accessFor(event);
	if (access.kind === 'redirect') {
		return new Response(null, { status: 303, headers: { location: access.to } });
	}
	if (access.kind === 'deny') {
		return new Response(access.reason, { status: access.status, headers: { 'content-type': 'text/plain; charset=utf-8' } });
	}

	// The housekeeping: housekeeping_access plus the section's own permission, checked for every page and form.
	// Anyone else gets "not found", so the housekeeping does not even show it exists.
	// Checked on the route SvelteKit will run (it decodes the address: /h%6Fusekeeping is /housekeeping) and on the
	// decoded address, so no spelling of the address gets past it; an unknown section is refused too.
	const housekeepingRoute = event.route.id?.startsWith('/(housekeeping)') ?? false;
	if (housekeepingRoute || isHousekeepingPath(routePath)) {
		const section = sectionOf(housekeepingRoute ? event.route.id!.replace(/^\/\(housekeeping\)/, '') : routePath);

		if (!section || !(await canUse(event.locals.user, section))) {
			return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
		}

		// A form sent in the housekeeping may answer what the menu counts (a ticket, an application, a report): count
		// again for the page that follows.
		if (event.request.method === 'POST') forgetNavCounts();
	}

	// Pages show players who hide their online status as offline (kept fresh here, read at most every 15 s).
	await loadHiddenOnline();

	const response = await resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%lang%', event.locals.locale)
	});

	// A picture added to static/themes/ or static/images/ after the last build: read it from the folder itself, so
	// copying pictures to the server works without building again (the build serves the ones it had).
	if (response.status === 404 && (pathname.startsWith('/themes/') || pathname.startsWith('/images/')) && (event.request.method === 'GET' || event.request.method === 'HEAD')) {
		const file = await serveAsset(resolvePath('static'), pathname, '/', event.request);

		if (file) return file;
	}

	// Anything this site has no page for may be a file of AtomCMS' public folder (a Nitro client in
	// /client/..., favicon, robots.txt): served from PUBLIC_DIR when it is set (never .php, never hidden files).
	if (response.status === 404 && env.publicDir && (event.request.method === 'GET' || event.request.method === 'HEAD')) {
		const file = await serveAsset(env.publicDir, `/assets${pathname}`, '/assets/', event.request);

		if (file) return publicFile(file);
	}

	// Browsers that once saw the site over https keep using https (only sent over https itself).
	if (event.url.protocol === 'https:' && !response.headers.has('strict-transport-security')) {
		response.headers.set('strict-transport-security', 'max-age=31536000');
	}

	// A page with Google's ads, for a visitor who allowed them: looser script rules, on that page only (lib/ads.ts).
	if (response.status === 200 && event.route.id && isAdPage(pathname)) {
		const policy = response.headers.get('content-security-policy');
		if (policy && adsAllowed(adsFrom(await settings()), parseConsent(event.cookies.get(CONSENT_COOKIE)))) response.headers.set('content-security-policy', adsPolicy(policy) ?? policy);
	}

	for (const [name, value] of Object.entries(securityHeaders)) {
		if (!response.headers.has(name)) {
			response.headers.set(name, value);
		}
	}

	return response;
};
