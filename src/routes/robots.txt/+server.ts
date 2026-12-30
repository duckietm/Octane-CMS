import { serveAsset } from '#lib/server/assets.ts';
import { env } from '#lib/server/env.ts';
import type { RequestHandler } from './$types';

/** robots.txt: the hotel's own one in PUBLIC_DIR when there is one, else the pages for players only are kept out and the sitemap is named. */
export const GET: RequestHandler = async ({ request }) => {
	const own = env.publicDir ? await serveAsset(env.publicDir, '/assets/robots.txt', '/assets/', request) : null;
	if (own) return own;

	// Never names the housekeeping: it does not show that it exists.
	const lines = ['User-agent: *', ...['/api/', '/auth/', '/game/', '/user/', '/reset-password/', '/verify-mail/'].map((path) => `Disallow: ${path}`), '', `Sitemap: ${env.origin}/sitemap.xml`, ''];
	return new Response(lines.join('\n'), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
};
