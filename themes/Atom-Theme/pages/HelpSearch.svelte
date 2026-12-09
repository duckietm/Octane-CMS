<script lang="ts">
	import HelpSearch from '#theme/components/help/HelpSearch.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { HelpSearchData } from '#lib/theme.ts';

	let { data }: { data: HelpSearchData } = $props();
	const t = useTranslator();
</script>

<svelte:head><title>{t()('Search results')} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12 space-y-4 rounded-lg bg-white p-5 shadow-sm dark:bg-gray-800 dark:text-gray-200">
	<nav class="text-sm text-gray-500" aria-label={t()('Breadcrumbs')}><a href="/help-center" class="hover:underline">{t()('Help center')}</a> › {t()('Search results')}</nav>
	<HelpSearch query={data.query} />
	{#if data.query}
		<h1 class="text-xl font-semibold">{t()(':count results for ":query"', { count: data.results.length, query: data.query })}</h1>
		<ul class="space-y-3">
			{#each data.results as result (result.id)}
				<li>
					<a href={`/help-center/articles/${result.slug}`} class="font-semibold hover:underline">{result.title}</a>
					<p class="text-xs text-gray-500">{result.section.name}</p>
					<p class="text-sm">{result.snippet}</p>
				</li>
			{/each}
		</ul>
	{/if}
</div>
