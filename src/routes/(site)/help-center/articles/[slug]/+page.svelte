<script lang="ts">
	import Page from '#theme/pages/HelpArticle.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

<Page {data} />
