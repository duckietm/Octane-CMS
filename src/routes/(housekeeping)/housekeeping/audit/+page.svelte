<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import Empty from '#lib/housekeeping/Empty.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	const t = useTranslator();
</script>

<PageHead title={t()('Housekeeping log')} subtitle={t()('Every change made in the housekeeping, newest first.')} />

<Panel title={t()('Changes')} flush>
	{#if data.entries.length === 0}
		<Empty text={t()('Nothing changed yet.')} />
	{:else}
		<div class="hk-table-wrap">
			<table class="hk-table">
				<thead><tr><th>{t()('When')}</th><th>{t()('Who')}</th><th>{t()('What')}</th><th>{t()('On')}</th><th>{t()('Details')}</th><th>IP</th></tr></thead>
				<tbody>
					{#each data.entries as entry (entry.id)}
						<tr>
							<td class="hk-top whitespace-nowrap">{formatDateTime(new Date(entry.created_at), data.locale)}</td>
							<td class="hk-top font-semibold">{entry.username}</td>
							<td class="hk-top"><span class="hk-badge hk-badge-blue hk-mono">{entry.action}</span></td>
							<td class="hk-top min-w-40 max-w-56 break-all">{entry.target ?? ''}</td>
							<td class="hk-top hk-mono hk-muted min-w-64 max-w-md text-xs break-all">{entry.details ?? ''}</td>
							<td class="hk-top hk-mono">{entry.ip_address ?? ''}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
	{#if data.page > 1 || data.entries.length === 50}
		<div class="hk-pager">
			{#if data.page > 1}<a href={`?page=${data.page - 1}`} class="hk-btn hk-btn-sm">&larr; {t()('Newer')}</a>{:else}<span></span>{/if}
			<span>{t()('Page :n', { n: data.page })}</span>
			{#if data.entries.length === 50}<a href={`?page=${data.page + 1}`} class="hk-btn hk-btn-sm">{t()('Older')} &rarr;</a>{:else}<span></span>{/if}
		</div>
	{/if}
</Panel>
