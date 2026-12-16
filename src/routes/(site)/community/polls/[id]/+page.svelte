<script lang="ts">
	import Page from '#theme/pages/Poll.svelte';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
</script>

<Page {data} {form} />
