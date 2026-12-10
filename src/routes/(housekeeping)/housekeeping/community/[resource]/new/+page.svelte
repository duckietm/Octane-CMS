<script lang="ts">
	import CategoryPreview from '#lib/housekeeping/CategoryPreview.svelte';
	import EventPreview from '#lib/housekeeping/EventPreview.svelte';
	import HelpBoxPreview from '#lib/housekeeping/HelpBoxPreview.svelte';
	import ResourceForm from '#lib/housekeeping/ResourceForm.svelte';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
</script>

{#snippet helpBox(values: Record<string, string>)}<HelpBoxPreview {values} />{/snippet}
{#snippet event(values: Record<string, string>)}<EventPreview {values} />{/snippet}
{#snippet category(values: Record<string, string>)}<CategoryPreview {values} />{/snippet}

<ResourceForm {data} {form} preview={data.resource.key === 'help-categories' ? helpBox : data.resource.key === 'events' ? event : data.resource.key === 'article-categories' ? category : undefined} />
