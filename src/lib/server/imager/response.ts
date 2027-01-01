import type { RequestEvent } from '@sveltejs/kit';
import { clientIp } from '../auth/login';
import { db } from '../database';
import { env } from '../env';
import { hit, ipBucket } from '../ratelimit';
import { parseFigure } from './figure';
import { avatarImage, imagerConfigured, ImagerBusy, ImagerUnavailable } from './imager';
import { parseQuery, PLACEHOLDER_FIGURE, queryKey, QueryError } from './params';
import type { FigureParts } from './render';
import { storedUserName } from '../userNames';

/**
 * GET /habbo-imaging/avatarimage: Habbo's avatar image address, answered by this site's own imager. Public and
 * read-only: no session, no cookies, no form. Pictures may be cached by browsers and proxies for a day (the figure is
 * in the address, so a new look is a new address).
 */

const LOOK_CACHE_MS = 60_000;
const MAX_LOOKS = 5000;
const looks = new Map<string, { look: string | null; until: number }>();

/** A player's look by name (user=...), kept for a minute. */
const lookOf = async (username: string): Promise<string | null> => {
	const key = username.toLowerCase();
	const known = looks.get(key);
	if (known && known.until > Date.now()) return known.look;

	const row = await db().selectFrom('users').select('look').where('username', '=', await storedUserName(username)).executeTakeFirst();
	const look = row?.look || null;
	if (looks.size >= MAX_LOOKS) looks.delete(looks.keys().next().value as string);
	looks.set(key, { look, until: Date.now() + LOOK_CACHE_MS });
	return look;
};

const text = (status: number, body: string, headers: Record<string, string> = {}) =>
	new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...headers } });

export const avatarImageResponse = async (event: RequestEvent): Promise<Response> => {
	const method = event.request.method;
	if (method !== 'GET' && method !== 'HEAD') return text(405, 'Method not allowed', { allow: 'GET, HEAD' });
	if (!imagerConfigured()) return text(404, 'The avatar imager is not set up on this hotel.');

	let query;
	try {
		query = parseQuery(event.url.searchParams);
	} catch (error) {
		if (error instanceof QueryError) return text(400, error.message);
		throw error;
	}

	const visitor = ipBucket(clientIp(event));
	let figure: FigureParts | null = query.figure;
	if (query.user) {
		// A name not looked up in the last minute costs a database query: those count against a limit of their own.
		const known = looks.get(query.user.toLowerCase());
		if (!(known && known.until > Date.now()) && visitor && !hit(`avatar-user:${visitor}`, 120, 60_000)) {
			return text(429, 'Too many players looked up. Please wait a minute and try again.', { 'retry-after': '60' });
		}
		const look = await lookOf(query.user).catch((error) => {
			console.error('[octane-cms] avatar imager: a player could not be looked up:', (error as Error).message);
			return undefined;
		});
		// Not the placeholder: it would be kept as this player's picture.
		if (look === undefined) return text(503, 'Players cannot be looked up right now. Please try again later.', { 'retry-after': '60' });
		// An unknown player or an unreadable look is drawn as the placeholder, as Habbo does.
		figure = (look && parseFigure(look)) || parseFigure(PLACEHOLDER_FIGURE);
	}
	if (!figure) return text(400, 'figure is not valid');

	try {
		const image = await avatarImage(query, figure, queryKey(query, figure), () => (!visitor || hit(`avatar:${visitor}`, env.avatarRendersPerMinute, 60_000)) && hit('avatar-all', env.avatarRendersGlobalPerMinute, 60_000));
		if (!image) return text(429, 'Too many new avatars. Please wait a minute and try again.', { 'retry-after': '60' });

		const headers = {
			'content-type': 'image/png',
			'content-length': String(image.png.length),
			etag: image.etag,
			// A look by name can change, and so can a picture that misses something: shorter there.
			'cache-control': query.user || !image.complete ? 'public, max-age=300' : 'public, max-age=86400, stale-while-revalidate=604800',
			'x-content-type-options': 'nosniff',
			// Nothing runs; the browser's own image viewer (opening the address directly) may style itself and show the image.
			'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
			'cross-origin-resource-policy': 'cross-origin',
			'access-control-allow-origin': '*'
		};

		// A proxy that compresses writes the etag as W/"...".
		const known = (event.request.headers.get('if-none-match') ?? '').split(',').map((tag) => tag.trim().replace(/^W\//, ''));
		if (known.includes(image.etag)) return new Response(null, { status: 304, headers: { etag: image.etag, 'cache-control': headers['cache-control'] } });

		return new Response(method === 'HEAD' ? null : new Uint8Array(image.png), { status: 200, headers });
	} catch (error) {
		if (error instanceof ImagerBusy) return text(503, 'Busy drawing avatars. Please try again in a moment.', { 'retry-after': '5' });
		if (error instanceof ImagerUnavailable) return text(503, 'The avatar imager cannot read the figure data right now.', { 'retry-after': '30' });
		console.error('[octane-cms] avatar imager:', error);
		return text(500, 'The avatar could not be drawn.');
	}
};
