<script lang="ts">
	import { enhance } from '$app/forms';
	import { formatDateTime } from '#lib/datetime.ts';
	import Empty from '#lib/housekeeping/Empty.svelte';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import SystemTabs from '#lib/housekeeping/SystemTabs.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	/** System → Errors: one entry per kind of error, open ones first; a handled one comes back if it happens again. */
	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
	let showHandled = $state(false);

	const open = $derived(data.groups.filter((group) => !group.handled));
	const handled = $derived(data.groups.filter((group) => group.handled));
	const when = (iso: string) => formatDateTime(new Date(iso), data.locale);
</script>

{#snippet entry(group: (typeof data.groups)[number])}
	<Panel title={group.message || group.event}>
		{#snippet actions()}
			{#if !group.handled}
				<form method="POST" action="?/handled" {@attach enhance()}>
					<input type="hidden" name="fingerprints" value={group.fingerprints.join(',')} />
					<button class="hk-btn hk-btn-sm">{t()('Handled')}</button>
				</form>
			{/if}
		{/snippet}
		<p class="hk-muted flex flex-wrap gap-x-2 text-xs">
			<span class={`hk-badge ${group.source === 'server' ? 'hk-badge-blue' : 'hk-badge-amber'}`}>{group.source === 'server' ? t()('Server') : t()('Browser')}</span>
			<span class="hk-mono">{group.event}</span>
			<span>· {group.count === 1 ? t()('once') : t()(':n times', { n: group.count })}</span>
			<span>· {t()('last :date', { date: when(group.last) })}</span>
			{#if group.count > 1}<span>· {t()('first :date', { date: when(group.first) })}</span>{/if}
		</p>
		{#if group.stack || Object.keys(group.context).length > 0}
			<details class="mt-2 text-xs">
				<summary class="hk-muted cursor-pointer">{t()('Details')}</summary>
				{#if Object.keys(group.context).length > 0}
					<dl class="hk-dl mt-2">
						{#each Object.entries(group.context) as [key, value] (key)}<dt>{key}</dt><dd class="hk-mono">{String(value)}</dd>{/each}
					</dl>
				{/if}
				{#if group.stack}<pre class="hk-mono mt-2 max-h-72 overflow-auto whitespace-pre">{group.stack}</pre>{/if}
			</details>
		{/if}
	</Panel>
{/snippet}

<PageHead title={t()('System')} subtitle={t()('What went wrong in the website over the last seven days, one entry per kind of error. Passwords, tokens and addresses are removed before anything is saved.')}>
	{#snippet actions()}
		{#if open.length > 1}
			<form method="POST" action="?/allHandled" {@attach enhance()}>
				<button class="hk-btn">{t()('Mark all handled (:n)', { n: open.length })}</button>
			</form>
		{/if}
	{/snippet}
</PageHead>

<SystemTabs />

<Flash success={form && 'success' in form ? form.success : null} error={form && 'error' in form ? form.error : null} />
{#if data.truncated}<div class="hk-alert hk-alert-info mb-4"><span>{t()('Only the latest 1,000 errors are shown.')}</span></div>{/if}

<div class="flex flex-col gap-4">
	{#if open.length === 0}
		<Panel title={t()('Errors')}><Empty text={t()('No open errors.')} /></Panel>
	{:else}
		{#each open as group (group.fingerprints[0])}{@render entry(group)}{/each}
	{/if}
	{#if handled.length > 0}
		<button type="button" class="hk-btn hk-btn-ghost self-start" onclick={() => (showHandled = !showHandled)}>
			{showHandled ? t()('Hide the handled ones') : t()('Show :n handled', { n: handled.length })}
		</button>
		{#if showHandled}{#each handled as group (group.fingerprints[0])}{@render entry(group)}{/each}{/if}
	{/if}
</div>
