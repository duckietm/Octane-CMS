<script lang="ts">
	import { formatDay } from '#lib/datetime.ts';
	import TicketStatus from '../components/TicketStatus.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { HelpRequestsData } from '#lib/theme.ts';

	/** habbo-origins' My requests: the player's tickets in an Origins table, with the buttons to ask for help. */
	let { data }: { data: HelpRequestsData } = $props();
	const t = useTranslator();
</script>

<svelte:head><title>{t()('My requests')} - {data.site.hotelName}</title></svelte:head>

<div class="ho-community ho-tickets">
	<div class="ho-tickets-head">
		<h1 class="ho-title ho-title-big">{t()('My requests')}</h1>
		<div class="ho-me-actions">
			{#if data.manage}<a href="/help-center/tickets/all" class="ho-button">{t()('Open tickets')}</a>{/if}
			<a href="/help-center/tickets/create" class="ho-button ho-button-green">{t()('Submit a request')}</a>
		</div>
	</div>
	{#if data.deleted}<p class="ho-notice ho-notice-ok" role="status">{t()('The ticket has been deleted!')}</p>{/if}
	{#if data.tickets.length === 0}
		<p class="ho-shop-empty">{t()('You have no tickets.')}</p>
	{:else}
		<div class="ho-panel ho-ticket-table">
			<table>
				<thead><tr><th>{t()('Subject')}</th><th class="ho-ticket-wide">{t()('Id')}</th><th class="ho-ticket-wide">{t()('Category')}</th><th class="ho-ticket-wide">{t()('Created')}</th><th>{t()('Status')}</th></tr></thead>
				<tbody>
					{#each data.tickets as ticket (ticket.id)}
						<tr>
							<td><a href={`/help-center/tickets/${ticket.id}`}>{ticket.title}</a></td>
							<td class="ho-ticket-wide">#{ticket.id}</td>
							<td class="ho-ticket-wide">{ticket.category ?? ''}</td>
							<td class="ho-ticket-wide">{ticket.createdAt ? formatDay(new Date(ticket.createdAt), data.locale) : ''}</td>
							<td><TicketStatus open={!!ticket.open} /></td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>
