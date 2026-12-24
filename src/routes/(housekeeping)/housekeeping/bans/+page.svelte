<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import { enhance } from '$app/forms';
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
	const when = (seconds: number) => formatDateTime(new Date(seconds * 1000), data.locale);
</script>

<PageHead title={t()('Bans')} subtitle={t()('Every ban, newest first. Ban a player from their player page.')}>
	{#snippet actions()}
		<a href="/housekeeping/bans/appeals" class="hk-btn">{t()('Appeals')}{#if data.appeals > 0}<span class="hk-badge hk-badge-amber ml-1">{data.appeals}</span>{/if}</a>
		<nav class="hk-tabs" aria-label={t()('Status')}>
			{#each ['active', 'expired', 'all'] as show (show)}
				<a href={`?show=${show}&q=${encodeURIComponent(data.search)}`} class="hk-tab" aria-current={data.filter === show ? 'page' : undefined}>{t()(show)}</a>
			{/each}
		</nav>
	{/snippet}
</PageHead>
<Flash success={form && 'success' in form ? form.success : null} error={form && 'error' in form ? form.error : null} />

<Panel title={t()('Bans')} flush>
	{#snippet actions()}
		<form method="GET" class="hk-toolbar" role="search">
			<input type="hidden" name="show" value={data.filter} />
			<label class="hk-search"><Icon name="search" /><input name="q" value={data.search} placeholder={t()('Player, IP address or reason')} aria-label={t()('Search')} class="hk-input" /></label>
			<button class="hk-btn hk-btn-primary">{t()('Search')}</button>
		</form>
	{/snippet}
	{#if data.rows.length === 0}
		<Empty text={t()('No bans here.')} />
	{:else}
		<div class="hk-table-wrap">
			<table class="hk-table">
				<thead><tr><th>{t()('Player')}</th><th>{t()('Type')}</th><th>{t()('Reason')}</th><th>{t()('By')}</th><th>{t()('From')}</th><th>{t()('Until')}</th><th class="hk-actions"></th></tr></thead>
				<tbody>
					{#each data.rows as ban (ban.id)}
						<tr>
							<td class="hk-top">{#if ban.username}<a href={`/housekeeping/users/${ban.user_id}`} class="hk-row-link">{ban.username}</a>{:else}#{ban.user_id}{/if}{#if ban.ip}<div class="hk-mono hk-muted">{ban.ip}</div>{/if}</td>
							<td class="hk-top"><span class="hk-badge">{ban.type}</span></td>
							<td class="hk-top max-w-sm">{ban.ban_reason}</td>
							<td class="hk-top hk-muted">{ban.staff ?? '–'}</td>
							<td class="hk-top text-xs whitespace-nowrap">{when(ban.timestamp)}</td>
							<td class="hk-top text-xs whitespace-nowrap"><span class={['hk-badge', ban.active ? 'hk-badge-red' : '']}>{when(ban.ban_expire)}</span></td>
							<td class="hk-top hk-actions">
								{#if ban.active && (ban.rank ?? 0) < (data.user?.rank ?? 0)}
									<form method="POST" action="?/lift" {@attach enhance(({ cancel }) => { if (!confirm(t()('Lift this ban?'))) cancel(); })}>
										<input type="hidden" name="id" value={ban.id} />
										<button class="hk-btn hk-btn-sm">{t()('Lift')}</button>
									</form>
								{/if}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
	<Pager page={data.page} more={data.more} />
</Panel>
