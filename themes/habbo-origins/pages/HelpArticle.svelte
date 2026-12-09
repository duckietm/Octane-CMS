<script lang="ts">
	import { formatDay } from '#lib/datetime.ts';
	import SubNav from '../components/help/SubNav.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { HelpArticleData } from '#lib/theme.ts';

	/** One help article: the section's articles on the left, the article, then Submit a request and Return to top. */
	let { data }: { data: HelpArticleData } = $props();
	const t = useTranslator();
	let sidebarOpen = $state(false);
</script>

<svelte:head><title>{data.article.title} – {data.site.hotelName}</title></svelte:head>

<div class="zd-container" id="article-top">
	<SubNav crumbs={[{ label: data.section.name, href: `/help-center/sections/${data.section.slug}` }]} />

	<div class="zd-article-container">
		<!-- As on Zendesk: on a phone the section's articles fold away under their title. -->
		<aside class={['zd-article-sidebar', sidebarOpen && 'open']} aria-labelledby="section-articles-title">
			<h2 class="zd-collapsible-sidebar-title" id="section-articles-title">
				<button type="button" class="zd-sidebar-toggle" aria-expanded={sidebarOpen} onclick={() => (sidebarOpen = !sidebarOpen)}>{t()('Articles in this section')}</button>
			</h2>
			<ul class="zd-article-list">
				{#each data.siblings as item (item.id)}
					<li><a href={`/help-center/articles/${item.slug}`} class="zd-sidenav-item" aria-current={item.id === data.article.id ? 'page' : undefined}>{item.title}</a></li>
				{/each}
			</ul>
		</aside>

		<article class="zd-article">
			<header class="zd-article-header">
				<h1 class="zd-article-title">{data.article.title}</h1>
				{#if data.article.updatedAt}<p class="zd-article-meta">{t()('Updated')}: {formatDay(new Date(data.article.updatedAt), data.locale)}</p>{/if}
			</header>
			<!-- Cleaned on the server. -->
			<section class="zd-article-body">{@html data.article.body}</section>

			<footer class="zd-article-footer">
				<div class="zd-article-more-questions">
					{t()('Have more questions?')} <a href="/help-center/tickets/create">{t()('Submit a request')}</a>
				</div>
				<div class="zd-article-return-to-top"><a href="#article-top">{t()('Return to top')} ⌃</a></div>
			</footer>

			{#if data.related.length}
				<section class="zd-related-articles">
					<h3>{t()('Related articles')}</h3>
					<ul>
						{#each data.related.slice(0, 5) as item (item.id)}<li><a href={`/help-center/articles/${item.slug}`}>{item.title}</a></li>{/each}
					</ul>
				</section>
			{/if}
		</article>
	</div>
</div>
