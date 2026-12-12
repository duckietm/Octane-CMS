<script lang="ts">
	import Page from '#theme/pages/GameLostMonkey.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

<Page {data} embedded />
