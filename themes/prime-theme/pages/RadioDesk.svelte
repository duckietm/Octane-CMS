<script lang="ts">
	import AtomRadioDesk from '../../Atom-Theme/pages/RadioDesk.svelte';
	import type { RadioDeskData } from '#lib/theme.ts';

	/** The DJ desk in the Prime frame: the shared page, below the floating navigation and as wide as the other pages. */
	let { data, form }: { data: RadioDeskData; form: { error?: string; success?: string } | null } = $props();
</script>

<div class="hp-radio">
	<AtomRadioDesk {data} {form} />
</div>

<style>
	.hp-radio {
		width: min(1220px, calc(100% - 32px));
		margin: 0 auto;
		padding: 130px 0 48px;
	}
</style>
