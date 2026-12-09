<script lang="ts">
	import HelpSearch from '#theme/components/help/HelpSearch.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { HelpSectionData } from '#lib/theme.ts';

	let { data }: { data: HelpSectionData } = $props();
	const t = useTranslator();
</script>

<svelte:head><title>{data.section.name} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12 space-y-4 rounded-lg bg-white p-5 shadow-sm dark:bg-gray-800 dark:text-gray-200">
	<nav class="text-sm text-gray-500" aria-label={t()('Breadcrumbs')}><a href="/help-center" class="hover:underline">{t()('Help center')}</a> › {data.section.name}</nav>
	<HelpSearch />
	<h1 class="text-xl font-semibold">{data.section.name}</h1>
	<ul class="divide-y dark:divide-gray-700">
		{#each data.section.articles as article (article.id)}
			<li class="py-2"><a href={`/help-center/articles/${article.slug}`} class="hover:underline">{article.title}</a></li>
		{/each}
	</ul>
</div>
