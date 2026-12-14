<script lang="ts">
	import Page from '#theme/pages/HotelGroup.svelte';
	import Page from '#theme/pages/Group.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

<Page {data} />
