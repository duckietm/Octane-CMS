<script lang="ts">
	import { formatDate } from '#lib/datetime.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ArticlesData } from '#lib/theme.ts';
	import { articleImage, grouped, plainText } from '../components/classic/news';

	/**
	 * The news in the style of a 2010 hotel website: the newest article as the big promo with its picture, the others
	 * below it as a list with a small picture, and the headlines by day on the right.
	 */
	let { data }: { data: ArticlesData } = $props();
	const t = useTranslator();

	const [promo, ...rest] = $derived(data.page === 1 ? data.articles : [null, ...data.articles]);
	const day = (iso: string | null) => (iso ? formatDate(iso, data.locale, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
	type Headline = { id: number; slug: string; title: string; createdAt: string | null };
	const headlines = $derived(grouped<Headline>(data.articles));
	const link = (slug: string) => `/community/article/${encodeURIComponent(slug)}`;
	const pageLink = (to: number) => (to === 1 ? '/community/articles' : `/community/articles?page=${to}`);
</script>

<svelte:head><title>{t()('News')} - {data.site.hotelName}</title></svelte:head>

<div class="classic-page">
	<div class="classic-columns">
		<div class="classic-column-main">
			{#if promo}
				<section class="classic-box classic-box-orange">
					<h2 class="classic-box-title">{t()('Latest news')}</h2>
					<a href={link(promo.slug)} class="classic-promo">
						{#if articleImage(promo.image)}<img src={articleImage(promo.image)} alt="" class="classic-promo-image" />{:else}<span class="classic-promo-image classic-promo-blank"></span>{/if}
						<span class="classic-promo-caption">
							<span class="classic-promo-title">{promo.title}</span>
							{#if plainText(promo.shortStory)}<span class="classic-promo-text">{plainText(promo.shortStory)}</span>{/if}
						</span>
					</a>
					<div class="classic-promo-footer">
						<span class="classic-date">{day(promo.createdAt)}</span>
						<a href={link(promo.slug)} class="classic-button classic-button-orange">{t()('Read more')} &raquo;</a>
					</div>
				</section>
			{/if}

			<section class="classic-box classic-box-blue">
				<h2 class="classic-box-title">{t()('Hotel News')}</h2>
				<div class="classic-box-body">
					{#each rest as article (article!.id)}
						<a href={link(article!.slug)} class="classic-news-row">
							{#if articleImage(article!.image)}<img src={articleImage(article!.image)} alt="" />{:else}<span class="classic-thumb-blank"></span>{/if}
							<span class="classic-news-row-text">
								<span class="classic-news-row-title">{article!.title}</span>
								<span class="classic-date">{day(article!.createdAt)}</span>
								{#if plainText(article!.shortStory)}<span class="classic-news-row-story">{plainText(article!.shortStory)}</span>{/if}
							</span>
						</a>
					{:else}
						{#if !promo}<p class="classic-empty">{t()('No news yet.')}</p>{/if}
					{/each}

					{#if data.pages > 1}
						<nav class="classic-pager" aria-label={t()('Page :page of :pages', { page: data.page, pages: data.pages })}>
							{#if data.page > 1}<a href={pageLink(data.page - 1)}>&laquo; {t()('Newer news')}</a>{:else}<span></span>{/if}
							<span>{t()('Page :page of :pages', { page: data.page, pages: data.pages })}</span>
							{#if data.page < data.pages}<a href={pageLink(data.page + 1)}>{t()('Older news')} &raquo;</a>{:else}<span></span>{/if}
						</nav>
					{/if}
				</div>
			</section>
		</div>

		<aside class="classic-column-side">
			<section class="classic-box classic-box-blue">
				<h2 class="classic-box-title">{t()('News')}</h2>
				<div class="classic-box-body classic-headlines">
					{#each headlines as { group, articles } (group)}
						<h3>{t()(group)}</h3>
						<ul>
							{#each articles as article (article.id)}<li><a href={link(article.slug)}>{article.title}</a></li>{/each}
						</ul>
					{/each}
				</div>
			</section>
		</aside>
	</div>
</div>
