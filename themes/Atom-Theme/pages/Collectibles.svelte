<script lang="ts">
	import InlineText from '#lib/components/InlineText.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { COLLECTIBLES_PAGES, COLLECTIBLES_TABS } from '#lib/collectibles.ts';
	import type { Block } from '#lib/playing.ts';
	import type { CollectiblesData } from '#lib/theme.ts';

	/** A page of the Collectibles section, plain (habbo-template has the styled version). */
	let { data }: { data: CollectiblesData } = $props();
	const t = useTranslator();
	const hotel = $derived(data.site.hotelName);
	const page = $derived(COLLECTIBLES_PAGES[data.slug]);
	const tr = (text: string) => t()(text, { hotel });
</script>

<svelte:head><title>{tr(page.title)} - {hotel}</title></svelte:head>

{#snippet blocks(list: readonly Block[])}
	{#each list as block, index (index)}
		{#if 'h' in block}
			<p class={block.h <= 2 ? 'mt-4 text-lg font-semibold' : 'mt-3 font-semibold'}><InlineText text={tr(block.text)} /></p>
		{:else if 'p' in block}
			<p><InlineText text={tr(block.p)} /></p>
		{:else if 'img' in block}
			<img src={block.img} alt="" loading="lazy" class={['my-2 max-w-full', block.side === 'full' ? 'mx-auto block clear-both' : 'float-right ml-4 max-w-[45%]']} />
		{:else if 'hr' in block}
			<hr class="my-3" />
		{:else if 'ul' in block}
			<ul class="list-disc pl-6">{#each block.ul as line (line)}<li><InlineText text={tr(line)} /></li>{/each}</ul>
		{:else if 'ol' in block}
			<ol class="list-decimal pl-6">{#each block.ol as line (line)}<li><InlineText text={tr(line)} /></li>{/each}</ol>
		{:else if 'quote' in block}
			<div class="my-3 border-l-4 border-[var(--atom-accent,#eeb425)] pl-3">{@render blocks(block.quote)}</div>
		{/if}
	{/each}
{/snippet}

<div class="col-span-12 flex flex-wrap gap-2">
	{#each COLLECTIBLES_TABS as tab (tab.href)}<a href={tab.href} class="rounded bg-white px-3 py-1 text-sm font-semibold shadow-sm dark:bg-gray-900 dark:text-gray-200">{tr(tab.label)}</a>{/each}
</div>
<article class="col-span-12 flow-root space-y-2 rounded-lg bg-white p-6 shadow-sm dark:bg-gray-900 dark:text-gray-200 [&_a]:underline">
	<h1 class="text-2xl font-semibold">{tr(page.title)}</h1>
	{@render blocks(page.blocks)}
</article>
