<script lang="ts">
	import InlineText from '#lib/components/InlineText.svelte';
	import Blocks from './Blocks.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { Block } from '#lib/playing.ts';

	/** Blocks of translated text and pictures (the Playing and Collectibles pages); :hotel is the hotel's name. */
	let { blocks, hotel }: { blocks: readonly Block[]; hotel: string } = $props();
	const t = useTranslator();
	const tr = (text: string) => t()(text, { hotel });
</script>

{#each blocks as block, index (index)}
	{#if 'h' in block}
		<svelte:element this={`h${Math.max(block.h, 2)}`}><InlineText text={tr(block.text)} /></svelte:element>
	{:else if 'p' in block}
		<p><InlineText text={tr(block.p)} /></p>
	{:else if 'img' in block}
		<img src={block.img} alt="" loading="lazy" class={block.side === 'full' ? 'is-full' : 'is-right'} />
	{:else if 'hr' in block}
		<hr />
	{:else if 'ul' in block}
		<ul>{#each block.ul as line (line)}<li><InlineText text={tr(line)} /></li>{/each}</ul>
	{:else if 'ol' in block}
		<ol>{#each block.ol as line (line)}<li><InlineText text={tr(line)} /></li>{/each}</ol>
	{:else if 'quote' in block}
		<blockquote><Blocks blocks={block.quote} {hotel} /></blockquote>
	{/if}
{/each}
