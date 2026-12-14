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
	const JOIN: Record<string, string> = { open: 'Open', exclusive: 'Exclusive', closed: 'Closed' };
</script>

<PageHead title={t()('Groups')} subtitle={t()('Every group in the hotel, its members and its forum. Read-only: the emulator keeps groups in memory, so they are changed in the game.')} />

<Panel title={data.query ? t()('Results for ":search"', { search: data.query }) : t()('Groups with the most members')} subtitle={t()(':n groups', { n: data.total })} flush>
	{#snippet actions()}
		<form method="GET" class="hk-toolbar" role="search">
			<label class="hk-search"><Icon name="search" /><input name="q" value={data.query} placeholder={t()('Group name or owner')} aria-label={t()('Search groups')} class="hk-input" /></label>
			<button class="hk-btn hk-btn-primary">{t()('Search')}</button>
		</form>
	{/snippet}
	{#if data.groups.length === 0}
		<Empty text={t()('No groups found.')} />
	{:else}
		<div class="hk-table-wrap">
			<table class="hk-table">
				<thead><tr><th>{t()('Group')}</th><th>{t()('Owner')}</th><th>{t()('Joining')}</th><th class="hk-num">{t()('Members')}</th><th class="hk-actions"></th></tr></thead>
				<tbody>
					{#each data.groups as group (group.id)}
						<tr>
							<td><a class="hk-row-link" href={`/housekeeping/groups/${group.id}`}>{group.name}</a> <span class="hk-muted ml-1 text-xs">#{group.id}</span></td>
							<td>{#if group.owner}<a href={`/housekeeping/users/${group.owner.id}`}>{group.owner.username}</a>{:else}–{/if}</td>
							<td><span class="hk-badge">{t()(JOIN[group.join])}</span></td>
							<td class="hk-num">{group.members}</td>
							<td class="hk-actions"><a href={`/housekeeping/groups/${group.id}`} class="hk-btn hk-btn-ghost hk-btn-sm">{t()('Open')}</a></td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
	<Pager page={data.page} more={data.more} />
</Panel>
