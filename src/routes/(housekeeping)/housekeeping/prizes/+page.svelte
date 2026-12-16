<script lang="ts">
	import Empty from '#lib/housekeeping/Empty.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	const t = useTranslator();
	const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
</script>

<PageHead title={t()('Event prizes')} subtitle={t()('What each finishing position of an event wins, and handing it to the winners.')} />

<Panel title={t()('Recent and coming events')} flush>
	{#if data.events.length === 0}
		<Empty text={t()('No events in the last four months. Create one under Community → Events.')} />
	{:else}
		<div class="hk-table-wrap">
			<table class="hk-table">
				<thead><tr><th>{t()('Event')}</th><th>{t()('Starts')}</th><th class="hk-num">{t()('Prizes')}</th><th class="hk-num">{t()('Winners')}</th><th class="hk-actions"></th></tr></thead>
				<tbody>
					{#each data.events as event (event.id)}
						<tr>
							<td><a class="hk-row-link" href={`/housekeeping/prizes/${event.id}`}>{event.title}</a>{event.published ? '' : ` · ${t()('Draft')}`}</td>
							<td class="hk-muted">{when(event.startsAt)}</td>
							<td class="hk-num">{event.positions}</td>
							<td class="hk-num">{event.winners}</td>
							<td class="hk-actions"><a href={`/housekeeping/prizes/${event.id}`} class="hk-btn hk-btn-ghost hk-btn-sm">{t()('Open')}</a></td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</Panel>
