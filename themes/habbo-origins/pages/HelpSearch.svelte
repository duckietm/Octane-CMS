<script lang="ts">
	import Crumbs from '../components/help/Crumbs.svelte';
	import HelpSide from '../components/help/HelpSide.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { HelpSearchData } from '#lib/theme.ts';

	/** habbo-origins' help search: every hit as a paper card with its section and a bit of its text. */
	let { data }: { data: HelpSearchData } = $props();
	const t = useTranslator();
</script>

<svelte:head><title>{t()('Search results')} - {data.site.hotelName}</title></svelte:head>

<div class="ho-community ho-split">
	<div class="ho-split-main">
		<Crumbs crumbs={[{ label: t()('Search results') }]} />
		<h1 class="ho-title ho-title-big">{data.query ? t()(':count results for ":query"', { count: data.results.length, query: data.query }) : t()('Search results')}</h1>
		{#if data.query && data.results.length === 0}
			<p class="ho-shop-empty">{t()('No results for ":query". Try other words, or submit a request.', { query: data.query })} <a href="/help-center/tickets/create">{t()('Submit a request')} »</a></p>
		{/if}
		<ul class="ho-help-results">
			{#each data.results as result (result.id)}
				<li class="ho-help-result">
					<a href={`/help-center/articles/${result.slug}`} class="ho-help-result-title">{result.title}</a>
					<p class="ho-help-result-where"><a href={`/help-center/sections/${result.section.slug}`}>{result.section.name}</a></p>
					<p>{result.snippet}</p>
				</li>
			{/each}
		</ul>
	</div>
	<HelpSide query={data.query} loggedIn={!!data.user} />
</div>
