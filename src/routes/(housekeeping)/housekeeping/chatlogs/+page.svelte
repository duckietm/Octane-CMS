<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import { enhance } from '$app/forms';
	import DateTime24 from '#lib/housekeeping/DateTime24.svelte';
	import Empty from '#lib/housekeeping/Empty.svelte';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Pager from '#lib/housekeeping/Pager.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
	let tab = $state<'room' | 'private'>('room');
	const when = (seconds: number) => formatDateTime(new Date(seconds * 1000), data.locale);
	const privateResult = $derived(form && 'private' in form ? form.private : null);
	$effect(() => {
		if (form && ('private' in form || 'error' in form)) tab = 'private';
	});
	const keep = () => async ({ update }: { update: (options?: { reset?: boolean }) => Promise<void> }) => update({ reset: false });
</script>

<PageHead title={t()('Chat logs')} subtitle={t()('What players said in rooms, newest first.')}>
	{#snippet actions()}
		{#if data.mayReadPrivate}
			<nav class="hk-tabs" aria-label={t()('Chat logs')}>
				<button type="button" class="hk-tab" aria-current={tab === 'room' ? 'page' : undefined} onclick={() => (tab = 'room')}>{t()('Rooms')}</button>
				<button type="button" class="hk-tab" aria-current={tab === 'private' ? 'page' : undefined} onclick={() => (tab = 'private')}>{t()('Private messages')}</button>
			</nav>
		{/if}
	{/snippet}
</PageHead>

{#if tab === 'room'}
	<Panel title={t()('Room chat')} flush>
		{#snippet actions()}
			<form method="GET" class="hk-toolbar max-w-full" role="search">
				<label class="hk-search"><Icon name="search" /><input name="player" value={data.filter.player} placeholder={t()('Player name')} aria-label={t()('Player name')} class="hk-input" /></label>
				<input name="room" value={data.filter.room ?? ''} inputmode="numeric" placeholder={t()('Room id')} aria-label={t()('Room id')} class="hk-input max-w-28" />
				<input name="text" value={data.filter.text} placeholder={t()('Text')} aria-label={t()('Text')} class="hk-input max-w-40" />
				<span class="w-full max-w-80"><DateTime24 name="from" value={data.filter.from} /></span>
				<span class="w-full max-w-80"><DateTime24 name="to" value={data.filter.to} /></span>
				<button class="hk-btn hk-btn-primary">{t()('Filter')}</button>
			</form>
		{/snippet}
		{#if data.rows.length === 0}
			<Empty text={t()('No messages found.')} />
		{:else}
			<div class="hk-table-wrap">
				<table class="hk-table">
					<thead><tr><th>{t()('When')}</th><th>{t()('Room')}</th><th>{t()('Player')}</th><th>{t()('Message')}</th></tr></thead>
					<tbody>
						{#each data.rows as row (row.id)}
							<tr>
								<td class="hk-top text-xs whitespace-nowrap">{when(row.timestamp)}</td>
								<td class="hk-top"><a href={`?room=${row.room_id}`} class="hk-link">{row.room_name ?? `#${row.room_id}`}</a></td>
								<td class="hk-top whitespace-nowrap"><a href={`?player=${encodeURIComponent(row.from_name ?? '')}`} class="font-semibold">{row.from_name ?? '?'}</a>{#if row.to_name}<span class="hk-muted"> → {row.to_name}</span>{/if}</td>
								<td class="hk-top break-words">{row.message}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
		<Pager page={data.page} more={data.more} />
	</Panel>
{:else}
	<div class="hk-alert hk-alert-info"><Icon name="info" /><span>{t()('Private messages are read per player, and every search is written to the housekeeping log.')}</span></div>
	<Flash error={form && 'error' in form ? form.error : null} />
	<Panel title={t()('Private messages')} flush>
		{#snippet actions()}
			<form method="POST" action="?/private" {@attach enhance(keep)} class="hk-toolbar">
				<label class="hk-search"><Icon name="search" /><input name="player" required value={privateResult?.player ?? ''} placeholder={t()('Player name')} aria-label={t()('Player name')} class="hk-input" /></label>
				<input name="text" value={privateResult?.text ?? ''} placeholder={t()('Text')} aria-label={t()('Text')} class="hk-input max-w-40" />
				<button class="hk-btn hk-btn-primary">{t()('Show')}</button>
			</form>
		{/snippet}
		{#if !privateResult}
			<Empty text={t()('Enter a player name to read their private messages.')} />
		{:else if privateResult.rows.length === 0}
			<Empty text={t()('No messages found.')} />
		{:else}
			<div class="hk-table-wrap">
				<table class="hk-table">
					<thead><tr><th>{t()('When')}</th><th>{t()('From')}</th><th>{t()('To')}</th><th>{t()('Message')}</th></tr></thead>
					<tbody>
						{#each privateResult.rows as row (row.id)}
							<tr>
								<td class="hk-top text-xs whitespace-nowrap">{when(row.timestamp)}</td>
								<td class="hk-top font-semibold">{row.from_name ?? '?'}</td>
								<td class="hk-top font-semibold">{row.to_name ?? '?'}</td>
								<td class="hk-top break-words">{row.message}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
			{#if privateResult.page > 1 || privateResult.more}
				<div class="hk-pager">
					{#each [[privateResult.page - 1, '← ' + t()('Newer'), privateResult.page > 1], [privateResult.page + 1, t()('Older') + ' →', privateResult.more]] as const as [target, label, show] (label)}
						{#if show}
							<form method="POST" action="?/private" {@attach enhance(keep)}>
								<input type="hidden" name="player" value={privateResult.player} /><input type="hidden" name="text" value={privateResult.text} /><input type="hidden" name="page" value={target} />
								<button class="hk-btn hk-btn-sm">{label}</button>
							</form>
						{:else}<span></span>{/if}
					{/each}
				</div>
			{/if}
		{/if}
	</Panel>
{/if}
