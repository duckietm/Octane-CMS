import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { Readable } from 'node:stream';

const TYPES: Record<string, string> = {
	'.png': 'image/png',
	'.gif': 'image/gif',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.webp': 'image/webp',
	'.svg': 'image/svg+xml',
	'.ico': 'image/x-icon',
	'.css': 'text/css; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.json': 'application/json',
	// The Octane client: JSONC configuration and texts, .hab clothes / furni bundles, .dat obfuscated app files.
	'.jsonc': 'application/jsonc',
	'.hab': 'application/octet-stream',
	'.dat': 'application/octet-stream',
	'.woff': 'font/woff',
	'.woff2': 'font/woff2',
	'.ttf': 'font/ttf',
	'.mp3': 'audio/mpeg',
	'.ogg': 'audio/ogg',
	'.html': 'text/html; charset=utf-8',
	'.txt': 'text/plain; charset=utf-8',
	'.xml': 'application/xml',
	'.wasm': 'application/wasm',
	'.swf': 'application/x-shockwave-flash',
	'.map': 'application/json',
	'.nitro': 'application/octet-stream',
	'.webmanifest': 'application/manifest+json'
};

/**
 * The file under `root` that a /assets/... path names, or null when the path leaves the folder, is hidden, or has a
 * type this server does not hand out.
 */
export const assetPath = (root: string, pathname: string, prefix = '/assets/'): string | null => {
	let relative: string;

	if (!pathname.startsWith(prefix)) {
		return null;
	}

	try {
		relative = decodeURIComponent(pathname.slice(prefix.length));
	} catch {
		return null;
	}

	if (relative.includes('\0') || relative.split(/[\\/]/).some((part) => part.startsWith('.'))) {
		return null;
	}

	const base = resolve(root);
	const file = resolve(base, relative);

	if (!file.startsWith(base + sep) || !(extname(file).toLowerCase() in TYPES)) {
		return null;
	}

	return file;
};

/** Whether the browser's copy is still the file: If-None-Match decides when sent, else If-Modified-Since. */
export const notModified = (request: Request, etag: string, mtimeMs: number): boolean => {
	if (request.method !== 'GET' && request.method !== 'HEAD') return false;
	const match = request.headers.get('if-none-match');
	if (match !== null) return match.split(',').some((tag) => tag.trim() === etag || tag.trim() === '*' || tag.trim().replace(/^W\//, '') === etag.replace(/^W\//, ''));
	const since = Date.parse(request.headers.get('if-modified-since') ?? '');
	return Number.isFinite(since) && Math.floor(mtimeMs / 1000) * 1000 <= since;
};

/**
 * Serves /assets from AtomCMS' public/assets (ASSETS_DIR) and /storage from its uploads (STORAGE_DIR), uncopied.
 * Every file carries an ETag and Last-Modified, and a request that already has the file (If-None-Match /
 * If-Modified-Since) gets 304 without it: the game client asks for its files and gamedata with "no-cache", and
 * without these it would download them in full on every start.
 */
export const serveAsset = async (root: string, pathname: string, prefix = '/assets/', request?: Request): Promise<Response | null> => {
	const file = assetPath(root, pathname, prefix);

	if (!file) {
		return null;
	}

	try {
		const info = await stat(file);

		if (!info.isFile()) {
			return null;
		}

		const type = TYPES[extname(file).toLowerCase()];
		const etag = `W/"${info.size.toString(36)}-${Math.floor(info.mtimeMs).toString(36)}"`;
		const lastModified = new Date(Math.floor(info.mtimeMs / 1000) * 1000).toUTCString();
		const headers = {
			'content-type': type,
			// HTML (a game client's index.html) must not be cached: it changes with each client update.
			// A file asked for with the build's cache number (?v=...) never changes under that address: the next build
			// asks for a new one, so the browser and Cloudflare may keep it for a year.
			'cache-control': type.startsWith('text/html') ? 'no-cache' : request && new URL(request.url).searchParams.has('v') ? 'public, max-age=31536000, immutable' : 'public, max-age=86400',
			etag,
			'last-modified': lastModified,
			'x-content-type-options': 'nosniff'
		};

		if (request && notModified(request, etag, info.mtimeMs)) return new Response(null, { status: 304, headers });

		return new Response(Readable.toWeb(createReadStream(file)) as ReadableStream, { headers: { ...headers, 'content-length': String(info.size) } });
	} catch {
		return null;
	}
};
