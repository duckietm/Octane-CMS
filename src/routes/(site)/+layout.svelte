<script lang="ts">
	import AdSpot from '#lib/components/AdSpot.svelte';
	import Layout from '#theme/Layout.svelte';
	import type { Snippet } from 'svelte';
	import type { LayoutData } from './$types';

	let { data, children }: { data: LayoutData; children: Snippet } = $props();
</script>

<Layout {data}><AdSpot {data} place="top" />{@render children()}<AdSpot {data} place="bottom" /></Layout>
