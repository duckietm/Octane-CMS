import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { normalizePath } from 'vite';
import { describe, expect, it } from 'vitest';
import { activeTheme, themeResolver } from './theme.ts';

const project = () => {
	const root = mkdtempSync(join(tmpdir(), 'octane-theme-'));
	mkdirSync(join(root, 'themes/Atom-Theme/pages'), { recursive: true });
	mkdirSync(join(root, 'themes/My-Theme/pages'), { recursive: true });
	writeFileSync(join(root, 'themes/Atom-Theme/pages/Home.svelte'), '');
	writeFileSync(join(root, 'themes/Atom-Theme/Layout.svelte'), '');
	writeFileSync(join(root, 'themes/My-Theme/pages/Home.svelte'), '');
	return root;
};

const resolve = (root: string, theme: string, id: string) =>
	(themeResolver(root, theme).resolveId as (this: { error: (m: string) => never }, id: string) => string | null).call(
		{ error: (message: string) => { throw new Error(message); } },
		id
	);

describe('themes', () => {
	it('takes a file from the active theme, else from Atom-Theme', () => {
		const root = project();
		expect(resolve(root, 'My-Theme', '#theme/pages/Home.svelte')).toBe(normalizePath(join(root, 'themes/My-Theme/pages/Home.svelte')));
		expect(resolve(root, 'My-Theme', '#theme/Layout.svelte')).toBe(normalizePath(join(root, 'themes/Atom-Theme/Layout.svelte')));
		expect(resolve(root, 'My-Theme', '#theme/Layout.svelte')).not.toContain('\\');
		expect(resolve(root, 'My-Theme', './other.svelte')).toBeNull();
	});

	it('refuses imports that leave the theme folder', () => {
		expect(() => resolve(project(), 'My-Theme', '#theme/../src/hooks.server.ts')).toThrow();
	});

	it('defaults to Atom-Theme and refuses unknown or odd names', () => {
		const root = project();
		expect(activeTheme(root, undefined)).toBe('Atom-Theme');
		mkdirSync(join(root, 'themes/habbo-template'));
		expect(activeTheme(root, undefined)).toBe('habbo-template');
		expect(activeTheme(root, 'Atom-Theme')).toBe('Atom-Theme');
		expect(activeTheme(root, 'My-Theme')).toBe('My-Theme');
		expect(() => activeTheme(root, 'Nope')).toThrow('not found');
		expect(() => activeTheme(root, '../x')).toThrow();
	});
});
