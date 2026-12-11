import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { dirname, posix, resolve } from 'node:path';
import { loadEnv, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { buildId, cacheBust } from './tools/cacheBust.ts';
import { activeTheme, themeResolver, themeStatic } from './tools/theme.ts';

/**
 * The avatar imager's worker thread as a file of its own in the server build (server/imager-worker.js), and its
 * address written into the pool (imagerPool.ts), relative to the chunk the pool ends up in. `vite dev` has no
 * worker file: the imager then draws on the main thread.
 */
const imagerWorker = (root: string): Plugin => {
	const pool = resolve(root, 'src/lib/server/imager/imagerPool.ts');
	const worker = resolve(root, 'src/lib/server/imager/imagerWorker.ts');
	const fileName = 'imager-worker.js';
	const placeholder = /(['"])__OCTANE_IMAGER_WORKER__\1/g;
	let emitted = false;

	return {
		name: 'octane-imager-worker',
		apply: 'build',
		buildStart() {
			emitted = false;
		},
		transform(code, id) {
			if (resolve(id.split('?')[0]) !== pool || emitted) return null;
			this.emitFile({ type: 'chunk', id: worker, fileName });
			emitted = true;
			return null;
		},
		renderChunk(code, chunk) {
			if (!emitted || !placeholder.test(code)) return null;
			placeholder.lastIndex = 0;
			let relative = posix.relative(dirname(chunk.fileName), fileName);
			if (!relative.startsWith('.')) relative = `./${relative}`;
			return { code: code.replace(placeholder, `new URL(${JSON.stringify(relative)}, import.meta.url).href`), map: null };
		}
	};
};

/**
 * The Content Security Policy every page is sent with. Scripts run only from this site (SvelteKit signs its own
 * start-up script with a nonce per page) and from the two bot checks; text a player or staff member wrote can
 * therefore never run as a script, even if a cleaning step were ever missed. Pictures, videos and frames may come
 * from any https address: the avatar imager, article pictures, YouTube and the game client live wherever the
 * hotel put them. Forms may leave the site only over https (the social logins and PayPal redirect there).
 */
const contentSecurityPolicy = (dev: boolean): NonNullable<Parameters<typeof sveltekit>[0]>['csp'] => {
	const web: ('https:' | 'http:')[] = dev ? ['https:', 'http:'] : ['https:'];
	return {
		mode: 'auto',
		directives: {
			'default-src': ['self'],
			'script-src': ['self', 'https://challenges.cloudflare.com', 'https://www.google.com/recaptcha/', 'https://www.gstatic.com/recaptcha/'],
			// Style attributes come from Svelte's style: bindings and from cleaned article text (colours, alignment).
			'style-src': ['self', 'unsafe-inline'],
			'img-src': ['self', 'data:', 'blob:', 'https:', 'http:'],
			'media-src': ['self', ...web],
			'font-src': ['self', 'data:'],
			'connect-src': ['self', 'https://challenges.cloudflare.com', 'https://www.google.com', ...(dev ? (['ws:', 'wss:'] as const) : [])],
			'frame-src': ['self', ...web],
			'worker-src': ['self', 'blob:'],
			'object-src': ['none'],
			'base-uri': ['self'],
			'form-action': ['self', ...web],
			'frame-ancestors': ['self']
		}
	};
};

export default defineConfig(({ command, mode }) => {
	const root = process.cwd();
	// THEME may sit in .env too; the build picks the theme, so switching themes means building again.
	const theme = activeTheme(root, process.env.THEME ?? loadEnv(mode, root, '').THEME);
	// Each build's cache number, added to every static file address (?v=...): after a deploy Cloudflare and the
	// browsers fetch the new files instead of serving yesterday's. BUILD_ID (e.g. a git commit) may set it.
	const building = command === 'build';
	const build = buildId(process.env.BUILD_ID ?? loadEnv(mode, root, '').BUILD_ID);

	return {
		plugins: [imagerWorker(root), cacheBust(root, build), themeStatic(root), themeResolver(root, theme), tailwindcss(), sveltekit({ adapter: adapter({ out: 'build' }), csrf: { trustedOrigins: ['https://appleid.apple.com'] }, csp: contentSecurityPolicy(mode === 'development'), version: { name: build } })],
		define: { __OCTANE_CMS_THEME__: JSON.stringify(theme), ...(building ? { __OCTANE_BUILD__: JSON.stringify(build) } : {}) },
		test: {
			include: ['src/**/*.test.ts', 'tools/**/*.test.ts'],
			environment: 'node'
		}
	};
});
