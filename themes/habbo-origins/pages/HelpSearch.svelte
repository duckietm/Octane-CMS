<script lang="ts">
	import SubNav from '../components/help/SubNav.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { HelpSearchData } from '#lib/theme.ts';

	let { data }: { data: HelpSearchData } = $props();
	const t = useTranslator();
</script>

<svelte:head><title>{t()('Search results')} – {data.site.hotelName}</title></svelte:head>

<div class="zd-container">
	<SubNav crumbs={[{ label: t()('Search results') }]} query={data.query} />
	<header class="zd-page-header">
		<h1>{data.query ? t()(':count results for ":query"', { count: data.results.length, query: data.query }) : t()('Search results')}</h1>
	</header>
	{#if data.query && data.results.length === 0}
		<p class="zd-empty">{t()('No results for ":query". Try other words, or submit a request.', { query: data.query })} <a href="/help-center/tickets/create">{t()('Submit a request')}</a></p>
	{/if}
	<ul class="zd-search-results-list">
		{#each data.results as result (result.id)}
			<li class="zd-search-result">
				<a href={`/help-center/articles/${result.slug}`} class="zd-search-result-title">{result.title}</a>
				<p class="zd-search-result-meta"><a href="/help-center">{t()('Help center')}</a> › <a href={`/help-center/sections/${result.section.slug}`}>{result.section.name}</a></p>
				<p class="zd-search-result-description">{result.snippet}</p>
			</li>
		{/each}
	</ul>
</div>
