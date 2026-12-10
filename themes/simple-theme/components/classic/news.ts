/** An article picture: an upload (kept under /storage), a path on this site or a full address. */
export const articleImage = (image: string | null | undefined): string | null =>
	!image ? null : /^(https?:)?\/\//.test(image) || image.startsWith('/') ? image : `/storage/${image}`;

/** A summary as text: a summary written with HTML shows its words, not its tags. */
export const plainText = (html: string | null | undefined): string =>
	(html ?? '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/\s+/g, ' ').trim();

export type NewsGroup = 'Today' | 'Yesterday' | 'This week' | 'This month' | 'Earlier';

const DAY = 24 * 3600 * 1000;

/** Which heading of the news list an article falls under (its age in the visitor's days, as the old news pages). */
export const groupOf = (iso: string | null, now = new Date()): NewsGroup => {
	if (!iso) return 'Earlier';
	const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
	const at = new Date(iso).getTime();
	if (at >= midnight) return 'Today';
	if (at >= midnight - DAY) return 'Yesterday';
	if (at >= midnight - 6 * DAY) return 'This week';
	if (at >= midnight - 30 * DAY) return 'This month';
	return 'Earlier';
};

/** The articles under their headings, in the order of the list (newest first). */
export const grouped = <T extends { createdAt: string | null }>(articles: T[], now = new Date()): { group: NewsGroup; articles: T[] }[] => {
	const groups: { group: NewsGroup; articles: T[] }[] = [];
	for (const article of articles) {
		const group = groupOf(article.createdAt, now);
		const last = groups.at(-1);
		if (last?.group === group) last.articles.push(article);
		else groups.push({ group, articles: [article] });
	}
	return groups;
};
