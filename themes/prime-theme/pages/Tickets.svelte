<script lang="ts">
	import '../css/horizon-tickets.css';
	import '../components/help-prime.css';
	import { useTranslator } from '#lib/i18n.ts';
	import type { TicketsData } from '#lib/theme.ts';
	import HelpTicketNav from '../components/HelpTicketNav.svelte';
	import { ticketReference } from '../components/help-icons';
	import { formatDate, timeAgo } from '../components/prime';

	/**
	 * Every ticket, for staff (help-center/tickets/manage.blade.php): the status counters, the filter (in the page:
	 * the CMS loads the newest 200 tickets, open ones first) and the ticket rows.
	 */
	let { data }: { data: TicketsData } = $props();

	// What the route loads for every ticket, spelled out for the type checker.
	type Row = { id: number; title: string; open: boolean; createdAt: string | null; username: string | null; category: string | null };
	const all = $derived(data.tickets as Row[]);

	const translate = useTranslator();
	const t = $derived(translate());

	let search = $state('');
	let status = $state<'' | 'open' | 'closed'>('');
	let category = $state('');

	const categories = $derived([...new Set(all.map((ticket) => ticket.category).filter((name): name is string => !!name))].sort());
	const counts = $derived({ open: all.filter((ticket) => ticket.open).length, closed: all.filter((ticket) => !ticket.open).length });
	const filtering = $derived(search.trim() !== '' || status !== '' || category !== '');
	const tickets = $derived.by(() => {
		const needle = search.trim().toLocaleLowerCase().replace(/^#/, '');
		return all.filter(
			(ticket) =>
				(status === '' || ticket.open === (status === 'open')) &&
				(category === '' || ticket.category === category) &&
				(needle === '' || `${ticketReference(ticket.id)} ${ticket.id} ${ticket.title} ${ticket.username ?? ''}`.toLocaleLowerCase().includes(needle))
		);
	});
	const reset = () => {
		search = '';
		status = '';
		category = '';
	};
</script>

<svelte:head><title>{t('Ticket management')} - {data.site.hotelName}</title></svelte:head>

<section class="hp-ticket-page hp-ticket-page--management hp-prime-page">
	<div class="hp-ticket-page__glow" aria-hidden="true"></div>
	<div class="hp-container hp-ticket-shell">
		<HelpTicketNav active="manage" manage />

		<header class="hp-ticket-hero">
			<div>
				<span class="hp-ticket-kicker"><i></i> {t('Internal support area')}</span>
				<h1>{t('Ticket management')}</h1>
				<p>{t('Prioritise open requests and answer them in a traceable way.')}</p>
			</div>
			<a class="hp-ticket-button hp-ticket-button--secondary" href="/help-center#meine-tickets">{t('My tickets')}</a>
		</header>

		<div class="hp-ticket-stats">
			<a href="#tickets" class={['is-open', status === 'open' && 'is-active']} onclick={(event) => { event.preventDefault(); status = status === 'open' ? '' : 'open'; }}>
				<strong>{counts.open}</strong>
				<span>{t('Open')}</span>
			</a>
			<a href="#tickets" class={['is-closed', status === 'closed' && 'is-active']} onclick={(event) => { event.preventDefault(); status = status === 'closed' ? '' : 'closed'; }}>
				<strong>{counts.closed}</strong>
				<span>{t('Closed')}</span>
			</a>
		</div>

		<section class="hp-ticket-panel" id="tickets">
			<form class="hp-ticket-filter hp-ticket-filter--management" onsubmit={(event) => event.preventDefault()}>
				<label class="hp-ticket-search">
					<span aria-hidden="true">⌕</span>
					<input type="search" bind:value={search} placeholder={t('Ticket number, title or player')} />
				</label>
				<select bind:value={status} aria-label={t('Filter by status')}>
					<option value="">{t('All statuses')}</option>
					<option value="open">{t('Open')}</option>
					<option value="closed">{t('Closed')}</option>
				</select>
				<select bind:value={category} aria-label={t('Filter by category')}>
					<option value="">{t('All categories')}</option>
					{#each categories as name (name)}<option value={name}>{name}</option>{/each}
				</select>
				<button type="submit">{t('Filter')}</button>
				{#if filtering}<a href="#tickets" onclick={(event) => { event.preventDefault(); reset(); }}>{t('Reset')}</a>{/if}
			</form>

			<div class="hp-ticket-manage-list">
				<div class="hp-ticket-manage-list__head">
					<span>{t('Ticket')}</span><span>{t('Player')}</span><span>{t('Category')}</span><span>{t('Status')}</span><span>{t('Created')}</span>
				</div>
				{#each tickets as ticket (ticket.id)}
					<a class="hp-ticket-manage-row" href={`/help-center/tickets/${ticket.id}`}>
						<span class="hp-ticket-manage-row__ticket">
							<b>#{ticketReference(ticket.id)}</b>
							<strong>{ticket.title}</strong>
							<small>{ticket.category ?? t('General')}</small>
						</span>
						<span class="hp-ticket-manage-row__user">
							<i class="is-initial" aria-hidden="true">{(ticket.username ?? '?').charAt(0).toUpperCase()}</i>
							<b>{ticket.username ?? t('Deleted player')}</b>
						</span>
						<span class="hp-ticket-manage-row__assignee">{ticket.category ?? t('General')}</span>
						<span><span class={['hp-ticket-status', ticket.open ? 'is-open' : 'is-closed']}>{ticket.open ? t('Open') : t('Closed')}</span></span>
						<span class="hp-ticket-manage-row__activity">
							<b>{timeAgo(data.locale, ticket.createdAt)}</b>
							<small>{formatDate(data.locale, ticket.createdAt)}</small>
						</span>
					</a>
				{:else}
					<div class="hp-ticket-empty">
						<span>✓</span>
						<h2>{filtering ? t('No tickets in this selection') : t('There are no tickets.')}</h2>
						<p>{filtering ? t('There are currently no requests that match the chosen filters.') : t('New tickets of the players appear here.')}</p>
					</div>
				{/each}
			</div>
		</section>
	</div>
</section>
