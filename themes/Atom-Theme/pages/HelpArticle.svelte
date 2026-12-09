<script lang="ts">
	import { formatDay } from '#lib/datetime.ts';
	import HelpSearch from '#theme/components/help/HelpSearch.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { HelpArticleData } from '#lib/theme.ts';

	let { data }: { data: HelpArticleData } = $props();
	const t = useTranslator();
</script>

<svelte:head><title>{data.article.title} - {data.site.hotelName}</title></svelte:head>

<article class="col-span-12 space-y-4 rounded-lg bg-white p-5 shadow-sm md:col-span-8 dark:bg-gray-800 dark:text-gray-200">
	<nav class="text-sm text-gray-500" aria-label={t()('Breadcrumbs')}>
		<a href="/help-center" class="hover:underline">{t()('Help center')}</a> › <a href={`/help-center/sections/${data.section.slug}`} class="hover:underline">{data.section.name}</a>
	</nav>
	<h1 class="text-xl font-semibold">{data.article.title}</h1>
	{#if data.article.updatedAt}<p class="text-sm text-gray-500">{t()('Updated')}: {formatDay(new Date(data.article.updatedAt), data.locale)}</p>{/if}
	<!-- Cleaned on the server. -->
	<div class="prose max-w-none dark:prose-invert">{@html data.article.body}</div>
</article>

<aside class="col-span-12 space-y-4 rounded-lg bg-white p-5 shadow-sm md:col-span-4 dark:bg-gray-800 dark:text-gray-200">
	<HelpSearch />
	{#if data.related.length}
		<h2 class="font-semibold">{t()('Articles in this section')}</h2>
		<ul class="space-y-1 text-sm">
			{#each data.related as article (article.id)}<li><a href={`/help-center/articles/${article.slug}`} class="hover:underline">{article.title}</a></li>{/each}
		</ul>
	{/if}
	<p class="text-sm">{t()('Still need help?')} <a href="/help-center/tickets/create" class="font-semibold hover:underline">{t()('Submit a request')}</a></p>
</aside>
