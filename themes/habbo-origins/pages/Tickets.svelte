<script lang="ts">
	import { formatDay } from '#lib/datetime.ts';
	import TicketStatus from '../components/TicketStatus.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { TicketsData } from '#lib/theme.ts';

	/** habbo-origins' Open tickets (staff): every ticket, open ones first, in an Origins table. */
	let { data }: { data: TicketsData } = $props();
	const t = useTranslator();
</script>

<svelte:head><title>{t()('Open tickets')} - {data.site.hotelName}</title></svelte:head>

<div class="ho-community ho-tickets">
	<div class="ho-tickets-head">
		<h1 class="ho-title ho-title-big">{t()('Open tickets')}</h1>
		<div class="ho-me-actions"><a href="/help-center/requests" class="ho-button">{t()('My requests')}</a></div>
	</div>
	{#if data.tickets.length === 0}
		<p class="ho-shop-empty">{t()('There are no tickets.')}</p>
	{:else}
		<div class="ho-panel ho-ticket-table">
			<table>
				<thead><tr><th>{t()('Subject')}</th><th class="ho-ticket-wide">{t()('Requester')}</th><th class="ho-ticket-wide">{t()('Category')}</th><th class="ho-ticket-wide">{t()('Created')}</th><th>{t()('Status')}</th></tr></thead>
				<tbody>
					{#each data.tickets as ticket (ticket.id)}
						<tr class={[!ticket.open && 'ho-ticket-closed']}>
							<td><a href={`/help-center/tickets/${ticket.id}`}>{ticket.title}</a></td>
							<td class="ho-ticket-wide">{ticket.username ?? '?'}</td>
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
