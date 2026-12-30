import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** Every text a theme hands to the translator (`t()(...)` or `t(...)`), read from its source files. */
const themeTexts = (theme: string) => {
	const root = new URL(`../../../themes/${theme}/`, import.meta.url);
	const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith('.svelte'));
	const texts = new Set<string>();
	for (const file of files) {
		const source = readFileSync(new URL(file, root), 'utf8');
		for (const match of source.matchAll(/\bt(?:\(\))?\(\s*(['"])((?:\\.|(?!\1).)*)\1/g)) texts.add(match[2].replace(/\\(['"])/g, '$1'));
	}
	return [...texts];
};

/** The themes this copy of the CMS has (a private theme may not be here). */
const present = (theme: string) => existsSync(new URL(`../../../themes/${theme}/`, import.meta.url));

/** A theme's own texts for one language (themes/<name>/lang/<file>), or none. */
const ownTexts = (theme: string, file: string): Record<string, string> => {
	const path = new URL(`../../../themes/${theme}/lang/${file}`, import.meta.url);
	return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as Record<string, string>) : {};
};

describe.each(
	(
		[
			['habbo-template', 300],
			['simple-theme', 40],
			['habbo-origins', 40]
		] as const
	).filter(([theme]) => present(theme))
)('%s texts', (theme, least) => {
	it('finds the texts of the theme', () => {
		expect(themeTexts(theme).length).toBeGreaterThan(least);
	});

	it('has every text of the theme in every lang file', () => {
		const texts = themeTexts(theme);
		const dir = new URL('./i18n/lang/', import.meta.url);
		for (const file of readdirSync(dir).filter((name) => name.endsWith('.json'))) {
			const messages = { ...(JSON.parse(readFileSync(new URL(file, dir), 'utf8')) as Record<string, string>), ...ownTexts(theme, file) };
			expect(texts.filter((text) => !(text in messages)), file).toEqual([]);
		}
	});
});
