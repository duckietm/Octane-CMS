<script lang="ts">
	import AtomBattlePass from '../../Atom-Theme/pages/BattlePass.svelte';
	import type { BattlePassData } from '#lib/theme.ts';

	/**
	 * The battle pass in the 2010 frame (white boxes, glossy title bars and buttons): the shared page (all its logic: tiers, missions, the Gold pass,
	 * claiming), wrapped so the theme's CSS (.classic-bp) can repaint it. The wrapper also carries the look in the game
	 * window, which has no site layout around it.
	 */
	let { data, embedded = false }: { data: BattlePassData; embedded?: boolean } = $props();
</script>

<div class={['classic-bp', embedded && 'classic-bp-embedded']}>
	<AtomBattlePass {data} {embedded} />
</div>
