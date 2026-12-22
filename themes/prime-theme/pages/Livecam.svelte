<script lang="ts">
	import AtomLivecam from '../../Atom-Theme/pages/Livecam.svelte';
	import type { LivecamData } from '#lib/theme.ts';

	/** The livecam in the Prime frame: the shared page, below the floating navigation and as wide as the other pages. */
	let { data }: { data: LivecamData } = $props();
</script>

<div class="hp-livecam">
	<AtomLivecam {data} />
</div>

<style>
	.hp-livecam {
		width: min(1220px, calc(100% - 32px));
		margin: 0 auto;
		padding: 130px 0 48px;
	}
	/* Full screen over the page (an iPhone): the page then lies above the floating navigation too. */
	:global(.hp-page:has(.lc-screen.is-full)) {
		position: relative;
		z-index: 100000;
	}
	@media (max-width: 760px) {
		.hp-livecam {
			width: calc(100% - 20px);
			padding-top: 112px;
		}
	}
</style>
