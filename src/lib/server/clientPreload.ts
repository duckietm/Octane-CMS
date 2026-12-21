import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { assetPath } from './assets';
import { clientPathAllowed } from './client';
import { env } from './env';
import { settings } from './settings';

/**
 * What the site can fetch ahead for the Octane client while a player is still on the website, so entering the hotel
 * takes the heavy files from the browser's cache instead of the network.
 *
 * - Code: the client's build lists its code in a Vite manifest (manifest.json next to index.html). The hashed chunks
 *   it names (the renderer, pixi, react, the views: megabytes together) are loaded as plain modules and cached by the
 *   browser. The entry (assets/app.js) and the CSS are left out: the loader gives them its own ?v= every build.
 * - Gamedata: FurnitureData, the texts, the figure map, ... at the addresses the client will ask for. The client
 *   reads them from its configuration (configuration/config.jsonc and the files it lists, or the old
 *   renderer-config.json / ui-config.json), with the same ${...} and %timestamp% the renderer fills in. The client
 *   asks for them with "no-cache": the server then answers 304 and the copy fetched here is used. Split gamedata (an
 *   address ending in "/") is followed through its manifests, as the renderer's loadGamedata does. Nothing is
 *   fetched ahead when the client loads its configuration encrypted (secureAssetsEnabled).
 */

export interface ClientPreload {
	/** Changes when the client or its gamedata addresses change (the players' browsers then fetch them once more). */
	version: string;
	/** Other sites the files come from: connected to early. */
	origins: string[];
	/** The code chunks to fetch, as full URLs. */
	files: string[];
	/** The gamedata to fetch, as full URLs. */
	data: string[];
}

const REFRESH_MS = 10 * 60_000;
const MAX_TEXT_BYTES = 2 * 1024 * 1024;
const MAX_FILES = 80;
const MAX_DATA = 60;

/** The renderer's own defaults for the gamedata keys a hotel's files may leave out (Octane configuration-keys.json). */
const GAMEDATA_DEFAULTS: Record<string, string | string[]> = {
	'gamedata.url': '${asset.url}',
	'external.texts.url': ['${gamedata.url}/config/ExternalTexts.json?t=%timestamp%', '${gamedata.url}/config/UITexts.jsonc?t=%timestamp%'],
	'furnidata.url': '${gamedata.url}/config/FurnitureData.json?t=%timestamp%',
	'productdata.url': '${gamedata.url}/config/ProductData.json?t=%timestamp%',
	'avatar.actions.url': '${gamedata.url}/config/HabboAvatarActions.json?t=%timestamp%',
	'avatar.figuremap.url': '${gamedata.url}/config/FigureMap.json?t=%timestamp%',
	'avatar.effectmap.url': '${gamedata.url}/config/EffectMap.json?t=%timestamp%',
	'avatar.figuredata.url': ''
};
/** The gamedata the client loads while it starts, in the order it needs them. */
const GAMEDATA_KEYS = ['external.texts.url', 'avatar.figuremap.url', 'avatar.figuredata.url', 'avatar.actions.url', 'avatar.effectmap.url', 'furnidata.url', 'productdata.url'];
const DEFAULT_TIERS = ['core', 'custom', 'seasonal'];

interface ManifestChunk {
	file?: unknown;
	isEntry?: unknown;
	imports?: unknown;
}

let cached: { at: number; value: ClientPreload | null } | null = null;
let loading: Promise<void> | null = null;

/** The client's folder (nitro_path) as a URL ending in "/", or null when it is not set or not allowed. */
const clientBase = async (): Promise<URL | null> => {
	const path = (await settings()).get('nitro_path') ?? '/client/nitro';
	if (!clientPathAllowed(path)) return null;
	try {
		return new URL(`${path.replace(/\/+$/, '').replace(/\/index\.html$/, '')}/`, env.origin);
	} catch {
		return null;
	}
};

/**
 * A text file of the client: from PUBLIC_DIR when the site serves it itself, else over http(s). At most 2 MB, no
 * redirects, five seconds; null when it is missing.
 */
const readText = async (url: URL): Promise<string | null> => {
	if (env.publicDir && url.origin === new URL(env.origin).origin) {
		// assetPath keeps it inside PUBLIC_DIR (no "..", no hidden folders); a .vite/ folder is added after that check.
		const vite = url.pathname.endsWith('/.vite/manifest.json');
		const file = assetPath(env.publicDir, `/assets${decodeURIComponent(vite ? url.pathname.replace('/.vite/', '/') : url.pathname)}`);
		if (file) {
			const path = vite ? join(file, '..', '.vite', 'manifest.json') : file;
			const info = await stat(path).catch(() => null);
			if (info?.isFile() && info.size <= MAX_TEXT_BYTES) return readFile(path, 'utf8');
		}
	}

	try {
		const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(5_000) });
		if (!response.ok || Number(response.headers.get('content-length') ?? 0) > MAX_TEXT_BYTES) return null;
		const text = await response.text();
		return text.length <= MAX_TEXT_BYTES ? text : null;
	} catch {
		return null;
	}
};

/** JSON with // and /* *\/ comments and trailing commas, as the client reads its configuration (JSONC). */
export const parseJsonc = (text: string): unknown => {
	let out = '';
	for (let index = 0; index < text.length; index++) {
		const char = text[index];
		if (char === '"') {
			const start = index;
			for (index++; index < text.length && text[index] !== '"'; index++) if (text[index] === '\\') index++;
			out += text.slice(start, index + 1);
		} else if (char === '/' && text[index + 1] === '/') {
			while (index < text.length && text[index] !== '\n') index++;
			out += '\n';
		} else if (char === '/' && text[index + 1] === '*') {
			index = text.indexOf('*/', index + 2);
			if (index < 0) break;
			index++;
		} else out += char;
	}
	return JSON.parse(out.replace(/,(\s*[}\]])/g, '$1'));
};

const readJson = async (url: URL): Promise<Record<string, unknown> | null> => {
	const text = await readText(url);
	if (text === null) return null;
	try {
		const json = parseJsonc(text);
		return json && typeof json === 'object' && !Array.isArray(json) ? (json as Record<string, unknown>) : null;
	} catch {
		return null;
	}
};

/** The hashed chunks of the manifest: the entry's own imports first (needed at start), then the rest. */
export const chunksOf = (manifest: Record<string, ManifestChunk>): string[] => {
	const files: string[] = [];
	const seen = new Set<string>();
	const add = (key: string, follow: boolean) => {
		if (seen.has(key)) return;
		seen.add(key);
		const chunk = manifest[key];
		const file = typeof chunk?.file === 'string' ? chunk.file : null;
		// Only plain, hashed JavaScript files in the build: the entry (app.js) has its own ?v= from the loader.
		if (file && chunk?.isEntry !== true && /^[\w./-]+-[\w-]{6,}\.js$/.test(file) && !file.includes('..') && !files.includes(file)) files.push(file);
		if (follow && Array.isArray(chunk?.imports)) for (const next of chunk.imports) if (typeof next === 'string') add(next, true);
	};

	for (const key of Object.keys(manifest).filter((name) => manifest[name]?.isEntry === true)) {
		seen.add(key);
		const imports = manifest[key]?.imports;
		if (Array.isArray(imports)) for (const next of imports) if (typeof next === 'string') add(next, true);
	}
	for (const key of Object.keys(manifest)) add(key, false);
	return files.slice(0, MAX_FILES);
};

/**
 * The client's configuration as the renderer ends up with it: the files config.jsonc lists (or the old two), later
 * files winning, on top of the renderer's defaults for the gamedata keys. Null when the client loads it encrypted.
 */
const clientConfiguration = async (base: URL): Promise<Map<string, unknown> | null> => {
	const mode = (await readJson(new URL('configuration/client-mode.json', base))) ?? {};
	if (mode.secureAssetsEnabled === true) return null;

	const configured = typeof mode.plainConfigBaseUrl === 'string' && mode.plainConfigBaseUrl ? mode.plainConfigBaseUrl : '';
	let folder: URL;
	try {
		folder = configured ? new URL(configured.endsWith('/') ? configured : `${configured}/`, base) : new URL('configuration/', base);
	} catch {
		return null;
	}

	const listing = await readJson(new URL('config.jsonc', folder));
	const listed = Array.isArray(listing?.['config.files']) ? (listing['config.files'] as unknown[]).filter((file): file is string => typeof file === 'string' && /^[\w./-]+\.jsonc?$/.test(file) && !file.includes('..') && !file.startsWith('/')) : [];
	const files = listed.length ? listed : ['renderer-config.json', 'ui-config.json'];

	const values = new Map<string, unknown>(Object.entries(GAMEDATA_DEFAULTS));
	for (const document of await Promise.all(files.map((file) => readJson(new URL(file, folder))))) {
		for (const [key, value] of Object.entries(document ?? {})) values.set(key, value);
	}
	return values;
};

/** A value with ${key} filled in from the configuration (a few levels deep) and %timestamp% as the renderer has it. */
export const interpolate = (value: string, values: Map<string, unknown>): string => {
	let out = value;
	for (let depth = 0; depth < 6 && /\$\{[^}]+\}/.test(out); depth++) {
		out = out.replace(/\$\{([^}]+)\}/g, (piece, key: string) => {
			const found = values.get(key);
			return typeof found === 'string' || typeof found === 'number' ? String(found) : piece;
		});
	}
	const version = values.get('gamedata.version');
	const stamp = (typeof version === 'string' && version) || typeof version === 'number' ? encodeURIComponent(String(version)) : '1';
	return out.replace(/%timestamp%/gi, stamp);
};

const looksLikeDirectory = (url: URL) => url.pathname.endsWith('/');

/** A split gamedata folder as the renderer reads it: its manifests that exist and every file they list. */
const splitGamedata = async (folder: URL): Promise<string[]> => {
	const urls: string[] = [];
	const manifestOf = async (at: URL): Promise<Record<string, unknown> | null> => {
		for (const name of ['manifest.jsonc', 'manifest.json']) {
			const json = await readJson(new URL(name, at));
			if (json) {
				urls.push(new URL(name, at).href);
				return json;
			}
		}
		return null;
	};
	const filesOf = (json: Record<string, unknown> | null) => (Array.isArray(json?.files) ? (json.files as unknown[]).filter((file): file is string => typeof file === 'string' && !file.includes('..')) : []);

	const root = await manifestOf(folder);
	for (const file of filesOf(root)) urls.push(new URL(file.replace(/^\/+/, ''), folder).href);
	const tiers = Array.isArray(root?.tiers) && root.tiers.length ? (root.tiers as unknown[]).filter((tier): tier is string => typeof tier === 'string' && /^[\w-]+$/.test(tier)) : DEFAULT_TIERS;
	for (const tier of tiers) {
		const tierFolder = new URL(`${tier}/`, folder);
		for (const file of filesOf(await manifestOf(tierFolder))) urls.push(new URL(file.replace(/^\/+/, ''), tierFolder).href);
	}
	return urls;
};

/** The gamedata addresses the client asks for while it starts (plain http(s) only). */
const gamedataUrls = async (base: URL): Promise<string[]> => {
	const values = await clientConfiguration(base);
	if (!values) return [];

	const document = new URL('index.html', base);
	const urls: string[] = [];
	for (const key of GAMEDATA_KEYS) {
		const value = values.get(key);
		for (const raw of Array.isArray(value) ? value : [value]) {
			if (typeof raw !== 'string' || !raw) continue;
			const filled = interpolate(raw, values);
			// Something still unfilled (a key the hotel did not set, %locale%) is not an address to fetch.
			if (/\$\{|%[a-z]+%/i.test(filled)) continue;
			let url: URL;
			try {
				url = new URL(filled, document);
			} catch {
				continue;
			}
			if (url.protocol !== 'https:' && url.protocol !== 'http:') continue;
			if (looksLikeDirectory(url)) urls.push(...(await splitGamedata(url)));
			else urls.push(url.href);
		}
	}
	return [...new Set(urls)].slice(0, MAX_DATA);
};

const load = async (): Promise<ClientPreload | null> => {
	const base = await clientBase();
	if (!base) return null;

	const manifest = (await readJson(new URL('manifest.json', base))) ?? (await readJson(new URL('.vite/manifest.json', base)));
	const files = manifest ? chunksOf(manifest as Record<string, ManifestChunk>).map((file) => new URL(file, base).href) : [];
	const data = await gamedataUrls(base).catch(() => []);
	if (files.length === 0 && data.length === 0) return null;

	const site = new URL(env.origin).origin;
	const origins = [...new Set([...files, ...data].map((url) => new URL(url).origin))].filter((origin) => origin !== site).slice(0, 4);
	const version = createHash('sha256').update([...files, ...data].join('\n')).digest('hex').slice(0, 16);
	return { version, origins, files, data };
};

/**
 * The client's files to fetch ahead, or null (not known yet, nothing found, turned off with CLIENT_PRELOAD=0). Never
 * waits for the client: the first request after a start or a refresh starts reading it and gets the older answer.
 */
export const clientPreload = (): ClientPreload | null => {
	if (process.env.CLIENT_PRELOAD === '0') return null;
	if ((!cached || Date.now() - cached.at > REFRESH_MS) && !loading) {
		loading = load()
			.catch(() => null)
			.then((value) => {
				cached = { at: Date.now(), value };
			})
			.finally(() => {
				loading = null;
			});
	}
	return cached?.value ?? null;
};

/** The day and night hotel view of the client (Octane's HotelDayNightSceneView), for a theme that draws it. */
export interface ClientHotelView {
	/** The folder with its pictures (stretch/, hours/, common/, hotelview-orange.png), a full URL without a "/" at the end. */
	assets: string;
	/** Stars, sun, moon, fireflies and the night's ghost (hotelview.daynight.effects.enabled). */
	effects: boolean;
}

/** The client's own default for the pictures' folder (Octane configurationDefaults.json). */
const DAY_NIGHT_ASSETS_DEFAULT = '${asset.url}/hotelview';

/**
 * Where the client's day and night pictures are, from its configuration (hotelview.daynight.assets.url, else the
 * client's default), as a plain http(s) URL; null when it cannot be worked out (a key the hotel did not set).
 */
export const hotelViewFrom = (values: Map<string, unknown>, document: URL): ClientHotelView | null => {
	const configured = values.get('hotelview.daynight.assets.url');
	const filled = interpolate(typeof configured === 'string' && configured ? configured : DAY_NIGHT_ASSETS_DEFAULT, values);
	if (/\$\{|%[a-z]+%/i.test(filled)) return null;
	let url: URL;
	try {
		url = new URL(filled, document);
	} catch {
		return null;
	}
	if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
	return { assets: url.href.replace(/\/+$/, ''), effects: values.get('hotelview.daynight.effects.enabled') !== false };
};

let hotelViewCache: { at: number; value: ClientHotelView | null } | null = null;
let hotelViewLoading: Promise<void> | null = null;

/**
 * The client's day and night hotel view, or null (not known yet, no client, an encrypted configuration). Like
 * clientPreload it never waits: the first request after a start or a refresh starts reading and gets the older answer.
 */
export const clientHotelView = (): ClientHotelView | null => {
	if ((!hotelViewCache || Date.now() - hotelViewCache.at > REFRESH_MS) && !hotelViewLoading) {
		hotelViewLoading = (async () => {
			const base = await clientBase();
			const values = base ? await clientConfiguration(base) : null;
			return base && values ? hotelViewFrom(values, new URL('index.html', base)) : null;
		})()
			.catch(() => null)
			.then((value) => {
				hotelViewCache = { at: Date.now(), value };
			})
			.finally(() => {
				hotelViewLoading = null;
			});
	}
	return hotelViewCache?.value ?? null;
};
