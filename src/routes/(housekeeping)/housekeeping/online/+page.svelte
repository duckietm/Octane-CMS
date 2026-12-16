<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import Empty from '#lib/housekeeping/Empty.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Pager from '#lib/housekeeping/Pager.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import TrendChart from '#lib/housekeeping/TrendChart.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { PageData } from './$types';

	/** Who is in the hotel right now, staff first, the busiest rooms and the last day's count. */
	let { data }: { data: PageData } = $props();
	const t = useTranslator();
	const count = (n: number) => n.toLocaleString(data.locale);
	const when = (seconds: number | null) => (seconds ? formatDateTime(new Date(seconds * 1000), data.locale) : '–');
	const hours = $derived(new Intl.DateTimeFormat(data.locale, { hour: '2-digit', minute: '2-digit' }));
	const peakAt = $derived(data.stats.peak ? hours.format(new Date(data.stats.peak.at)) : null);
</script>

<PageHead title={t()('Online now')} subtitle={t()('Who is in the hotel right now, as the game records it.')}>
	{#snippet actions()}
		<nav class="hk-tabs" aria-label={t()('Show')}>
			<a href="?show=all" class="hk-tab" aria-current={data.view.show === 'all' ? 'page' : undefined}>{t()('Everyone')}</a>
			<a href="?show=staff" class="hk-tab" aria-current={data.view.show === 'staff' ? 'page' : undefined}>{t()('Staff')}</a>
		</nav>
	{/snippet}
</PageHead>

<div class="hk-stats mb-4">
	<div class="hk-stat"><span class="hk-stat-icon"><Icon name="online" /></span><div><p class="hk-stat-label">{t()('Online')}</p><p class="hk-stat-value">{count(data.stats.online)}</p></div></div>
	<div class="hk-stat"><span class="hk-stat-icon"><Icon name="ranks" /></span><div><p class="hk-stat-label">{t()('Staff online')}</p><p class="hk-stat-value">{count(data.stats.staff)}</p></div></div>
	<div class="hk-stat"><span class="hk-stat-icon"><Icon name="homes" /></span><div><p class="hk-stat-label">{t()('Rooms with players')}</p><p class="hk-stat-value">{count(data.stats.rooms)}</p></div></div>
	<div class="hk-stat">
		<span class="hk-stat-icon"><Icon name="trophy" /></span>
		<div><p class="hk-stat-label">{t()('Peak, last 24 hours')}</p><p class="hk-stat-value">{data.stats.peak ? count(data.stats.peak.value) : '–'}</p>{#if peakAt}<p class="hk-muted text-xs">{t()('at :time', { time: peakAt })}</p>{/if}</div>
	</div>
</div>

<div class="grid gap-4 lg:grid-cols-3">
	<div class="lg:col-span-2">
		<Panel title={t()('Players in the hotel')} subtitle={t()('Staff first, then the latest to arrive.')} flush>
			{#snippet actions()}
				<form method="GET" class="hk-toolbar" role="search">
					<input type="hidden" name="show" value={data.view.show} />
					<label class="hk-search"><Icon name="search" /><input name="q" value={data.view.search} placeholder={t()('Player')} aria-label={t()('Search')} class="hk-input" /></label>
					<button class="hk-btn hk-btn-primary">{t()('Search')}</button>
				</form>
			{/snippet}
			{#if data.players.length === 0}
				<Empty text={data.view.search ? t()('Nobody online has that name.') : t()('Nobody is in the hotel right now.')} />
			{:else}
				<div class="hk-table-wrap">
					<table class="hk-table">
						<thead><tr><th>{t()('Player')}</th><th>{t()('Rank')}</th><th>{t()('In since')}</th></tr></thead>
						<tbody>
							{#each data.players as player (player.id)}
								<tr>
									<td>
										<a href={`/housekeeping/users/${player.id}`} class="font-semibold hover:underline">{player.username}</a>
										{#if player.hidden} <span class="hk-badge" title={t()('Hides being online: the website shows this player offline.')}>{t()('Hidden')}</span>{/if}
									</td>
									<td>{#if player.staff}<span class="hk-badge hk-badge-blue">{player.rankName ?? player.rank}</span>{:else}{player.rankName ?? player.rank}{/if}</td>
									<td>{when(player.since)}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
		</Panel>
		<Pager page={data.view.page} more={data.more} />
	</div>
	<div class="flex flex-col gap-4">
		<Panel title={t()('Busiest rooms')} flush>
			{#if data.rooms.length === 0}
				<Empty text={t()('No room has players right now.')} />
			{:else}
				<ol class="hk-feed">
					{#each data.rooms as room (room.id)}
						<li class="flex items-center justify-between gap-2">
							<span class="min-w-0"><span class="font-semibold">{room.name}</span>{#if room.owner}<span class="hk-muted block text-xs">{t()('By :name', { name: room.owner })}</span>{/if}</span>
							<span class="hk-num shrink-0">{room.users}{#if room.max > 0}<span class="hk-muted">/{room.max}</span>{/if}</span>
						</li>
					{/each}
				</ol>
			{/if}
		</Panel>
		<Panel title={t()('Last 24 hours')}>
			<TrendChart points={data.day} kind="line" label={t()('Players online')} formatAt={(at) => hours.format(at)} formatValue={count} empty={t()('Nothing recorded yet: the count is saved every five minutes from now on.')} />
		</Panel>
	</div>
</div>
