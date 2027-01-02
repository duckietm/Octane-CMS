import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { env } from '../env';
import { parseJsonc } from '../jsonc';
import { FigureData, FigureMap } from './figureData';
import { FigureLibrary } from './library';
import type { AvatarQuery } from './params';
import { drawAvatar } from './draw';
import { EffectAnimation, EffectMap } from './effects';
import { encodeApng, encodePng } from './png';
import { librariesFor, type FigureParts } from './render';
import { AvatarStructure } from './structure';

/**
 * The drawing half of the avatar imager: the figure data, the clothes' libraries and the drawing of one picture. It
 * runs in the imager's worker threads (imagerWorker.ts), so a heavy picture never holds up the site; without workers
 * (vite dev, tests) imager.ts calls it directly. Each thread keeps its own figure data and libraries.
 */

/** This thread's share of AVATAR_LIBRARY_CACHE_MB (a worker gets the budget divided by the number of workers). */
let libraryShareMb: number | null = null;
export const setLibraryBudget = (mb: number): void => {
	libraryShareMb = Math.max(16, mb);
};
const libraryBudgetMb = (): number => libraryShareMb ?? env.avatarLibraryCacheMb;

/** Bumped when the drawing itself changes, so cached images are drawn again. */
const IMAGER_VERSION = 6;
const MAX_DATA_BYTES = 64 * 1024 * 1024;
const MAX_LIBRARY_BYTES = 48 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 15_000;
const DATA_REFRESH_MS = 10 * 60_000;
/** How long a library that could not be read is left alone, and so how long a picture without it is good for. */
export const MISSING_LIBRARY_MS = 5 * 60_000;

export class ImagerUnavailable extends Error {}

/** There is no such file, which is another matter than one that cannot be read right now. */
class NotThere extends Error {}

const isUrl = (source: string) => /^https?:\/\//i.test(source);

/** A file on this machine or an http(s) download, at most `limit` bytes. */
const readSource = async (source: string, limit: number): Promise<Buffer> => {
	if (!isUrl(source)) {
		const path = resolve(source);
		const info = await stat(path).catch((error: NodeJS.ErrnoException) => {
			throw error.code === 'ENOENT' ? new NotThere(error.message) : error;
		});
		if (info.size > limit) throw new Error(`${path} is too large`);
		return readFile(path);
	}

	const response = await fetch(source, { redirect: 'error', signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
	if (response.status === 404 || response.status === 410) throw new NotThere(`${response.status} for ${source}`);
	if (!response.ok || !response.body) throw new Error(`${response.status} for ${source}`);
	if (Number(response.headers.get('content-length') ?? 0) > limit) throw new Error(`${source} is too large`);

	const chunks: Uint8Array[] = [];
	let total = 0;
	for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
		total += chunk.length;
		if (total > limit) throw new Error(`${source} is too large`);
		chunks.push(chunk);
	}
	return Buffer.concat(chunks);
};

export interface Gamedata {
	structure: AvatarStructure;
	figureData: FigureData;
	figureMap: FigureMap;
	/** The effect map, when AVATAR_EFFECTMAP is set and readable; without it effects are left out. */
	effectMap: EffectMap | null;
	version: string;
}

let gamedata: Gamedata | null = null;
let gamedataLoading: Promise<Gamedata> | null = null;
let gamedataCheckedAt = 0;

const loadGamedata = async (): Promise<Gamedata> => {
	const [figureDataBytes, figureMapBytes, actionsBytes, effectMapBytes] = await Promise.all([
		readSource(env.avatarFigureData, MAX_DATA_BYTES),
		readSource(env.avatarFigureMap, MAX_DATA_BYTES),
		env.avatarActions ? readSource(env.avatarActions, MAX_DATA_BYTES) : Promise.resolve(null),
		// A missing or broken effect map only leaves effects out.
		env.avatarEffectMap
			? readSource(env.avatarEffectMap, MAX_DATA_BYTES).catch((error) => {
					console.warn('[octane-cms] avatar imager: the effect map could not be read:', (error as Error).message);
					return null;
				})
			: Promise.resolve(null)
	]);

	const hash = createHash('sha256').update(String(IMAGER_VERSION)).update(figureDataBytes).update(figureMapBytes);
	if (actionsBytes) hash.update(actionsBytes);
	if (effectMapBytes) hash.update(effectMapBytes);
	// Where the libraries are as well: a picture drawn without clothes, from the wrong folder, is not one to keep.
	hash.update(JSON.stringify([env.avatarClothes, env.avatarEffects]));
	const version = hash.digest('hex').slice(0, 16);
	if (gamedata?.version === version) return gamedata;

	const next: Gamedata = {
		structure: new AvatarStructure(actionsBytes ? parseJsonc(actionsBytes.toString('utf8')) : undefined),
		figureData: new FigureData(parseJsonc(figureDataBytes.toString('utf8'))),
		figureMap: new FigureMap(parseJsonc(figureMapBytes.toString('utf8'))),
		effectMap: null,
		version
	};
	if (effectMapBytes) {
		try {
			next.effectMap = new EffectMap(parseJsonc(effectMapBytes.toString('utf8')));
		} catch (error) {
			console.warn('[octane-cms] avatar imager: the effect map is not readable:', (error as Error).message);
		}
	}

	// New figure data can mean new clothes: libraries are read again.
	libraries.clear();
	librariesBytes = 0;
	missingLibraries.clear();
	animationsOf = new WeakMap();
	return next;
};

/** The version last asked for that this thread did not have: looked for once, not for every picture. */
let wantedVersion = '';

/**
 * The figure data, read once and looked at again every ten minutes; a failed refresh keeps the last good one. Each
 * thread reads it on its own: a worker asked for a picture of another `version` than it has looks again at once.
 */
export const getGamedata = async (version?: string): Promise<Gamedata> => {
	const isBehind = !!version && !!gamedata && gamedata.version !== version && wantedVersion !== version;
	if (isBehind) wantedVersion = version;
	if (gamedata && !isBehind && Date.now() - gamedataCheckedAt < DATA_REFRESH_MS) return gamedata;
	if (!gamedataLoading) {
		gamedataLoading = loadGamedata()
			.then((loaded) => {
				gamedata = loaded;
				return loaded;
			})
			.catch((error) => {
				console.error('[octane-cms] avatar imager: figure data could not be read:', (error as Error).message);
				if (gamedata) return gamedata;
				throw new ImagerUnavailable('figure data unavailable');
			})
			.finally(() => {
				gamedataCheckedAt = Date.now();
				gamedataLoading = null;
			});
	}
	return gamedataLoading;
};

/** Loaded libraries, least recently used first, within AVATAR_LIBRARY_CACHE_MB. */
const libraries = new Map<string, FigureLibrary>();
let librariesBytes = 0;
const librariesLoading = new Map<string, Promise<FigureLibrary | null>>();
/** Libraries not to be looked for again until then; `failed` when it may well be there, but could not be read. */
const missingLibraries = new Map<string, { until: number; failed: boolean }>();

type LibraryKind = 'clothes' | 'effect';

const librarySource = (name: string, kind: LibraryKind): string => {
	const clothes = kind === 'effect' ? env.avatarEffects : env.avatarClothes;
	if (isUrl(clothes)) return clothes.includes('%libname%') ? clothes.replaceAll('%libname%', encodeURIComponent(name)) : `${clothes.replace(/\/+$/, '')}/${encodeURIComponent(name)}.hab`;
	return join(resolve(clothes), `${name}.hab`);
};

/** Clothes and effects can come from different places: kept apart. */
const libraryKey = (libraryName: string, kind: LibraryKind): string => (kind === 'effect' ? `fx:${libraryName}` : libraryName);

const getLibrary = async (libraryName: string, kind: LibraryKind = 'clothes'): Promise<FigureLibrary | null> => {
	const name = libraryKey(libraryName, kind);
	const loaded = libraries.get(name);
	if (loaded) {
		libraries.delete(name);
		libraries.set(name, loaded);
		return loaded;
	}
	if ((missingLibraries.get(name)?.until ?? 0) > Date.now()) return null;

	let loading = librariesLoading.get(name);
	if (!loading) {
		loading = readSource(librarySource(libraryName, kind), MAX_LIBRARY_BYTES)
			.then((bytes) => {
				const library = new FigureLibrary(bytes);
				libraries.set(name, library);
				librariesBytes += library.size;
				const budget = libraryBudgetMb() * 1024 * 1024;
				for (const [key, old] of libraries) {
					if (librariesBytes <= budget || key === name) break;
					libraries.delete(key);
					librariesBytes -= old.size;
				}
				return library;
			})
			.catch((error) => {
				// A part whose library is missing is left out of the picture, as the client does.
				const failed = !(error instanceof NotThere);
				if (failed || isUrl(librarySource(libraryName, kind))) console.warn(`[octane-cms] avatar imager: library ${name}:`, (error as Error).message);
				missingLibraries.set(name, { until: Date.now() + MISSING_LIBRARY_MS, failed });
				return null;
			})
			.finally(() => librariesLoading.delete(name));
		librariesLoading.set(name, loading);
	}
	return loading;
};

/** Whether a library getLibrary had nothing of could not be read, so that it may be there the next time. */
const hasFailed = (libraryName: string, kind: LibraryKind = 'clothes'): boolean => missingLibraries.get(libraryKey(libraryName, kind))?.failed ?? false;

/** How long each frame of an animation shows: the client's avatar animation speed. */
const FRAME_MS = 100;

/** An effect library's animations, read once per library (and figure data). */
let animationsOf = new WeakMap<FigureLibrary, EffectAnimation[]>();

const animationsIn = (library: FigureLibrary, structure: AvatarStructure): EffectAnimation[] => {
	let list = animationsOf.get(library);
	if (!list) {
		list = [];
		for (const [key, raw] of Object.entries(library.animations ?? {})) {
			const animation = new EffectAnimation(raw, (id) => structure.actionById(id), (state) => structure.actionByState(state));
			// The animation's own name (fx.4, dance.1); the manifest's key when it has none.
			list.push(animation.name ? animation : new EffectAnimation({ ...(raw as object), name: key }, (id) => structure.actionById(id), (state) => structure.actionByState(state)));
		}
		animationsOf.set(library, list);
	}
	return list;
};

export interface Drawing {
	png: Uint8Array;
	/** False when a library could not be read, so that something is missing from the picture. */
	complete: boolean;
	/** The version of the figure data it was drawn with. */
	version: string;
}

/** Draws one avatar picture (PNG, or APNG for an animation) with the figure data it is given. */
export const drawPng = async (query: AvatarQuery, figure: FigureParts, data: Gamedata): Promise<Drawing> => {
	const refs = librariesFor(figure, query.actions, data);
	const found = await Promise.all(refs.map((ref) => getLibrary(ref.name)));
	let complete = !refs.some((ref, index) => ref.listed && !found[index] && hasFailed(ref.name));
	const loaded = found.filter((library): library is FigureLibrary => !!library);

	// Effects and dances: their libraries from the effect map; their animations by name, their art searched with the clothes.
	const animations = new Map<string, EffectAnimation>();
	if (data.effectMap) {
		for (const action of query.actions) {
			if (action.state !== 'fx' && action.state !== 'dance') continue;
			const key = `${action.state}.${action.parameter || '1'}`;
			const names = data.effectMap.librariesOf(key);
			const effectLibraries = await Promise.all(names.map((name) => getLibrary(name, 'effect')));
			if (names.some((name, index) => !effectLibraries[index] && hasFailed(name, 'effect'))) complete = false;
			for (const library of effectLibraries) {
				if (!library) continue;
				loaded.push(library);
				for (const animation of animationsIn(library, data.structure)) if (!animations.has(animation.name)) animations.set(animation.name, animation);
			}
		}
	}

	const frames = drawAvatar(
		{ figure, direction: query.direction, headDirection: query.headDirection, actions: query.actions, headOnly: query.headOnly, frame: query.frame, size: query.size },
		{ ...data, libraries: loaded, animations }
	);
	return { png: frames.length > 1 ? encodeApng(frames, FRAME_MS) : encodePng(frames[0]), complete, version: data.version };
};
