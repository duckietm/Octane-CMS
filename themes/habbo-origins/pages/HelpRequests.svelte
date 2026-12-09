<script lang="ts">
	import { formatDay } from '#lib/datetime.ts';
	import Fallback from '../../Atom-Theme/pages/HelpRequests.svelte';
	import SubNav from '../components/help/SubNav.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { helpArticlesOn, type HelpRequestsData } from '#lib/theme.ts';

	/** My requests (the player's tickets) as a Zendesk requests list. */
	let { data }: { data: HelpRequestsData } = $props();
	const t = useTranslator();
</script>

<svelte:head>{#if helpArticlesOn(data.themeSettings)}<title>{t()('My requests')} – {data.site.hotelName}</title>{/if}</svelte:head>

{#if helpArticlesOn(data.themeSettings)}
	<div class="zd-container">
		<SubNav crumbs={[{ label: t()('My requests') }]} />
		{#if data.deleted}<p class="zd-notification zd-notification-success" role="status">{t()('The ticket has been deleted!')}</p>{/if}
		<header class="zd-page-header">
			<h1>{t()('My requests')}</h1>
			{#if data.manage}<a href="/help-center/tickets/all" class="zd-button">{t()('Open tickets')}</a>{/if}
			<a href="/help-center/tickets/create" class="zd-button zd-button-primary">{t()('Submit a request')}</a>
		</header>
		{#if data.tickets.length === 0}
			<p class="zd-empty">{t()('You have no tickets.')}</p>
		{:else}
			<table class="zd-requests-table">
				<thead><tr><th>{t()('Subject')}</th><th class="zd-hide-small">{t()('Id')}</th><th class="zd-hide-small">{t()('Category')}</th><th class="zd-hide-small">{t()('Created')}</th><th>{t()('Status')}</th></tr></thead>
				<tbody>
					{#each data.tickets as ticket (ticket.id)}
						<tr>
							<td><a href={`/help-center/tickets/${ticket.id}`}>{ticket.title}</a></td>
							<td class="zd-hide-small">#{ticket.id}</td>
							<td class="zd-hide-small">{ticket.category ?? ''}</td>
							<td class="zd-hide-small">{ticket.createdAt ? formatDay(new Date(ticket.createdAt), data.locale) : ''}</td>
							<td><span class={['zd-status-label', ticket.open && 'zd-status-label-open']}>{ticket.open ? t()('Open') : t()('Closed')}</span></td>
						</tr>
					{/each}
				</tbody>
			</table>
		{/if}
	</div>
{:else}
	<Fallback {data} />
{/if}
