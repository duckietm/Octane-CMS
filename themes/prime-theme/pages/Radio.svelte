<script lang="ts">
	import AtomRadio from '../../Atom-Theme/pages/Radio.svelte';
	import type { RadioData } from '#lib/theme.ts';

	/** The radio page in the Prime frame: the shared page, below the floating navigation and as wide as the other pages. */
	let { data }: { data: RadioData } = $props();
</script>

<div class="hp-radio">
	<AtomRadio {data} />
</div>

<style>
	.hp-radio {
		width: min(1220px, calc(100% - 32px));
		margin: 0 auto;
		padding: 130px 0 48px;
	}
</style>
