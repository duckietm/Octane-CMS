<script lang="ts">
	import { formatDate } from '#lib/datetime.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { HomeData } from '#lib/theme.ts';

	/** The guest front page: the latest news (one featured, six more) beside the hotel's info boxes. */
	let { data }: { data: HomeData } = $props();
	const t = useTranslator();
	const featured = $derived(data.articles[0] ?? null);
	const rest = $derived(data.articles.slice(1, 7));
	const href = (slug: string) => `/community/article/${encodeURIComponent(slug)}`;
	const image = (file: string) => (file ? `url(${JSON.stringify(`/storage/${file}`)})` : undefined);
	const day = (iso: string | null | undefined) => (iso ? formatDate(new Date(iso), data.locale, { year: 'numeric', month: 'short', day: 'numeric' }) : '');
</script>

<svelte:head>
	<title>{data.site.hotelName} - {t()('Make friends & chat in a virtual world')}</title>
</svelte:head>

{#snippet meta(article: HomeData['articles'][number])}
	<p class="hb-meta">
		{day(article.date)}{#if article.tags?.length}<span>&nbsp;|&nbsp;</span>{#each article.tags as tag, index (tag.id)}<b>{tag.name}</b>{index < article.tags.length - 1 ? ', ' : ''}{/each}{:else if article.author}<span>&nbsp;|&nbsp;</span><b>{article.author.username}</b>{/if}
	</p>
{/snippet}

<div class="hb-home">
<section>
	<h2 class="hb-title hb-condensed mb-5">{t()('Latest news')}</h2>

	{#if featured}
		<div class="hb-news">
			<a href={href(featured.slug)} class="hb-featured">
				<div class="hb-featured-image" style:background-image={image(featured.image)}></div>
				<div class="hb-featured-text">
					<h3 class="hb-condensed">{featured.title}</h3>
					{@render meta(featured)}
					{#if featured.summary}<p class="hb-summary">{featured.summary}</p>{/if}
				</div>
			</a>

			{#each rest as article (article.id)}
				<a href={href(article.slug)} class="hb-card">
					<div class="hb-card-thumb" style:background-image={image(article.image)}></div>
					<div class="min-w-0">
						<h3 class="hb-condensed">{article.title}</h3>
						{@render meta(article)}
						{#if article.summary}<p class="hb-summary line-clamp-4">{article.summary}</p>{/if}
					</div>
				</a>
			{/each}
		</div>

		<div class="hb-more hb-condensed">
			<a href="/community/articles">{t()('More news')} <span aria-hidden="true">»</span></a>
		</div>
	{:else}
		<p class="hb-empty">{t()('There is currently no articles')}</p>
	{/if}
</section>

<aside class="flex flex-col gap-6">
	<section class="hb-box">
		<h3 class="hb-condensed">{t()('Safety tips')}</h3>
		<p class="hb-box-body">{t()('Protect yourself with awareness!')} <a href="/safety">{t()('Learn how to stay safe on the internet.')}</a></p>
	</section>
	<section class="hb-box">
		<h3 class="hb-condensed">{t()('Join us')}</h3>
		<p class="hb-box-body">
			{t()('There is currently :online users online', { online: data.online })}.
			<a href="/register">{t()('Create a free account and be a part of :hotel!', { hotel: data.site.hotelName })}</a>
		</p>
	</section>
	{#if data.site.discord}
		<section class="hb-box">
			<h3 class="hb-condensed">{t()('Discord')}</h3>
			<p class="hb-box-body">{t()('Chat with other players, hear about events first and get help.')} <a href={data.site.discord} target="_blank" rel="noopener noreferrer">{t()('Join our Discord')}</a></p>
		</section>
	{/if}
</aside>
</div>
