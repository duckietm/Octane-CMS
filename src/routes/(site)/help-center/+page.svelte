<script lang="ts">
	import Page from '#theme/pages/HelpCenter.svelte';
	import HelpHome from '#theme/pages/HelpHome.svelte';
	import type { HelpCenterData, HelpHomeData } from '#lib/theme.ts';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

{#if data.knowledgeBase}
	<HelpHome data={data as HelpHomeData} />
{:else}
	<Page data={data as HelpCenterData} />
{/if}
