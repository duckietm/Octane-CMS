import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { normalizePath, type Plugin } from 'vite';

/** The theme every other theme builds on: whatever a theme leaves out comes from here. */
export const BASE_THEME = 'Atom-Theme';

/** The theme a build uses when THEME is not set. */
export const DEFAULT_THEME = 'habbo-template';

const THEME_NAME = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

export const themesDir = (root: string): string => resolve(root, 'themes');

export const availableThemes = (root: string): string[] =>
	existsSync(themesDir(root))
		? readdirSync(themesDir(root), { withFileTypes: true })
				.filter((entry) => entry.isDirectory() && THEME_NAME.test(entry.name))
				.map((entry) => entry.name)
		: [];

/** The theme to build with: THEME from the environment (or .env), else the default theme (habbo-template). */
export const activeTheme = (root: string, requested = process.env.THEME): string => {
	const name = (requested ?? '').trim() || (existsSync(join(themesDir(root), DEFAULT_THEME)) ? DEFAULT_THEME : BASE_THEME);

	if (!THEME_NAME.test(name) || !existsSync(join(themesDir(root), name))) {
		throw new Error(`Theme "${name}" not found in themes/ (available: ${availableThemes(root).join(', ') || 'none'}).`);
	}

	return name;
};

/**
 * Resolves `#theme/<file>` to themes/<THEME>/<file> when the active theme has that file, otherwise to
 * themes/Atom-Theme/<file>. So a theme only contains the files it changes.
 */
export const themeResolver = (root: string, theme: string): Plugin => {
	const base = join(themesDir(root), BASE_THEME);
	const active = join(themesDir(root), theme);

	return {
		name: 'octane-cms-theme',
		enforce: 'pre',
		resolveId(source) {
			if (!source.startsWith('#theme/')) return null;

			const relative = source.slice('#theme/'.length);

			if (relative.split('/').some((part) => part === '..' || part === '')) {
				this.error(`Invalid theme import "${source}"`);
			}

			const own = join(active, relative);

			// Forward slashes, as Vite writes module ids: on Windows join() gives backslashes, and vite-plugin-svelte then
			// misses the component's style ("failed to load virtual css module").
			return normalizePath(existsSync(own) ? own : join(base, relative));
		}
	};
};

/** Marks a folder in static/themes/ as a copy of a theme's own static/ folder (so it may be replaced or removed). */
const COPY_MARK = '.from-theme';

/**
 * Each theme keeps its pictures in themes/<name>/static/; they are served as /themes/<name>/... . When the dev server
 * or a build starts, every theme's static/ folder is copied to static/themes/<name>/ (which is not in git), and a
 * copy whose theme is gone is removed: a theme folder that is not there leaves nothing behind in the site.
 */
export const syncThemeStatic = (root: string): string[] => {
	const target = resolve(root, 'static', 'themes');
	const synced: string[] = [];

	for (const name of availableThemes(root)) {
		const source = join(themesDir(root), name, 'static');
		if (!existsSync(source)) continue;
		const copy = join(target, name);
		// A folder someone made by hand (no mark, but files) is left alone. An empty one holds nothing to keep.
		if (existsSync(copy) && !existsSync(join(copy, COPY_MARK)) && readdirSync(copy).length > 0) continue;
		rmSync(copy, { recursive: true, force: true });
		mkdirSync(copy, { recursive: true });
		// Marked before the files are copied: a copy that stops halfway (a file locked on Windows, the start
		// interrupted) is still ours, and the next start copies it again instead of leaving the theme without pictures.
		writeFileSync(join(copy, COPY_MARK), `Copied from themes/${name}/static: change the files there.\n`);
		cpSync(source, copy, { recursive: true });
		synced.push(name);
	}

	if (existsSync(target)) {
		for (const entry of readdirSync(target, { withFileTypes: true })) {
			const copy = join(target, entry.name);
			if (entry.isDirectory() && existsSync(join(copy, COPY_MARK)) && !existsSync(join(themesDir(root), entry.name, 'static'))) {
				rmSync(copy, { recursive: true, force: true });
			}
		}
	}

	return synced;
};

/** Runs syncThemeStatic when the dev server or a build starts. */
export const themeStatic = (root: string): Plugin => ({
	name: 'octane-cms-theme-static',
	config: () => {
		syncThemeStatic(root);
	}
});
