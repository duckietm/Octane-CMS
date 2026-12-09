import { db } from '../database';
import { cleanHtml } from '../html';
import { forget, memo } from '../memo';
import { setting } from '../settings';
import { themeValues } from '../themeSettings';
import { themeName } from '#lib/theme.ts';

/**
 * The help center's knowledge base: sections of articles, each with its name, title and text per language. A
 * language without its own text shows the English one. ":hotel" in any text becomes the hotel's name.
 */
export interface HelpArticleLink {
	id: number;
	slug: string;
	title: string;
}

export interface HelpArticle extends HelpArticleLink {
	body: string;
	sectionId: number;
	updatedAt: string | null;
}

export interface HelpSection {
	id: number;
	slug: string;
	name: string;
	articles: HelpArticle[];
}

export interface HelpSearchHit extends HelpArticleLink {
	section: { slug: string; name: string };
	snippet: string;
}

/** How many articles the knowledge base's front page shows per section (like Zendesk's Copenhagen theme). */
export const HELP_HOME_ARTICLES = 6;

/** A title as part of an address: "How do I log in?" → how-do-i-log-in. */
export const helpSlugPart = (title: string): string =>
	title
		.normalize('NFKD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 80);

export const helpSlug = (id: number, title: string): string => {
	const part = helpSlugPart(title);
	return part ? `${id}-${part}` : String(id);
};

/** The id at the start of an address part ("12-how-do-i-log-in" → 12). */
export const helpSlugId = (slug: string): number | null => {
	const match = /^(\d{1,9})(?:-|$)/.exec(slug);
	return match ? Number(match[1]) : null;
};

const escapeHtml = (text: string) =>
	text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

/** The text of an article without its HTML, for search results. */
export const helpPlainText = (html: string): string =>
	html
		.replace(/<[^>]*>/g, ' ')
		.replace(/&nbsp;/g, ' ')
		.replace(/&amp;/g, '&')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
		.replace(/\s+/g, ' ')
		.trim();

const pick = <T extends { locale: string }>(rows: T[] | undefined, locale: string): T | undefined =>
	rows?.find((row) => row.locale === locale) ?? rows?.find((row) => row.locale === 'en') ?? rows?.[0];

const groupBy = <T, K>(rows: T[], key: (row: T) => K) => {
	const groups = new Map<K, T[]>();
	for (const row of rows) {
		const name = key(row);
		const group = groups.get(name);
		if (group) group.push(row);
		else groups.set(name, [row]);
	}
	return groups;
};

const isoDate = (value: Date | string | null) =>
	value === null ? null : value instanceof Date ? value.toISOString() : new Date(value).toISOString();

const load = async (locale: string): Promise<HelpSection[]> => {
	const locales = [...new Set([locale, 'en'])];
	const [sections, sectionTexts, articles, articleTexts, hotel] = await Promise.all([
		db().selectFrom('octane_cms_help_sections').select(['id', 'position']).orderBy('position').orderBy('id').execute(),
		db().selectFrom('octane_cms_help_section_texts').selectAll().where('locale', 'in', locales).execute(),
		db()
			.selectFrom('octane_cms_help_articles')
			.select(['id', 'section_id', 'updated_at'])
			.where('published', '=', 1)
			.orderBy('position')
			.orderBy('id')
			.execute(),
		db().selectFrom('octane_cms_help_article_texts').selectAll().where('locale', 'in', locales).execute(),
		setting('hotel_name', 'Hotel')
	]);
	const sectionNames = groupBy(sectionTexts, (row) => row.section_id);
	const texts = groupBy(articleTexts, (row) => row.article_id);
	const bySection = groupBy(articles, (row) => row.section_id);
	const plainName = (text: string) => text.replaceAll(':hotel', hotel);
	const htmlName = escapeHtml(hotel);

	return sections.flatMap((section) => {
		const name = pick(sectionNames.get(section.id), locale)?.name;
		if (!name) return [];
		return [
			{
				id: section.id,
				slug: helpSlug(section.id, plainName(name)),
				name: plainName(name),
				articles: (bySection.get(section.id) ?? []).flatMap((article) => {
					const text = pick(texts.get(article.id), locale);
					if (!text) return [];
					const title = plainName(text.title);
					return [
						{
							id: article.id,
							slug: helpSlug(article.id, title),
							title,
							body: cleanHtml(text.body.replaceAll(':hotel', htmlName)),
							sectionId: section.id,
							updatedAt: isoDate(article.updated_at)
						}
					];
				})
			}
		];
	});
};

/** Every section with its published articles in this language; kept a minute. */
export const helpSections = (locale: string): Promise<HelpSection[]> => memo(`help:${locale}`, 60_000, () => load(locale));

/** Shows changes from the housekeeping at once. */
export const forgetHelp = (): void => forget('help:');

const link = ({ id, slug, title }: HelpArticleLink): HelpArticleLink => ({ id, slug, title });

/** The knowledge base's front page: every section that has articles, with its first few. */
export const helpHome = async (locale: string) =>
	(await helpSections(locale))
		.filter((section) => section.articles.length > 0)
		.map((section) => ({
			id: section.id,
			slug: section.slug,
			name: section.name,
			count: section.articles.length,
			articles: section.articles.slice(0, HELP_HOME_ARTICLES).map(link)
		}));

/** One section with all its articles, or null. */
export const helpSection = async (id: number, locale: string) => {
	const section = (await helpSections(locale)).find((item) => item.id === id);
	return section ? { id: section.id, slug: section.slug, name: section.name, articles: section.articles.map(link) } : null;
};

/** One article with its section and the section's articles, or null. */
export const helpArticle = async (id: number, locale: string) => {
	for (const section of await helpSections(locale)) {
		const article = section.articles.find((item) => item.id === id);
		if (article)
			return {
				article,
				section: { id: section.id, slug: section.slug, name: section.name },
				/** Every article of the section, this one included, in order. */
				siblings: section.articles.map(link),
				related: section.articles.filter((item) => item.id !== id).map(link)
			};
	}
	return null;
};

const SNIPPET = 160;

/** Articles whose title or text holds every word of the query, titles first. */
export const helpSearch = async (query: string, locale: string, limit = 50): Promise<HelpSearchHit[]> => {
	const words = query.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 10);
	if (words.length === 0) return [];
	const hits: (HelpSearchHit & { score: number })[] = [];
	for (const section of await helpSections(locale)) {
		for (const article of section.articles) {
			const title = article.title.toLowerCase();
			const plain = helpPlainText(article.body);
			const text = plain.toLowerCase();
			if (!words.every((word) => title.includes(word) || text.includes(word))) continue;
			const at = Math.max(0, ...words.map((word) => text.indexOf(word)).filter((index) => index >= 0).slice(0, 1));
			const start = Math.max(0, at - 40);
			const snippet = (start > 0 ? '…' : '') + plain.slice(start, start + SNIPPET).trim() + (start + SNIPPET < plain.length ? '…' : '');
			hits.push({
				...link(article),
				section: { slug: section.slug, name: section.name },
				snippet,
				score: words.filter((word) => title.includes(word)).length
			});
		}
	}
	return hits
		.sort((a, b) => b.score - a.score)
		.slice(0, limit)
		.map(({ score: _score, ...hit }) => hit);
};

/** Whether the theme in use shows the help articles (housekeeping: Theme settings → Help articles). */
export const helpArticlesEnabled = async (): Promise<boolean> => (await themeValues())[themeName]?.help_articles === '1';
