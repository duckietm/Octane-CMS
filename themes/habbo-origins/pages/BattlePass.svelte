<script lang="ts">
	import AtomBattlePass from '../../Atom-Theme/pages/BattlePass.svelte';
	import type { BattlePassData } from '#lib/theme.ts';

	/**
	 * The battle pass in the Origins look: the shared page (all its logic: tiers, missions, the Gold pass, claiming),
	 * wrapped so theme.css (.ho-bp) can repaint it with the Origins colours, title bars and buttons. The wrapper also
	 * carries the look in the game window, which has no site layout around it.
	 */
	let { data, embedded = false }: { data: BattlePassData; embedded?: boolean } = $props();
</script>

<div class={['ho-bp', embedded && 'ho-bp-embedded']}>
	<AtomBattlePass {data} {embedded} />
</div>
