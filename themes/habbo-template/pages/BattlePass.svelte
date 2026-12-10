<script lang="ts">
	import AtomBattlePass from '../../Atom-Theme/pages/BattlePass.svelte';
	import type { BattlePassData } from '#lib/theme.ts';

	/**
	 * The battle pass in Habbo Template's look (navy boxes, condensed capitals, flat buttons): the shared page (all its logic: tiers, missions, the Gold pass,
	 * claiming), wrapped so the theme's CSS (.hb-bp) can repaint it. The wrapper also carries the look in the game
	 * window, which has no site layout around it.
	 */
	let { data, embedded = false }: { data: BattlePassData; embedded?: boolean } = $props();
</script>

<div class={['hb-bp', embedded && 'hb-bp-embedded']}>
	<AtomBattlePass {data} {embedded} />
</div>
