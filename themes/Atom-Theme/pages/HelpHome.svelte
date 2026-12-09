<script lang="ts">
	import ContentCard from '#theme/components/ContentCard.svelte';
	import HelpSearch from '#theme/components/help/HelpSearch.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { HelpHomeData } from '#lib/theme.ts';

	/** The help articles' front page: search, then every section with its first articles. */
	let { data }: { data: HelpHomeData } = $props();
	const t = useTranslator();
</script>

<svelte:head><title>{t()('Help center')} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12 space-y-4">
	<ContentCard icon="chat-icon" title={t()('How can we help?')} subtitle={t()('Search the help articles, or send the staff a request.')}>
		<HelpSearch />
		<div class="flex flex-wrap gap-3 text-sm font-semibold">
			<a href="/help-center/tickets/create" class="hover:underline dark:text-gray-200">{t()('Submit a request')} &raquo;</a>
			{#if data.user}<a href="/help-center/requests" class="hover:underline dark:text-gray-200">{t()('My requests')} &raquo;</a>{/if}
			<a href="/help-center/rules" class="hover:underline dark:text-gray-200">{t()('Rules')} &raquo;</a>
		</div>
	</ContentCard>

	<div class="grid gap-4 md:grid-cols-2">
		{#each data.sections as section (section.id)}
			<section class="rounded-lg bg-white p-4 shadow-sm dark:bg-gray-800 dark:text-gray-200">
				<h2 class="mb-2 text-lg font-semibold"><a href={`/help-center/sections/${section.slug}`} class="hover:underline">{section.name}</a></h2>
				<ul class="space-y-1 text-sm">
					{#each section.articles as article (article.id)}<li><a href={`/help-center/articles/${article.slug}`} class="hover:underline">{article.title}</a></li>{/each}
				</ul>
				{#if section.count > section.articles.length}
					<a href={`/help-center/sections/${section.slug}`} class="mt-2 inline-block text-sm font-semibold hover:underline">{t()('See all :count articles', { count: section.count })}</a>
				{/if}
			</section>
		{:else}
			<p class="text-gray-500">{t()('There is currently nothing to show here')}</p>
		{/each}
	</div>
</div>
