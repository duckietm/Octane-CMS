<script lang="ts">
	import '../css/horizon-tickets.css';
	import '../components/help-prime.css';
	import { enhance } from '$app/forms';
	import { useTranslator } from '#lib/i18n.ts';
	import type { TicketData, TicketForm } from '#lib/theme.ts';
	import HelpTicketNav from '../components/HelpTicketNav.svelte';
	import { ticketReference } from '../components/help-icons';
	import { formatDate, timeAgo } from '../components/prime';

	/**
	 * One ticket (help-center/tickets/show.blade.php): the head with the status and the actions (edit, close or
	 * reopen, delete), the conversation (the ticket, then the replies; staff replies marked), the reply form and the
	 * ticket details beside it.
	 */
	let { data, form }: { data: TicketData; form: TicketForm } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const ticket = $derived(data.ticket);
	const reference = $derived(ticketReference(ticket.id));
	// Someone else's ticket that the viewer may still answer or close: a staff member.
	const staffView = $derived(!ticket.own && ticket.can.toggle);
	const avatar = (look: string | null) => `${data.site.avatarImager}${look ?? ''}&direction=2&head_direction=2&gesture=sml&size=m`;
	const when = (iso: string | null) => formatDate(data.locale, iso, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

	const success = $derived((form && 'success' in form ? form.success : null) ?? (data.notice ? t(data.notice) : null));
	const failure = $derived(form && 'error' in form ? form.error : null);

	const MAX = 10000;
	// A refused reply comes back with its text (editable: bound to the field).
	let reply = $derived(form && 'content' in form && typeof form.content === 'string' ? form.content : '');
	const number = (value: number) => new Intl.NumberFormat(data.locale).format(value);
</script>

<svelte:head><title>#{reference} · {ticket.title} - {data.site.hotelName}</title></svelte:head>

<section class="hp-ticket-page hp-prime-page">
	<div class="hp-ticket-page__glow" aria-hidden="true"></div>
	<div class="hp-container hp-ticket-shell">
		<HelpTicketNav active={staffView ? 'manage' : 'mine'} manage={staffView} />

		{#if success}<p class="hp-help-flash" role="status"><span>✓</span> {success}</p>{/if}
		{#if failure}<p class="hp-help-flash is-error" role="alert"><span>!</span> {failure}</p>{/if}

		<header class="hp-ticket-detail-head">
			<div class="hp-ticket-detail-head__main">
				<a class="hp-ticket-back" href={staffView ? '/help-center/tickets/all' : '/help-center#meine-tickets'}>← {t('Back to the overview')}</a>
				<span class="hp-ticket-kicker"><i></i> #{reference}</span>
				<h1>{ticket.title}</h1>
				<div class="hp-ticket-detail-head__meta">
					<span class={['hp-ticket-status', ticket.open ? 'is-open' : 'is-closed']}>{ticket.open ? t('Open') : t('Closed')}</span>
					<span>{ticket.category ?? t('General request')}</span>
					{#if ticket.createdAt}<span>{t('Created :date', { date: when(ticket.createdAt) })}</span>{/if}
				</div>
			</div>

			<div class="hp-ticket-detail-head__actions">
				{#if ticket.can.edit}<a class="hp-ticket-button hp-ticket-button--secondary" href={`/help-center/tickets/${ticket.id}/edit`}>{t('Edit')}</a>{/if}
				{#if ticket.can.toggle}
					<form
						method="POST"
						action="?/toggle"
						use:enhance={({ cancel }) => {
							if (ticket.open && !confirm(t('Do you really want to close this ticket?'))) cancel();
						}}
					>
						<button class={['hp-ticket-button', ticket.open ? 'hp-ticket-button--secondary' : 'hp-ticket-button--primary']} type="submit">{ticket.open ? t('Close ticket') : t('Reopen ticket')}</button>
					</form>
				{/if}
				{#if ticket.can.delete}
					<form
						method="POST"
						action="?/delete"
						use:enhance={({ cancel }) => {
							if (!confirm(t('Delete this ticket?'))) cancel();
						}}
					>
						<button class="hp-ticket-button hp-ticket-button--danger" type="submit">{t('Delete')}</button>
					</form>
				{/if}
			</div>
		</header>

		<div class="hp-ticket-detail-grid">
			<section class="hp-ticket-conversation">
				<article class="hp-ticket-message hp-ticket-message--owner">
					<header>
						<span class="hp-ticket-message__avatar"><img src={avatar(ticket.author.look)} alt="" /></span>
						<span><strong>{ticket.author.username ?? t('Deleted player')}</strong><small>{t('Ticket created')}</small></span>
						<time datetime={ticket.createdAt ?? undefined}>{when(ticket.createdAt)}</time>
					</header>
					<div class="hp-ticket-message__body is-text">{ticket.content}</div>
				</article>

				{#each ticket.replies as message (message.id)}
					<article class={['hp-ticket-message', message.staff ? 'hp-ticket-message--support' : 'hp-ticket-message--owner']}>
						<header>
							<span class="hp-ticket-message__avatar"><img src={avatar(message.author.look)} alt="" /></span>
							<span>
								<strong>{message.author.username ?? t('Deleted player')}</strong>
								<small>{message.staff ? t('Support team · Official reply') : t('Ticket author')}</small>
							</span>
							<time datetime={message.createdAt ?? undefined}>{when(message.createdAt)}</time>
						</header>
						<div class="hp-ticket-message__body is-text">{message.content}</div>
						{#if message.canDelete}
							<form
								method="POST"
								action="?/deleteReply"
								class="hp-ticket-message__delete"
								use:enhance={({ cancel }) => {
									if (!confirm(t('Delete this reply?'))) cancel();
								}}
							>
								<input type="hidden" name="reply_id" value={message.id} />
								<button type="submit">{t('Delete')}</button>
							</form>
						{/if}
					</article>
				{/each}

				{#if ticket.can.reply}
					<section class="hp-ticket-reply hp-ticket-panel">
						<div class="hp-ticket-reply__head">
							<span>↗</span>
							<div>
								<h2>{staffView ? t('Write a support reply') : t('Reply to the ticket')}</h2>
								<p>{staffView ? t('Your reply is marked as an official team message.') : t('Add missing information or answer a question.')}</p>
							</div>
						</div>
						<form method="POST" action="?/reply" class="hp-ticket-form" use:enhance={() => async ({ update, result }) => {
							await update();
							if (result.type === 'success') reply = '';
						}}>
							<div class="hp-ticket-field">
								<textarea name="content" rows="7" minlength="10" maxlength={MAX} placeholder={t('Write a message …')} required bind:value={reply}></textarea>
								<div class="hp-ticket-field__hint">
									<small>{t('Please stay factual and never send passwords.')}</small>
									<small>{number(reply.length)} / {number(MAX)}</small>
								</div>
							</div>
							<div class="hp-ticket-form__actions hp-ticket-form__actions--right">
								<button class="hp-ticket-button hp-ticket-button--primary" type="submit">{t('Send reply')}</button>
							</div>
						</form>
					</section>
				{:else if !ticket.open}
					<div class="hp-ticket-closed-note">
						<span>✓</span>
						<div>
							<strong>{t('This ticket is closed.')}</strong>
							<p>{ticket.can.toggle ? t('Reopen it if you still need help with this request.') : t('Create a new ticket if you still need help.')}</p>
						</div>
					</div>
				{/if}
			</section>

			<aside class="hp-ticket-sidebar">
				<section class="hp-ticket-panel hp-ticket-info-card">
					<h2>{t('Ticket details')}</h2>
					<dl>
						<div><dt>{t('Ticket number')}</dt><dd>#{reference}</dd></div>
						<div><dt>{t('Status')}</dt><dd><span class={['hp-ticket-status', ticket.open ? 'is-open' : 'is-closed']}>{ticket.open ? t('Open') : t('Closed')}</span></dd></div>
						<div><dt>{t('Category')}</dt><dd>{ticket.category ?? t('General')}</dd></div>
						<div><dt>{t('Created by')}</dt><dd>{ticket.author.username ?? t('Unknown')}</dd></div>
						<div><dt>{t('Replies')}</dt><dd>{number(ticket.replies.length)}</dd></div>
						{#if ticket.createdAt}<div><dt>{t('Created')}</dt><dd>{timeAgo(data.locale, ticket.createdAt)}</dd></div>{/if}
					</dl>
				</section>

				<section class="hp-ticket-panel hp-ticket-safety-card">
					<span>!</span>
					<div>
						<h2>{t('Stay safe')}</h2>
						<p>{t('The team never asks for your password. Do not share sensitive account details here or in the hotel.')}</p>
					</div>
				</section>
			</aside>
		</div>
	</div>
</section>
