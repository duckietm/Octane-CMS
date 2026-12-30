<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * A picture of the shop that is never an empty hole: when it is not found, the icon of what is inside takes its place,
	 * and without one (or when that is gone too) whatever the theme puts between the tags. `data-shape` tells a wide
	 * banner from a small picture, which a theme shows whole instead of cut off.
	 */
	let { src, icon = null, alt = '', class: classes = '', children }: { src: string | null; icon?: string | null; alt?: string; class?: string; children?: Snippet } = $props();
	const sources = $derived([...new Set([src, icon])].filter((each): each is string => !!each));
	/** The addresses that turned out not to be there. */
	let gone = $state<string[]>([]);
	const shown = $derived(sources.find((each) => !gone.includes(each)) ?? null);
	/** The address that turned out to be a small picture; a banner until then, but for the icon. */
	let small = $state<string | null>(null);

	const settle = (image: HTMLImageElement) => {
		const address = image.getAttribute('src');
		if (!address) return;
		if (!image.naturalWidth) {
			if (!gone.includes(address)) gone = [...gone, address];
		} else if (image.naturalWidth <= image.naturalHeight * 1.8) small = address;
	};
	/** A picture that came (or failed) before this script did tells nobody any more: looked at once. */
	const early = (image: HTMLImageElement) => {
		if (image.complete) settle(image);
	};
</script>

{#if shown}
	{#key shown}
		<img src={shown} {alt} class={classes} data-shape={shown === small || shown === icon ? 'small' : 'banner'} onload={(event) => settle(event.currentTarget as HTMLImageElement)} onerror={(event) => settle(event.currentTarget as HTMLImageElement)} {@attach early} />
	{/key}
{:else}{@render children?.()}{/if}
