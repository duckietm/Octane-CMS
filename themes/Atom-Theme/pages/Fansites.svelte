<script lang="ts">
	import ContentCard from '#theme/components/ContentCard.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { FansitesData } from '#lib/theme.ts';

	/** The official fansites (website setting "fansites"; habbo-template has its own version). */
	let { data }: { data: FansitesData } = $props();
	const t = useTranslator();
</script>

<svelte:head><title>{t()('Official fansites')} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12">
	<ContentCard icon="article-icon" title={t()('Official fansites')} subtitle={t()('Sites made by players, for players. Find news, guides, events and more about :hotel.', { hotel: data.site.hotelName })}>
		<ul class="flex flex-col gap-3 [overflow-wrap:anywhere] dark:text-gray-300">
			{#each data.fansites as site (site.url)}
				<li><a href={site.url} target="_blank" rel="noopener noreferrer" class="font-semibold hover:underline">{site.name}</a>{#if site.description}<span class="text-gray-600 dark:text-gray-400"> · {site.description}</span>{/if}</li>
			{:else}
				<li class="dark:text-gray-400">{t()('There are no official fansites yet.')}</li>
			{/each}
		</ul>
	</ContentCard>
</div>
