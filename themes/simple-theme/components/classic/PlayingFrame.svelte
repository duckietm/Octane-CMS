<script lang="ts">
	import type { Snippet } from 'svelte';
	import { page as current } from '$app/state';
	import InlineText from '#lib/components/InlineText.svelte';
	import Blocks from './Blocks.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { HELPLINES, HELPLINES_INTRO, PLAYING_BOXES, type PlayingPage } from '#lib/playing.ts';

	/**
	 * A page of the Playing or Collectibles section in the 2010 frame: the section's tabs, the text in a box with the
	 * pictures beside it, and the side boxes (with an extra box first when the page brings one).
	 */
	let { page, tabs, hotel, label, side }: { page: PlayingPage; tabs: { href: string; label: string }[]; hotel: string; label: string; side?: Snippet } = $props();
	const t = useTranslator();
	const tr = (text: string) => t()(text, { hotel });
</script>

<svelte:head><title>{tr(page.title)} - {hotel}</title></svelte:head>

<div class="classic-page">
	<nav class="classic-pills" aria-label={label}>
		{#each tabs as tab (tab.href)}
			<a href={tab.href} aria-current={current.url.pathname === tab.href ? 'page' : undefined}>{tr(tab.label)}</a>
		{/each}
	</nav>
	<div class="classic-columns">
		<article class="classic-box classic-column-main">
			<h1 class="classic-box-title">{tr(page.title)}</h1>
			<div class="classic-box-body classic-text"><Blocks blocks={page.blocks} {hotel} /></div>
		</article>
		<aside class="classic-column-side">
			{@render side?.()}
			{#each page.boxes as box (box)}
				<section class="classic-box">
					{#if box === 'helplines'}
						<h2 class="classic-box-title">{t()('Teen helplines')}</h2>
						<div class="classic-box-body classic-text">
							{#each HELPLINES_INTRO as line (line)}<p><InlineText text={tr(line)} /></p>{/each}
							{#each HELPLINES as line (line.country)}
								<h3>{line.country}</h3>
								<p><strong>{line.name}</strong><br />{line.phone} · <a href={line.site} target="_blank" rel="noopener noreferrer">{line.site.replace(/^https:\/\/(www\.)?/, '')}</a></p>
							{/each}
						</div>
					{:else}
						<h2 class="classic-box-title">{tr(PLAYING_BOXES[box].title)}</h2>
						<p class="classic-box-body"><InlineText text={tr(PLAYING_BOXES[box].text)} /></p>
					{/if}
				</section>
			{/each}
		</aside>
	</div>
</div>
