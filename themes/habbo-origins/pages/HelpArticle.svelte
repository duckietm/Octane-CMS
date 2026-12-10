<script lang="ts">
	import { formatDay } from '#lib/datetime.ts';
	import Crumbs from '../components/help/Crumbs.svelte';
	import HelpSide from '../components/help/HelpSide.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { HelpArticleData } from '#lib/theme.ts';

	/** habbo-origins' help article: the article on paper, the section's other articles and related ones at the side. */
	let { data }: { data: HelpArticleData } = $props();
	const t = useTranslator();
</script>

<svelte:head><title>{data.article.title} - {data.site.hotelName}</title></svelte:head>

<div class="ho-community ho-split" id="article-top">
	<div class="ho-split-main">
		<Crumbs crumbs={[{ label: data.section.name, href: `/help-center/sections/${data.section.slug}` }]} />
		<article class="ho-panel">
			<h1 class="ho-panel-title">{data.article.title}</h1>
			{#if data.article.updatedAt}<p class="ho-panel-sub">{t()('Updated')}: {formatDay(new Date(data.article.updatedAt), data.locale)}</p>{/if}
			<!-- Cleaned on the server. -->
			<div class="ho-panel-body ho-help-body">{@html data.article.body}</div>
			<footer class="ho-help-article-foot">
				<span>{t()('Have more questions?')} <a href="/help-center/tickets/create">{t()('Submit a request')} »</a></span>
				<a href="#article-top">{t()('Return to top')} ⌃</a>
			</footer>
		</article>
	</div>
	<HelpSide loggedIn={!!data.user}>
		<section class="ho-panel">
			<h2 class="ho-panel-title">{t()('Articles in this section')}</h2>
			<div class="ho-panel-body">
				<ul class="ho-help-list">
					{#each data.siblings as item (item.id)}
						<li><a href={`/help-center/articles/${item.slug}`} aria-current={item.id === data.article.id ? 'page' : undefined}>{item.title}</a></li>
					{/each}
				</ul>
			</div>
		</section>
		{#if data.related.length}
			<section class="ho-panel">
				<h2 class="ho-panel-title">{t()('Related articles')}</h2>
				<div class="ho-panel-body">
					<ul class="ho-help-list">
						{#each data.related.slice(0, 5) as item (item.id)}<li><a href={`/help-center/articles/${item.slug}`}>{item.title}</a></li>{/each}
					</ul>
				</div>
			</section>
		{/if}
	</HelpSide>
</div>
