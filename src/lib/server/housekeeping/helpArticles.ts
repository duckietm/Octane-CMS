import { sql } from 'kysely';
import { db } from '../database';
import { forgetHelp } from '../help/articles';
import { seedHelpArticles } from '../help/seed';
import { cleanHtml } from '../html';
import { locales } from '../i18n/messages';

/**
 * Housekeeping → Community → Help articles: the sections and articles of the help center, with every name, title
 * and text per language. English is required; a language left empty shows the English text.
 */
const MAX_NAME = 120;
const MAX_TITLE = 255;
const MAX_BODY = 60_000;

const groupTexts = <T extends { locale: string }>(rows: T[], id: (row: T) => number) => {
	const map = new Map<number, Record<string, T>>();
	for (const row of rows) {
		const texts = map.get(id(row)) ?? {};
		texts[row.locale] = row;
		map.set(id(row), texts);
	}
	return map;
};

/** Every section (in order) with its names per language and its articles (title in English or the first language). */
export const listHelp = async () => {
	const [sections, names, articles, titles] = await Promise.all([
		db().selectFrom('octane_cms_help_sections').select(['id', 'position']).orderBy('position').orderBy('id').execute(),
		db().selectFrom('octane_cms_help_section_texts').selectAll().execute(),
		db().selectFrom('octane_cms_help_articles').select(['id', 'section_id', 'position', 'published', 'updated_at']).orderBy('position').orderBy('id').execute(),
		db().selectFrom('octane_cms_help_article_texts').select(['article_id', 'locale', 'title']).execute()
	]);
	const sectionNames = groupTexts(names, (row) => row.section_id);
	const articleTitles = groupTexts(titles, (row) => row.article_id);
	const all = locales();

	const pick = <T,>(texts: Record<string, T> | undefined) => (texts ? (texts.en ?? Object.values(texts)[0]) : undefined);

	return sections.map((section) => {
		const texts = sectionNames.get(section.id);
		return {
			id: section.id,
			position: section.position,
			name: pick(texts)?.name ?? `#${section.id}`,
			missing: all.filter((locale) => !texts?.[locale]),
			articles: articles
				.filter((article) => article.section_id === section.id)
				.map((article) => {
					const own = articleTitles.get(article.id);
					return {
						id: article.id,
						position: article.position,
						published: article.published === 1,
						title: pick(own)?.title ?? `#${article.id}`,
						missing: all.filter((locale) => !own?.[locale]),
						updatedAt: article.updated_at?.toISOString() ?? null
					};
				})
		};
	});
};

/** The section and article choices for a select. */
export const sectionOptions = async () =>
	(await listHelp()).map((section) => ({ id: section.id, name: section.name }));

export const sectionForEdit = async (id: number) => {
	const section = await db().selectFrom('octane_cms_help_sections').select(['id', 'position']).where('id', '=', id).executeTakeFirst();
	if (!section) return null;
	const names = await db().selectFrom('octane_cms_help_section_texts').select(['locale', 'name']).where('section_id', '=', id).execute();
	return { id: section.id, position: section.position, names: Object.fromEntries(names.map((row) => [row.locale, row.name])) as Record<string, string> };
};

export const articleForEdit = async (id: number) => {
	const article = await db().selectFrom('octane_cms_help_articles').select(['id', 'section_id', 'position', 'published']).where('id', '=', id).executeTakeFirst();
	if (!article) return null;
	const texts = await db().selectFrom('octane_cms_help_article_texts').select(['locale', 'title', 'body']).where('article_id', '=', id).execute();
	return {
		id: article.id,
		sectionId: article.section_id,
		position: article.position,
		published: article.published === 1,
		texts: Object.fromEntries(texts.map((row) => [row.locale, { title: row.title, body: row.body }])) as Record<string, { title: string; body: string }>
	};
};

const position = (value: FormDataEntryValue | null) => {
	const number = Number(value);
	return Number.isInteger(number) && number >= 0 && number <= 100_000 ? number : 0;
};

/** A section from the form: position and name_<locale> for every language (English required). */
export const readSection = (form: FormData) => {
	const names: Record<string, string> = {};
	const errors: Record<string, string> = {};
	for (const locale of locales()) {
		const name = String(form.get(`name_${locale}`) ?? '').trim();
		if (name.length > MAX_NAME) errors[`name_${locale}`] = `At most ${MAX_NAME} characters.`;
		if (name) names[locale] = name;
	}
	if (!names.en) errors.name_en = 'The English name is required.';
	return { values: { position: position(form.get('position')), names }, errors };
};

/** An article from the form: section, position, published, and title_<locale> / body_<locale> (English required). */
export const readArticle = (form: FormData) => {
	const texts: Record<string, { title: string; body: string }> = {};
	const errors: Record<string, string> = {};
	for (const locale of locales()) {
		const title = String(form.get(`title_${locale}`) ?? '').trim();
		const body = String(form.get(`body_${locale}`) ?? '').trim();
		if (title.length > MAX_TITLE) errors[`title_${locale}`] = `At most ${MAX_TITLE} characters.`;
		if (body.length > MAX_BODY) errors[`body_${locale}`] = `At most ${MAX_BODY} characters.`;
		if (title && !body) errors[`body_${locale}`] = 'Write the text too, or leave the title empty.';
		if (body && !title) errors[`title_${locale}`] = 'Give the text a title too, or leave both empty.';
		if (title && body) texts[locale] = { title, body };
	}
	if (!texts.en) errors.title_en ??= 'The English title and text are required.';
	const sectionId = Number(form.get('section_id'));
	if (!Number.isInteger(sectionId) || sectionId < 1) errors.section_id = 'Choose a section.';
	return { values: { sectionId: sectionId || 0, position: position(form.get('position')), published: form.get('published') === 'on', texts }, errors };
};

export const saveSection = async (id: number | null, values: { position: number; names: Record<string, string> }): Promise<number | 'missing'> => {
	const now = new Date();
	const saved = await db().transaction().execute(async (trx) => {
		let sectionId = id;
		if (sectionId === null) {
			const { insertId } = await trx.insertInto('octane_cms_help_sections').values({ position: values.position, created_at: now, updated_at: now }).executeTakeFirstOrThrow();
			sectionId = Number(insertId);
		} else {
			const { numUpdatedRows } = await trx.updateTable('octane_cms_help_sections').set({ position: values.position, updated_at: now }).where('id', '=', sectionId).executeTakeFirst();
			if (Number(numUpdatedRows) === 0) return 'missing' as const;
			await trx.deleteFrom('octane_cms_help_section_texts').where('section_id', '=', sectionId).execute();
		}
		const rows = Object.entries(values.names).map(([locale, name]) => ({ section_id: sectionId, locale, name }));
		await trx.insertInto('octane_cms_help_section_texts').values(rows).execute();
		return sectionId;
	});
	forgetHelp();
	return saved;
};

export const saveArticle = async (
	id: number | null,
	values: { sectionId: number; position: number; published: boolean; texts: Record<string, { title: string; body: string }> }
): Promise<number | 'missing' | 'no-section'> => {
	const section = await db().selectFrom('octane_cms_help_sections').select('id').where('id', '=', values.sectionId).executeTakeFirst();
	if (!section) return 'no-section';
	const now = new Date();
	const fields = { section_id: values.sectionId, position: values.position, published: values.published ? 1 : 0, updated_at: now };
	const saved = await db().transaction().execute(async (trx) => {
		let articleId = id;
		if (articleId === null) {
			const { insertId } = await trx.insertInto('octane_cms_help_articles').values({ ...fields, created_at: now }).executeTakeFirstOrThrow();
			articleId = Number(insertId);
		} else {
			const { numUpdatedRows } = await trx.updateTable('octane_cms_help_articles').set(fields).where('id', '=', articleId).executeTakeFirst();
			if (Number(numUpdatedRows) === 0) return 'missing' as const;
			await trx.deleteFrom('octane_cms_help_article_texts').where('article_id', '=', articleId).execute();
		}
		// Cleaned when saved as well as when shown, so the stored text is already safe.
		const rows = Object.entries(values.texts).map(([locale, text]) => ({ article_id: articleId, locale, title: text.title, body: cleanHtml(text.body) }));
		await trx.insertInto('octane_cms_help_article_texts').values(rows).execute();
		return articleId;
	});
	forgetHelp();
	return saved;
};

/** Removes a section with all its articles. */
export const deleteSection = async (id: number) => {
	await db().transaction().execute(async (trx) => {
		const articles = trx.selectFrom('octane_cms_help_articles').select('id').where('section_id', '=', id);
		await trx.deleteFrom('octane_cms_help_article_texts').where('article_id', 'in', articles).execute();
		await trx.deleteFrom('octane_cms_help_articles').where('section_id', '=', id).execute();
		await trx.deleteFrom('octane_cms_help_section_texts').where('section_id', '=', id).execute();
		await trx.deleteFrom('octane_cms_help_sections').where('id', '=', id).execute();
	});
	forgetHelp();
};

export const deleteArticle = async (id: number) => {
	await db().transaction().execute(async (trx) => {
		await trx.deleteFrom('octane_cms_help_article_texts').where('article_id', '=', id).execute();
		await trx.deleteFrom('octane_cms_help_articles').where('id', '=', id).execute();
	});
	forgetHelp();
};

/** Shows or hides an article on the site. */
export const setArticlePublished = async (id: number, published: boolean) => {
	await db().updateTable('octane_cms_help_articles').set({ published: published ? 1 : 0, updated_at: new Date() }).where('id', '=', id).execute();
	forgetHelp();
};

/** Moves a section or article one place up or down (positions are renumbered 0, 1, 2... on the way). */
export const moveHelpItem = async (kind: 'section' | 'article', id: number, by: -1 | 1) => {
	await db().transaction().execute(async (trx) => {
		let ids: number[];
		if (kind === 'section') {
			ids = (await trx.selectFrom('octane_cms_help_sections').select('id').orderBy('position').orderBy('id').execute()).map((row) => row.id);
		} else {
			const article = await trx.selectFrom('octane_cms_help_articles').select('section_id').where('id', '=', id).executeTakeFirst();
			if (!article) return;
			ids = (await trx.selectFrom('octane_cms_help_articles').select('id').where('section_id', '=', article.section_id).orderBy('position').orderBy('id').execute()).map((row) => row.id);
		}
		const at = ids.indexOf(id);
		const target = at + by;
		if (at < 0 || target < 0 || target >= ids.length) return;
		[ids[at], ids[target]] = [ids[target], ids[at]];
		const table = kind === 'section' ? 'octane_cms_help_sections' : 'octane_cms_help_articles';
		for (const [index, each] of ids.entries()) await trx.updateTable(table).set({ position: index }).where('id', '=', each).execute();
	});
	forgetHelp();
};

/** Puts the starter articles back, only when there are no sections at all (after removing everything). */
export const restoreStarterHelp = async (): Promise<boolean> => {
	const { count } = await db().selectFrom('octane_cms_help_sections').select(sql<number>`count(*)`.as('count')).executeTakeFirstOrThrow();
	if (Number(count) > 0) return false;
	await seedHelpArticles(db());
	forgetHelp();
	return true;
};
