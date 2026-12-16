<script lang="ts">
	import Empty from '#lib/housekeeping/Empty.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import Pager from '#lib/housekeeping/Pager.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	const t = useTranslator();
	const DOOR: Record<string, string> = { open: 'Open', locked: 'Doorbell', password: 'Password', invisible: 'Invisible' };
</script>

<PageHead title={t()('Rooms')} subtitle={t()('Every room in the hotel. Changes go through the running emulator, so they also work with players inside.')} />

<Panel title={data.search.query ? t()('Results for ":search"', { search: data.search.query }) : data.search.occupied ? t()('Rooms with players in them') : t()('Newest rooms')} flush>
	{#snippet actions()}
		<form method="GET" class="hk-toolbar" role="search">
			<label class="hk-search"><Icon name="search" /><input name="q" value={data.search.query} placeholder={t()('Room id, name or owner')} aria-label={t()('Search rooms')} class="hk-input" /></label>
			<label class="inline-flex items-center gap-1 text-sm"><input type="checkbox" name="occupied" value="1" checked={data.search.occupied} />{t()('With players now')}</label>
			<button class="hk-btn hk-btn-primary">{t()('Search')}</button>
		</form>
	{/snippet}
	{#if data.rows.length === 0}
		<Empty text={t()('No rooms found.')} />
	{:else}
		<div class="hk-table-wrap">
			<table class="hk-table">
				<thead><tr><th>{t()('Room')}</th><th>{t()('Owner')}</th><th>{t()('Category')}</th><th>{t()('Door')}</th><th class="hk-num">{t()('Players')}</th><th class="hk-actions"></th></tr></thead>
				<tbody>
					{#each data.rows as room (room.id)}
						<tr>
							<td><a class="hk-row-link" href={`/housekeeping/rooms/${room.id}`}>{room.name}</a> <span class="hk-muted ml-1 text-xs">#{room.id}</span></td>
							<td><a href={`/housekeeping/users/${room.owner.id}`}>{room.owner.name}</a></td>
							<td class="hk-muted">{room.category ?? '–'}</td>
							<td><span class="hk-badge">{t()(DOOR[room.state] ?? room.state)}</span></td>
							<td class="hk-num">{#if room.users > 0}<span class="hk-badge hk-badge-green">{room.users}</span>{:else}0{/if} / {room.usersMax}</td>
							<td class="hk-actions"><a href={`/housekeeping/rooms/${room.id}`} class="hk-btn hk-btn-ghost hk-btn-sm">{t()('Open')}</a></td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
	<Pager page={data.search.page} more={data.more} />
</Panel>
