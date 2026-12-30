import { relative, sep } from 'node:path';
import type { Plugin } from 'vite';

/**
 * The cache number of a build: BUILD_ID from the environment when set (a git commit, a CI run), else the time of the
 * build in base 36. Every `vite build` gets a new one, so a CDN such as Cloudflare (which keys its cache on the full
 * address, query string included) fetches every static file afresh after a deploy.
 */
export const buildId = (requested = process.env.BUILD_ID): string => {
	const id = (requested ?? '').trim().replace(/[^A-Za-z0-9_.-]/g, '');
	return id || Date.now().toString(36);
};

/** Files served from static/ (and AtomCMS' public/assets): what a cache number is added to. */
const FILES = 'png|gif|jpe?g|webp|avif|svg|ico|bmp|mp3|ogg|wav|mp4|webm|css|js|json|woff2?|ttf|otf|swf|txt|xml';
const PICTURES = 'png|gif|jpe?g|webp|avif|svg|ico|bmp|mp3|ogg|wav|mp4|webm';

/**
 * '/assets/x.png', "/images/x.gif", url(/themes/x/y.png): an address of this site's own, without a query. Never a
 * pattern with a * (import.meta.glob of the themes' theme.json and lang files): with a query it finds nothing.
 */
const LITERAL = new RegExp(`(['"\`(])(/(?:assets|images|octane|themes)/[^'"\`()\\s?#$*\\\\]*\\.(?:${FILES}))(?=['"\`)])`, 'gi');

/** \`\${assets}/x.png\`, url(\${assets}/x.png) and src="{assets}/x.png": a game's folder of pictures. */
const TEMPLATE = new RegExp(`(\\$?\\{[\\w.]+\\}/[\\w./-]*\\.(?:${PICTURES}))(?=[\`)"'])`, 'gi');

/** Adds `?v=<build>` to the static file addresses in a piece of source (exported for the tests). */
export const stampSource = (code: string, build: string): string =>
	code.replace(LITERAL, (_, open: string, path: string) => `${open}${path}?v=${build}`).replace(TEMPLATE, (_, path: string) => `${path}?v=${build}`);

/** url(../../../assets/x.png) in a built style sheet: Vite drops the query of a static file in CSS, so it is added again. */
const CSS_URL = new RegExp(`url\\((['"]?)((?:[^'"()?#\\s]*/)?(?:assets|images|octane|themes)/[^'"()?#\\s]*\\.(?:${FILES}))\\1\\)`, 'gi');

/** Adds `?v=<build>` to the static file addresses in a built style sheet (not to Vite's own hashed files in _app/, nor another site's). */
export const stampCss = (css: string, build: string): string =>
	css.replace(CSS_URL, (whole, quote: string, path: string) => (path.includes('_app/') || path.includes('//') ? whole : `url(${quote}${path}?v=${build}${quote})`));

/** Source this site and its themes are built from; not data that ends up in the database (migrations, the default logo, JSON). */
const stamped = (root: string, id: string): boolean => {
	const [file, query = ''] = id.split('?');
	const path = relative(root, file).split(sep).join('/');
	if (path.startsWith('..') || !/^(src|themes)\//.test(path)) return false;
	if (/\.test\.|\/migrations\.ts$|\/logoGenerator\.ts$|\.json$/.test(path)) return false;
	return /\.(svelte|ts|js|css)$/.test(path) || /lang\.css/.test(query);
};

/**
 * Stamps the build's cache number on every static file address in the site's source when building: `/assets/x.png`
 * becomes `/assets/x.png?v=<build>` in components, scripts and style sheets (the server renders and the browser runs
 * the same code, so both ask for the same address), and in the built style sheets. Addresses that already carry a
 * query keep it as it is.
 */
export const cacheBust = (root: string, build: string): Plugin => ({
	name: 'octane-cms-cache-bust',
	apply: 'build',
	enforce: 'pre',
	transform(code, id) {
		if (!stamped(root, id)) return null;
		const next = stampSource(code, build);
		return next === code ? null : { code: next, map: null };
	},
	generateBundle(_, bundle) {
		for (const file of Object.values(bundle)) {
			if (file.type === 'asset' && file.fileName.endsWith('.css') && typeof file.source === 'string') file.source = stampCss(file.source, build);
		}
	}
});
