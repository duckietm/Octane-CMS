import type { Kysely } from 'kysely';
import type { Database } from '../db/schema';

/** One language of the starter help articles (src/lib/server/help/starter/<locale>.json). */
export interface StarterHelp {
	sections: { name: string; articles: { title: string; body: string }[] }[];
}

const starters = import.meta.glob<StarterHelp>('./starter/*.json', { eager: true, import: 'default' });

/** The starter help articles by language code. Every language has the same sections and articles in the same order. */
export const starterHelp = (): Map<string, StarterHelp> =>
	new Map(Object.entries(starters).map(([path, help]) => [path.replace(/^.*\/(\w+)\.json$/, '$1'), help]));

/**
 * Fills an empty help center with the starter sections and articles, in every language there is a starter for.
 * Does nothing once the hotel has sections of its own, so staff changes are never overwritten.
 */
export const seedHelpArticles = async (db: Kysely<Database>): Promise<void> => {
	const existing = await db.selectFrom('octane_cms_help_sections').select('id').limit(1).executeTakeFirst();
	if (existing) return;

	const all = starterHelp();
	const english = all.get('en');
	if (!english) return;
	const now = new Date();

	await db.transaction().execute(async (trx) => {
		for (const [sectionIndex, section] of english.sections.entries()) {
			const { insertId } = await trx
				.insertInto('octane_cms_help_sections')
				.values({ position: sectionIndex, created_at: now, updated_at: now })
				.executeTakeFirstOrThrow();
			const sectionId = Number(insertId);
			const names = [...all].flatMap(([locale, help]) => {
				const name = help.sections[sectionIndex]?.name;
				return name ? [{ section_id: sectionId, locale, name }] : [];
			});
			await trx.insertInto('octane_cms_help_section_texts').values(names).execute();

			for (const [articleIndex] of section.articles.entries()) {
				const article = await trx
					.insertInto('octane_cms_help_articles')
					.values({ section_id: sectionId, position: articleIndex, published: 1, created_at: now, updated_at: now })
					.executeTakeFirstOrThrow();
				const articleId = Number(article.insertId);
				const texts = [...all].flatMap(([locale, help]) => {
					const text = help.sections[sectionIndex]?.articles[articleIndex];
					return text?.title && text.body ? [{ article_id: articleId, locale, title: text.title, body: text.body }] : [];
				});
				await trx.insertInto('octane_cms_help_article_texts').values(texts).execute();
			}
		}
	});
};
