<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * habbo-origins' content box: the yellow title bar of the tabs over a paper body with the dark rim, as the boxes
	 * of the Origins pages. `tone="steel"` gives the steel-blue box of the login and menus instead.
	 */
	let {
		title,
		subtitle = null,
		id = undefined,
		tone = 'paper',
		heading = 'h2',
		children
	}: { title: string; subtitle?: string | null; id?: string; tone?: 'paper' | 'steel'; heading?: 'h1' | 'h2'; children: Snippet } = $props();
</script>

<section class={['ho-panel', tone === 'steel' && 'ho-panel-steel']} {id}>
	<svelte:element this={heading} class="ho-panel-title">{title}</svelte:element>
	{#if subtitle}<p class="ho-panel-sub">{subtitle}</p>{/if}
	<div class="ho-panel-body">{@render children()}</div>
</section>
