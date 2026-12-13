<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import Empty from '#lib/housekeeping/Empty.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { PageData } from './$types';

	/** Reports from the game: open ones oldest first, so the longest waiting is on top. */
	let { data }: { data: PageData } = $props();
	const t = useTranslator();
	const TABS = [
		{ state: 'open', label: 'Open' },
		{ state: 'picked', label: 'Being handled' },
		{ state: 'closed', label: 'Closed' }
	] as const;
	const KIND: Record<string, string> = { chat: 'Chat', im: 'Private message', room: 'Room', panic: 'Panic', forum: 'Group forum', photo: 'Photo', other: 'Other' };
	const when = (iso: string) => formatDateTime(new Date(iso), data.locale);
</script>

<PageHead title={t()('Reports')} subtitle={t()('Calls for help sent from the game. Taking, releasing and closing go through the running emulator.')} />

<nav class="hk-tabs mb-4" aria-label={t()('Reports')}>
	{#each TABS as tab (tab.state)}
		<a href={`?state=${tab.state}`} class="hk-tab" aria-current={data.state === tab.state ? 'page' : undefined}>{t()(tab.label)} ({data.counts[tab.state]})</a>
	{/each}
</nav>

<Panel title={t()(TABS.find((tab) => tab.state === data.state)?.label ?? 'Reports')} flush>
	{#if data.rows.length === 0}
		<Empty text={t()('No reports here.')} />
	{:else}
		<div class="hk-table-wrap">
			<table class="hk-table">
				<thead><tr><th>#</th><th>{t()('When')}</th><th>{t()('Kind')}</th><th>{t()('From')}</th><th>{t()('About')}</th><th>{t()('Topic')}</th><th>{t()('Moderator')}</th></tr></thead>
				<tbody>
					{#each data.rows as report (report.id)}
						<tr>
							<td><a href={`/housekeeping/reports/${report.id}`} class="hk-row-link font-semibold">#{report.id}</a></td>
							<td class="whitespace-nowrap">{when(report.at)}</td>
							<td><span class={report.kind === 'panic' ? 'hk-badge hk-badge-red' : 'hk-badge'}>{t()(KIND[report.kind] ?? report.kind)}</span></td>
							<td>{report.sender.name ?? `#${report.sender.id}`}</td>
							<td>{report.reported ? (report.reported.name ?? `#${report.reported.id}`) : '-'}</td>
							<td class="hk-muted">{report.topic ?? '-'}</td>
							<td>{report.moderator?.name ?? '-'}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
	{#if data.page > 1 || data.more}
		<div class="hk-pager">
			{#if data.page > 1}<a href={`?state=${data.state}&page=${data.page - 1}`} class="hk-btn hk-btn-sm">&larr; {t()('Previous')}</a>{:else}<span></span>{/if}
			<span>{t()('Page :n', { n: data.page })}</span>
			{#if data.more}<a href={`?state=${data.state}&page=${data.page + 1}`} class="hk-btn hk-btn-sm">{t()('Next')} &rarr;</a>{:else}<span></span>{/if}
		</div>
	{/if}
</Panel>
