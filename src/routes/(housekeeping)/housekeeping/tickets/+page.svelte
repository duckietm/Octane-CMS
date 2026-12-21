<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import Empty from '#lib/housekeeping/Empty.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Pager from '#lib/housekeeping/Pager.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	const t = useTranslator();
</script>

<PageHead title={t()('Help tickets')} subtitle={t()('Questions players sent through the help center.')}>
	{#snippet actions()}
		<a href="/housekeeping/tickets/replies" class="hk-btn">{t()('Canned replies')}</a>
		<nav class="hk-tabs" aria-label={t()('Status')}>
			{#each ['open', 'closed', 'all'] as status (status)}
				<a href={`?status=${status}&q=${encodeURIComponent(data.search)}`} class="hk-tab" aria-current={data.status === status ? 'page' : undefined}>{t()(status)}</a>
			{/each}
		</nav>
	{/snippet}
</PageHead>

<Panel title={t()('Tickets')} flush>
	{#snippet actions()}
		<form method="GET" class="hk-toolbar" role="search">
			<input type="hidden" name="status" value={data.status} />
			<label class="hk-search"><Icon name="search" /><input name="q" value={data.search} placeholder={t()('Title or player')} aria-label={t()('Search')} class="hk-input" /></label>
			<button class="hk-btn hk-btn-primary">{t()('Search')}</button>
		</form>
	{/snippet}
	{#if data.rows.length === 0}
		<Empty text={t()('No tickets here.')} />
	{:else}
		<div class="hk-table-wrap">
			<table class="hk-table">
				<thead><tr><th>{t()('Ticket')}</th><th>{t()('Player')}</th><th>{t()('Category')}</th><th class="hk-num">{t()('Replies')}</th><th>{t()('Status')}</th><th>{t()('Created')}</th></tr></thead>
				<tbody>
					{#each data.rows as ticket (ticket.id)}
						<tr>
							<td><a href={`/housekeeping/tickets/${ticket.id}`} class="hk-row-link">{ticket.title}</a> <span class="hk-muted text-xs">#{ticket.id}</span></td>
							<td>{ticket.username ?? '?'}</td>
							<td class="hk-muted">{ticket.category ?? '–'}</td>
							<td class="hk-num">{ticket.replies}</td>
							<td>
								{#if !ticket.open}<span class="hk-badge hk-ticket-closed">{t()('Closed')}</span>
								{:else if ticket.waiting}<span class="hk-badge hk-badge-amber hk-ticket-waiting">{t()('Waiting for staff')}</span>
								{:else}<span class="hk-badge hk-badge-blue hk-ticket-answered">{t()('Answered')}</span>{/if}
							</td>
							<td class="text-xs whitespace-nowrap">{ticket.createdAt ? formatDateTime(new Date(ticket.createdAt), data.locale) : ''}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
	<Pager page={data.page} more={data.more} />
</Panel>
