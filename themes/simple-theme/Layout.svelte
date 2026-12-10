<script lang="ts">
	import { page } from '$app/state';
	import type { LayoutData } from '#lib/theme.ts';
	import type { Snippet } from 'svelte';
	import Classic from './components/classic/Classic.svelte';

	/**
	 * simple-theme's frame: a guest on the front page, register, social sign-up, two-factor code, forgot or reset password sees the Octane client's
	 * login screen alone (full window, no site menu); every other page sits in the frame of a 2010 hotel website
	 * (components/classic). The news pages are written for that frame; the shared pages get its twelve-column grid.
	 */
	let { data, children }: { data: LayoutData; children: Snippet } = $props();

	// This theme has no dark look: drop the dark class a dark housekeeping leaves on <html> (housekeeping puts it back).
	$effect(() => {
		document.documentElement.classList.remove('dark');
	});

	const reception = $derived(!data.user && /^\/(register(\/[^/]*)?|forgot-password|reset-password\/[^/]+|auth\/complete\/?|two-factor-challenge\/?)?$/.test(page.url.pathname));
	const news = $derived(!page.error && /^\/community\/(articles|article\/[^/]+)\/?$/.test(page.url.pathname));
</script>

{#if reception}
	{@render children()}
{:else}
	<Classic {data} grid={!news}>{@render children()}</Classic>
{/if}
