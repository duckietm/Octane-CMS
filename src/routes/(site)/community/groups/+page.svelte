<script lang="ts">
	import Page from '#theme/pages/HotelGroups.svelte';
	import Page from '#theme/pages/Groups.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

<Page {data} />
