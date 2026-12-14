<script lang="ts">
	import CategoryPreview from '#lib/housekeeping/CategoryPreview.svelte';
	import EventPreview from '#lib/housekeeping/EventPreview.svelte';
	import HelpBoxPreview from '#lib/housekeeping/HelpBoxPreview.svelte';
	import ResourceForm from '#lib/housekeeping/ResourceForm.svelte';
	import { page } from '$app/state';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
</script>

{#snippet helpBox(values: Record<string, string>)}<HelpBoxPreview {values} />{/snippet}
{#snippet event(values: Record<string, string>)}<EventPreview {values} />{/snippet}
{#snippet category(values: Record<string, string>)}<CategoryPreview {values} />{/snippet}

{#if data.resource.key === 'events'}
	<div class="mb-4 flex justify-end"><a href={`/housekeeping/prizes/${page.params.id}`} class="hk-btn hk-btn-sm">{t()('Prizes and winners')}</a></div>
{/if}

<ResourceForm {data} {form} preview={data.resource.key === 'help-categories' ? helpBox : data.resource.key === 'events' ? event : data.resource.key === 'article-categories' ? category : undefined} />
