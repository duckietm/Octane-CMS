import { serveAsset } from '#lib/server/assets.ts';
import { db } from '#lib/server/database.ts';
import { env } from '#lib/server/env.ts';
import { GAMES, gamesOn } from '#lib/server/games/index.ts';
import { memo } from '#lib/server/memo.ts';
import { sitemapXml } from '#lib/server/sitemap.ts';
import type { RequestHandler } from './$types';

/** The pages a visitor can open without logging in. */
const PAGES = ['/', '/register', '/community/articles', '/leaderboard', '/help-center/rules'];

const build = async (): Promise<string> => {
	const [articles, games] = await Promise.all([
		db().selectFrom('website_articles').select(['slug', 'created_at', 'updated_at']).where('deleted_at', 'is', null).orderBy('id', 'desc').limit(5000).execute(),
		gamesOn()
	]);
	return sitemapXml(env.origin, [
		...[...PAGES, ...(games ? ['/games', ...GAMES.map((game) => `/games/${game.key}`)] : [])].map((path) => ({ path })),
		...articles.map((row) => ({ path: `/community/article/${encodeURIComponent(row.slug)}`, changed: row.updated_at ?? row.created_at }))
	]);
};

/** sitemap.xml for search engines: the hotel's own one in PUBLIC_DIR, else the public pages, the games and the news. Built at most every ten minutes. */
export const GET: RequestHandler = async ({ request }) => {
	const own = env.publicDir ? await serveAsset(env.publicDir, '/assets/sitemap.xml', '/assets/', request) : null;
	return own ?? new Response(await memo('sitemap', 600_000, build), { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=600' } });
};
