<script lang="ts">
	import type { Snippet } from 'svelte';
	import { page as current } from '$app/state';
	import InlineText from '#lib/components/InlineText.svelte';
	import Blocks from './Blocks.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { HELPLINES, HELPLINES_INTRO, PLAYING_BOXES, type PlayingPage } from '#lib/playing.ts';

	/**
	 * habbo-origins' page of the Playing or Collectibles section: the section's pages as a row of links, the text on
	 * paper with the pictures beside it, and the side boxes (with an extra box first when the page brings one).
	 */
	let { page, tabs, hotel, label, side }: { page: PlayingPage; tabs: { href: string; label: string }[]; hotel: string; label: string; side?: Snippet } = $props();
	const t = useTranslator();
	const tr = (text: string) => t()(text, { hotel });
</script>

<svelte:head><title>{tr(page.title)} - {hotel}</title></svelte:head>

<div class="ho-community ho-split">
	<div class="ho-split-main">
		<nav class="ho-playing-tabs" aria-label={label}>
			{#each tabs as tab (tab.href)}
				<a href={tab.href} aria-current={current.url.pathname === tab.href ? 'page' : undefined}>{tr(tab.label)}</a>
			{/each}
		</nav>
		<article class="ho-panel">
			<h1 class="ho-panel-title">{tr(page.title)}</h1>
			<div class="ho-panel-body ho-help-body ho-playing"><Blocks blocks={page.blocks} {hotel} /></div>
		</article>
	</div>
	<aside class="ho-split-side">
		{@render side?.()}
		{#each page.boxes as box (box)}
			<section class="ho-panel">
				{#if box === 'helplines'}
					<h2 class="ho-panel-title">{t()('Teen helplines')}</h2>
					<div class="ho-panel-body ho-help-body ho-playing">
						{#each HELPLINES_INTRO as line (line)}<p><InlineText text={tr(line)} /></p>{/each}
						{#each HELPLINES as line (line.country)}
							<h3>{line.country}</h3>
							<p><strong>{line.name}</strong><br />{line.phone} · <a href={line.site} target="_blank" rel="noopener noreferrer">{line.site.replace(/^https:\/\/(www\.)?/, '')}</a></p>
						{/each}
					</div>
				{:else}
					<h2 class="ho-panel-title">{tr(PLAYING_BOXES[box].title)}</h2>
					<p class="ho-panel-body ho-help-body ho-playing"><InlineText text={tr(PLAYING_BOXES[box].text)} /></p>
				{/if}
			</section>
		{/each}
	</aside>
</div>
