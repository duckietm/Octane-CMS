<script lang="ts">
	import { formatDay } from '#lib/datetime.ts';
	import Fallback from '../../Atom-Theme/pages/Tickets.svelte';
	import SubNav from '../components/help/SubNav.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { helpArticlesOn, type TicketsData } from '#lib/theme.ts';

	/** Staff: every ticket, open ones first. */
	let { data }: { data: TicketsData } = $props();
	const t = useTranslator();
</script>

<svelte:head>{#if helpArticlesOn(data.themeSettings)}<title>{t()('Open tickets')} – {data.site.hotelName}</title>{/if}</svelte:head>

{#if helpArticlesOn(data.themeSettings)}
	<div class="zd-container">
		<SubNav crumbs={[{ label: t()('Open tickets') }]} />
		<header class="zd-page-header"><h1>{t()('Open tickets')}</h1></header>
		{#if data.tickets.length === 0}
			<p class="zd-empty">{t()('There are no tickets.')}</p>
		{:else}
			<table class="zd-requests-table">
				<thead><tr><th>{t()('Subject')}</th><th class="zd-hide-small">{t()('Requester')}</th><th class="zd-hide-small">{t()('Category')}</th><th class="zd-hide-small">{t()('Created')}</th><th>{t()('Status')}</th></tr></thead>
				<tbody>
					{#each data.tickets as ticket (ticket.id)}
						<tr>
							<td><a href={`/help-center/tickets/${ticket.id}`}>{ticket.title}</a></td>
							<td class="zd-hide-small">{ticket.username ?? '?'}</td>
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
