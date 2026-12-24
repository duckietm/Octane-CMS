<script lang="ts">
	import { enhance } from '$app/forms';
	import Empty from '#lib/housekeeping/Empty.svelte';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	/** The emulator's campaign calendars (a door per day in the game, with a reward): open one to set its rewards. */
	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
</script>

<PageHead title={t()('Campaign calendar')} subtitle={t()('The calendar players open in the hotel: a door per day, each with a reward. A save reloads it in the hotel.')}>
	{#snippet actions()}
		<a href="/housekeeping/emulator" class="hk-btn"><Icon name="back" />{t()('Emulator')}</a>
		{#if data.support.tables}<a href="/housekeeping/emulator/calendar/new" class="hk-btn hk-btn-primary">{t()('New campaign')}</a>{/if}
	{/snippet}
</PageHead>

<Flash success={form && 'success' in form ? form.success : null} error={form && 'error' in form ? form.error : null} />

{#if !data.support.tables}
	<Panel title={t()('Campaign calendar')}>
		<p class="hk-help">{t()('The emulator has no calendar tables (calendar_campaigns and calendar_rewards) in this database. Polaris and Arcturus make them.')}</p>
	</Panel>
{:else}
	<Panel title={t()('Campaigns')} subtitle={t()('The running campaign shows on the website\'s event calendar, with the doors each player opened.')} flush>
		{#if data.campaigns.length === 0}
			<Empty text={t()('No campaigns yet. Add one with "New campaign".')} />
		{:else}
			<div class="hk-table-wrap">
				<table class="hk-table">
					<thead>
						<tr><th>{t()('Name')}</th><th>{t()('From')}</th><th>{t()('Until')}</th><th>{t()('Days')}</th><th>{t()('Rewards')}</th><th>{t()('Doors opened')}</th><th>{t()('Status')}</th><th class="hk-actions"><span class="sr-only">{t()('Actions')}</span></th></tr>
					</thead>
					<tbody>
						{#each data.campaigns as campaign (campaign.id)}
							<tr>
								<td><a href={`/housekeeping/emulator/calendar/${campaign.id}`} class="hk-row-link">{campaign.name}</a></td>
								<td class="hk-mono">{campaign.startsOn}</td>
								<td class="hk-mono">{campaign.endsOn}</td>
								<td>{campaign.days}</td>
								<td>{campaign.rewards}</td>
								<td>{campaign.opened}</td>
								<td><span class={['hk-badge', campaign.running && 'hk-badge-green']}>{campaign.running ? t()('Running') : campaign.enabled ? t()('On') : t()('Off')}</span></td>
								<td class="hk-actions">
									<a href={`/housekeeping/emulator/calendar/${campaign.id}`} class="hk-btn hk-btn-ghost hk-btn-sm">{t()('Edit')}</a>
									<form method="POST" action="?/delete" class="inline" {@attach enhance(({ cancel }) => { if (!confirm(t()('Remove this campaign and its rewards?'))) cancel(); })}>
										<input type="hidden" name="id" value={campaign.id} />
										<button class="hk-btn hk-btn-ghost hk-btn-sm hk-danger-text">{t()('Remove')}</button>
									</form>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</Panel>
{/if}
