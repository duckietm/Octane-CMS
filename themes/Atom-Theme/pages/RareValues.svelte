<script lang="ts">
	import ContentCard from '#theme/components/ContentCard.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { RareValuesData } from '#lib/theme.ts';

	let { data }: { data: RareValuesData } = $props();
	const t = useTranslator();
</script>

<svelte:head><title>{t()('Rare values')} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12 space-y-3 md:col-span-4 lg:col-span-3">
	<ContentCard icon="inventory-icon" title={t()('Rare categories')} subtitle={t()('Select a category below')}>
		<nav class="flex flex-col gap-1">
			<a href="/values" class="rounded px-2 py-1 font-semibold hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-700">{t()('All values')}</a>
			{#each data.nav as category (category.id)}
				<a href={`/values/category/${category.id}`} class="rounded px-2 py-1 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-700">{category.name}</a>
			{/each}
		</nav>
	</ContentCard>
</div>

<div class="col-span-12 space-y-4 md:col-span-8 lg:col-span-9">
	<ContentCard icon="inventory-icon" title={data.title ?? t()('Rare values')} subtitle={t()('Get an overview of all of the rares on :hotel', { hotel: data.site.hotelName })}>
		<form method="GET" action="/values" class="flex gap-2">
			<input name="search" value={data.search} placeholder={t()('Search for a rare')} aria-label={t()('Search for rares')} class="w-full rounded border-4 border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200" />
			<button class="rounded bg-[var(--atom-accent,#eeb425)] px-4 font-semibold text-white">{t()('Search')}</button>
		</form>
		{#if data.search && data.categories.length === 0}<p class="text-gray-500">{t()('It seems like there were no rares matching your search input')}</p>{/if}
	</ContentCard>

	{#each data.categories as category (category.id)}
		<section class="rounded-lg bg-white p-3 shadow-sm dark:bg-gray-800 dark:text-gray-200">
			<h2 class="mb-3 font-semibold">{t()('All the :category rares', { category: category.name })}</h2>
			<div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
				{#each category.values as value (value.id)}
					<a href={`/values/${value.id}`} class="flex min-w-0 flex-col items-center gap-1 rounded border bg-gray-50 p-3 text-center transition hover:scale-[102%] dark:border-gray-900 dark:bg-gray-900">
						<img src={value.icon} alt="" class="h-12" style="image-rendering: pixelated" />
						<p class="line-clamp-2 w-full font-semibold [overflow-wrap:anywhere]" title={value.name}>{value.name}</p>
						{#if value.creditValue}<p class="text-sm"><img src="/assets/images/icons/currency/credits.png" alt={t()('Credits')} class="mr-1 inline h-4" />{value.creditValue}</p>{/if}
						{#if value.currencyValue}<p class="text-sm"><img src={`/assets/images/icons/currency/${value.currencyType}.png`} alt={value.currencyType} class="mr-1 inline h-4" />{value.currencyValue}</p>{/if}
					</a>
				{:else}
					<p class="text-gray-500">{t()('We currently have no rares listed here')}</p>
				{/each}
			</div>
		</section>
	{/each}
</div>
