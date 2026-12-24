<script lang="ts">
	import { formatDate } from '#lib/datetime.ts';
	import { page } from '$app/state';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ArticlesData } from '#lib/theme.ts';

	/**
	 * habbo-origins: the news as on the Origins community page. On top "Everything | category | ...", then every
	 * article as a row: the picture on a little shelf, the title in capitals, the date and its category, the summary.
	 * Under it Newer and Older.
	 */
	let { data }: { data: ArticlesData } = $props();
	const t = useTranslator();
	/** An article picture: a file in storage, or an address of its own (/assets/..., https://...). */
	const picture = (image: string) => (/^(https?:)?\//.test(image) ? image : `/storage/${image}`);
	const day = (iso: string | null) => formatDate(iso, data.locale, { month: 'short', day: 'numeric', year: 'numeric' });

	/** This list's address with one value changed (the page number is dropped unless it is the one changed). */
	const href = (changes: Record<string, string | null>) => {
		const params = new URLSearchParams(page.url.search);
		params.delete('page');
		for (const [key, value] of Object.entries(changes)) {
			if (value === null) params.delete(key);
			else params.set(key, value);
		}
		const query = params.toString();
		return `/community/articles${query ? `?${query}` : ''}`;
	};
	/** A summary as plain text (some are written with HTML). */
	const plain = (text: string) =>
		text
			.replace(/<[^>]*>/g, ' ')
			.replace(/&nbsp;/g, ' ')
			.replace(/&(amp|lt|gt|quot|apos|#39);/g, (_, name: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'" })[name] ?? '')
			.replace(/\s+/g, ' ')
			.trim();
	const categories = $derived(data.categories.filter((category: { id: number; count: number }) => category.count > 0 || category.id === data.category?.id));
</script>

<svelte:head><title>{t()('News')} - {data.site.hotelName}</title></svelte:head>

<section class="ho-news">
	{#if categories.length}
		<header class="ho-news-header">
			<span class="sr-only">{t()('Show me news about:')}</span>
			<nav class="ho-news-categories" aria-label={t()('Categories')}>
				<ul>
					<li><a href={href({ category: null, tag: null })} aria-current={!data.category && !data.tag ? 'page' : undefined}>{t()('Everything')}</a></li>
					{#each categories as category (category.id)}
						<li><a href={href({ category: category.slug, tag: null })} aria-current={data.category?.id === category.id ? 'page' : undefined}>{category.name}</a></li>
					{/each}
				</ul>
			</nav>
		</header>
	{/if}

	{#if data.tag || data.search || data.author}
		<p class="ho-news-filter">
			{#if data.tag}<span>{t()('Tag')}: <b>{data.tag.name}</b></span>{/if}
			{#if data.search}<span>{t()('Search')}: <b>{data.search}</b></span>{/if}
			{#if data.author}<span>{t()('Author')}: <b>{data.author}</b></span>{/if}
			<a href="/community/articles">{t()('Show everything')}</a>
		</p>
	{/if}

	{#each data.articles as article (article.id)}
		{const link = $derived(`/community/article/${encodeURIComponent(article.slug)}`)}
		<article class="ho-news-item">
			<a href={link} class="ho-news-thumb" tabindex="-1" aria-hidden="true">
				{#if article.image}<img src={picture(article.image)} alt="" loading="lazy" />{/if}
			</a>
			<div class="ho-news-text">
				<h2 class="ho-news-title"><a href={link}>{article.title}</a></h2>
				<p class="ho-news-info">
					<time datetime={article.createdAt ?? undefined}>{day(article.createdAt)}</time>
					{#if article.category}<span class="ho-news-sep">|</span><a href={href({ category: article.category.slug, tag: null })} class="ho-news-category">{article.category.name}</a>{/if}
					{#each article.tags as tag (tag.id)}<a href={href({ tag: String(tag.id), category: null })} class="ho-news-category">{tag.name}</a>{/each}
				</p>
				{#if article.shortStory}<p class="ho-news-summary">{plain(article.shortStory)}</p>{/if}
			</div>
		</article>
	{:else}
		<p class="ho-news-empty">{t()('There is currently no articles')}</p>
	{/each}

	<footer class="ho-news-footer">
		<nav aria-label={t()('Pages')}>
			{#if data.page > 1}<a href={href({ page: String(data.page - 1) })} rel="prev">&laquo; {t()('Newer')}</a>{/if}
			{#if data.page < data.pages}<a href={href({ page: String(data.page + 1) })} rel="next">{t()('Older')} &raquo;</a>{/if}
		</nav>
		<form method="GET" action="/community/articles" class="ho-news-search" role="search">
			<input name="search" value={data.search} maxlength="100" placeholder={t()('Search articles')} aria-label={t()('Search articles')} />
			<button>{t()('Search')}</button>
		</form>
	</footer>
</section>
