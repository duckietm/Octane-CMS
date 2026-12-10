import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../database', () => ({ db: () => ({}) }));

const { helpPlainText, helpSlug, helpSlugId, helpSlugPart } = await import('./articles');
const { starterHelp } = await import('./seed');

describe('help article addresses', () => {
	it('makes Zendesk-like addresses from the id and title', () => {
		expect(helpSlug(12, 'How do I log in?')).toBe('12-how-do-i-log-in');
		expect(helpSlug(3, 'Qu’est-ce que les Hobbas ?')).toBe('3-qu-est-ce-que-les-hobbas');
		expect(helpSlug(4, 'Ünlü mobilyalar')).toBe('4-unlu-mobilyalar');
		expect(helpSlug(5, '???')).toBe('5');
		expect(helpSlugPart('a'.repeat(200))).toHaveLength(80);
	});

	it('reads the id back from an address', () => {
		expect(helpSlugId('12-how-do-i-log-in')).toBe(12);
		expect(helpSlugId('12')).toBe(12);
		expect(helpSlugId('12abc')).toBeNull();
		expect(helpSlugId('how-12')).toBeNull();
		expect(helpSlugId('9999999999')).toBeNull();
	});

	it('turns an article into plain text for search results', () => {
		expect(helpPlainText('<p>Go to the <a href="/shop">Shop</a> &amp; buy&nbsp;credits.</p><ul><li>One</li></ul>')).toBe('Go to the Shop & buy credits. One');
	});
});

/** Every page of the website as a pattern: [slug] and [[optional]] parts match one path segment. */
const sitePages = (): RegExp[] => {
	const root = join(process.cwd(), 'src/routes');
	const patterns: RegExp[] = [];
	const walk = (dir: string, parts: string[]) => {
		for (const name of readdirSync(dir)) {
			const path = join(dir, name);
			if (statSync(path).isDirectory()) walk(path, /^\(.*\)$/.test(name) ? parts : [...parts, name]);
			else if (/^\+(page\.svelte|server\.ts)$/.test(name)) {
				const regex = parts.map((part) => (/^\[\[.*\]\]$/.test(part) ? '(?:/[^/]+)?' : /^\[.*\]$/.test(part) ? '/[^/]+' : `/${part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)).join('');
				patterns.push(new RegExp(`^${regex || '/'}$`));
			}
		}
	};
	walk(root, []);
	return patterns;
};

describe('starter help articles', () => {
	const all = starterHelp();
	const english = all.get('en')!;
	const hrefs = (html: string) => [...html.matchAll(/href="([^"]*)"/g)].map((match) => match[1]);

	it('come in every language of the site with the same sections and articles', () => {
		const languages = readdirSync(join(process.cwd(), 'src/lib/server/i18n/lang')).map((file) => file.replace('.json', ''));
		expect([...all.keys()].sort()).toEqual(languages.sort());
		for (const [locale, help] of all) {
			expect(help.sections.map((section) => section.articles.length), locale).toEqual(english.sections.map((section) => section.articles.length));
			help.sections.forEach((section, at) => {
				expect(section.name, locale).toBeTruthy();
				section.articles.forEach((article, index) => {
					const source = english.sections[at].articles[index];
					expect(article.title.length, `${locale}: ${article.title}`).toBeLessThanOrEqual(255);
					expect(article.body, `${locale}: ${article.title}`).toBeTruthy();
					// The same links (a search link may use a translated word) and the hotel name in the same places.
					const links = (html: string) => hrefs(html).map((href) => href.replace(/query=.*$/, 'query='));
					expect(links(article.body), `${locale}: ${article.title}`).toEqual(links(source.body));
					expect(article.body.split(':hotel').length, `${locale}: ${article.title}`).toBe(source.body.split(':hotel').length);
				});
			});
		}
	});

	it('only link to pages that exist on the website', () => {
		const pages = sitePages();
		const links = new Set(english.sections.flatMap((section) => section.articles.flatMap((article) => hrefs(article.body))));
		expect(links.size).toBeGreaterThan(10);
		for (const link of links) {
			expect(link.startsWith('/'), link).toBe(true);
			const path = link.replace(/[?#].*$/, '');
			expect(pages.some((page) => page.test(path)), `${link} is not a page of the website`).toBe(true);
		}
	});
});
