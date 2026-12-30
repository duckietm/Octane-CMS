import { adsTxt } from '#lib/adsTxt.ts';
import { serveAsset } from '#lib/server/assets.ts';
import { env } from '#lib/server/env.ts';
import { setting } from '#lib/server/settings.ts';
import type { RequestHandler } from './$types';

/** ads.txt: the hotel's own one in PUBLIC_DIR when there is one, else made from the publisher ID in the website settings; without either there is none. */
export const GET: RequestHandler = async ({ request }) => {
	const own = env.publicDir ? await serveAsset(env.publicDir, '/assets/ads.txt', '/assets/', request) : null;
	if (own) return own;

	const text = adsTxt(await setting('google_adsense_publisher_id'));
	const headers = { 'content-type': 'text/plain; charset=utf-8' };
	return text ? new Response(text, { headers: { ...headers, 'cache-control': 'public, max-age=300' } }) : new Response('Not found', { status: 404, headers });
};
