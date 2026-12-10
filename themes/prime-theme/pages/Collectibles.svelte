<script lang="ts">
	import '../components/help-prime.css';
	import InlineText from '#lib/components/InlineText.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { COLLECTIBLES_PAGES, COLLECTIBLES_TABS } from '#lib/collectibles.ts';
	import { PLAYING_BOXES, type Block } from '#lib/playing.ts';
	import type { CollectiblesData } from '#lib/theme.ts';

	/**
	 * A page of the Collectibles section (the Collectors Guild and the collectible items). Prime had no such page: it
	 * takes the Prime text-page look of the Playing pages (the hero with the tabs, the contents on the side, a card
	 * per chapter), with the page's side boxes as tip cards at the end.
	 */
	let { data }: { data: CollectiblesData } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	const current = $derived(COLLECTIBLES_PAGES[data.slug]);
	const tr = (text: string) => t(text, { hotel });

	const chapters = $derived.by(() => {
		const list: { heading: string | null; blocks: Block[] }[] = [];
		for (const block of current.blocks) {
			if ('h' in block && block.h <= 2) list.push({ heading: block.text, blocks: [] });
			else {
				if (list.length === 0) list.push({ heading: null, blocks: [] });
				list[list.length - 1].blocks.push(block);
			}
		}
		return list;
	});
	const boxes = $derived(current.boxes.flatMap((key) => (key === 'helplines' ? [] : [PLAYING_BOXES[key]])));
	const tabHref = $derived(data.slug === 'guild' ? '/collectibles' : `/collectibles/${data.slug}`);
</script>

<svelte:head><title>{tr(current.title)} - {hotel}</title></svelte:head>

{#snippet blocks(list: readonly Block[])}
	{#each list as block, index (index)}
		{#if 'h' in block}
			<h3><InlineText text={tr(block.text)} /></h3>
		{:else if 'p' in block}
			<p><InlineText text={tr(block.p)} /></p>
		{:else if 'img' in block}
			<img src={block.img} alt="" loading="lazy" class={[block.side !== 'full' && 'is-right']} />
		{:else if 'hr' in block}
			<hr />
		{:else if 'ul' in block}
			<ul>{#each block.ul as line (line)}<li><InlineText text={tr(line)} /></li>{/each}</ul>
		{:else if 'ol' in block}
			<ol>{#each block.ol as line (line)}<li><InlineText text={tr(line)} /></li>{/each}</ol>
		{:else if 'quote' in block}
			<div class="hubbo-legal-note">{@render blocks(block.quote)}</div>
		{/if}
	{/each}
{/snippet}

<section class="hubbo-legal-page hp-prime-page">
	<div class="hubbo-legal-page__bg" aria-hidden="true"></div>
	<div class="hubbo-legal-shell">
		<header class="hubbo-legal-hero">
			<span class="hubbo-legal-eyebrow"><span></span> {t('Collectibles')}</span>
			<h1>{tr(current.title)}</h1>
			<nav class="hubbo-legal-meta" aria-label={t('Collectibles')}>
				{#each COLLECTIBLES_TABS as tab (tab.href)}
					<a href={tab.href} class={[tab.href === tabHref && 'is-active']} aria-current={tab.href === tabHref ? 'page' : undefined}>{tr(tab.label)}</a>
				{/each}
			</nav>
		</header>

		<div class={[chapters.some((chapter) => chapter.heading) && 'hubbo-legal-layout']}>
			{#if chapters.some((chapter) => chapter.heading)}
				<aside class="hubbo-legal-nav">
					<strong>{t('Contents')}</strong>
					{#each chapters as chapter, index (index)}
						{#if chapter.heading}<a href={`#chapter-${index + 1}`}>{tr(chapter.heading)}</a>{/if}
					{/each}
				</aside>
			{/if}

			<div class="hubbo-legal-stack">
				{#each chapters as chapter, index (index)}
					<article id={`chapter-${index + 1}`} class="hubbo-legal-card">
						{#if chapter.heading}<h2><InlineText text={tr(chapter.heading)} /></h2>{/if}
						{@render blocks(chapter.blocks)}
					</article>
				{/each}

				{#each boxes as box, index (box.title)}
					<article class="hubbo-legal-card">
						<div class="hubbo-legal-tip">
							<span class="hubbo-legal-tip__number">{index + 1}</span>
							<div>
								<h2>{tr(box.title)}</h2>
								<p><InlineText text={tr(box.text)} /></p>
							</div>
						</div>
					</article>
				{/each}
			</div>
		</div>
	</div>
</section>
