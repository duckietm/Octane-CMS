<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import { enhance } from '$app/forms';
	import TicketStatus from '../components/TicketStatus.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { TicketData, TicketForm } from '#lib/theme.ts';

	/**
	 * habbo-origins' ticket: the conversation as paper notes with the writer's head (staff in steel blue), the reply
	 * form under it, and the details in a steel box at the side.
	 */
	let { data, form }: { data: TicketData; form: TicketForm } = $props();
	const t = useTranslator();
	const ticket = $derived(data.ticket);
	const when = (iso: string | null) => (iso ? formatDateTime(new Date(iso), data.locale) : '');
	const head = (look: string | null) => `${data.site.avatarImager}${look ?? ''}&headonly=1&direction=2&head_direction=3&gesture=sml&size=m`;
	const success = $derived((form && 'success' in form ? form.success : null) ?? (data.notice ? t()(data.notice) : null));
	const failure = $derived(form && 'error' in form ? form.error : null);
</script>

<svelte:head><title>{ticket.title} - {data.site.hotelName}</title></svelte:head>

<div class="ho-community ho-split">
	<div class="ho-split-main">
		<h1 class="ho-title ho-title-big">{ticket.title}</h1>
		{#if success}<p class="ho-notice ho-notice-ok" role="status">{success}</p>{/if}
		{#if failure}<p class="ho-notice ho-notice-error" role="alert">{failure}</p>{/if}

		<ol class="ho-ticket-thread">
			<li class="ho-ticket-msg">
				<img class="ho-ticket-head" src={head(ticket.author.look)} alt="" />
				<div class="ho-ticket-bubble">
					<p class="ho-ticket-meta"><b>{ticket.author.username ?? '?'}</b><span>{when(ticket.createdAt)}</span></p>
					<div class="ho-ticket-body">{ticket.content}</div>
					{#if ticket.can.edit || ticket.can.toggle || ticket.can.delete}
						<div class="ho-ticket-actions">
							{#if ticket.can.edit}<a href={`/help-center/tickets/${ticket.id}/edit`}>{t()('Edit')}</a>{/if}
							{#if ticket.can.toggle}<form method="POST" action="?/toggle" {@attach enhance()}><button>{ticket.open ? t()('Close ticket') : t()('Reopen ticket')}</button></form>{/if}
							{#if ticket.can.delete}<form method="POST" action="?/delete" {@attach enhance(({ cancel }) => { if (!confirm(t()('Delete this ticket?'))) cancel(); })}><button class="ho-ticket-danger">{t()('Delete')}</button></form>{/if}
						</div>
					{/if}
				</div>
			</li>
			{#each ticket.replies as reply (reply.id)}
				<li class={['ho-ticket-msg', reply.staff && 'ho-ticket-staff']}>
					<img class="ho-ticket-head" src={head(reply.author.look)} alt="" />
					<div class="ho-ticket-bubble">
						<p class="ho-ticket-meta"><b>{reply.author.username ?? '?'}</b>{#if reply.staff}<em>{t()('Staff')}</em>{/if}<span>{when(reply.createdAt)}</span></p>
						<div class="ho-ticket-body">{reply.content}</div>
						{#if reply.canDelete}
							<form method="POST" action="?/deleteReply" {@attach enhance()} class="ho-ticket-actions"><input type="hidden" name="reply_id" value={reply.id} /><button class="ho-ticket-danger">{t()('Delete')}</button></form>
						{/if}
					</div>
				</li>
			{/each}
		</ol>

		{#if ticket.can.reply}
			<section class="ho-signin ho-frame">
				<h2 class="ho-signin-head">{t()('Add to conversation')}</h2>
				<div class="ho-signin-body">
					<form method="POST" action="?/reply" {@attach enhance()} class="ho-ticket-form">
						<textarea id="reply-content" name="content" class="ho-field ho-ticket-text" rows="5" minlength="10" maxlength="10000" required aria-label={t()('Add to conversation')}></textarea>
						<div class="ho-signin-actions"><a href="/help-center/requests" class="ho-signin-link">« {t()('My requests')}</a><button class="ho-button ho-button-green">{t()('Submit')}</button></div>
					</form>
				</div>
			</section>
		{:else if !ticket.open}
			<p class="ho-shop-empty">{t()('This ticket is closed.')} <a href="/help-center/tickets/create">{t()('Submit a request')} »</a></p>
		{/if}
	</div>

	<aside class="ho-split-side">
		<section class="ho-panel ho-panel-steel">
			<h2 class="ho-panel-title">{t()('Ticket')} #{ticket.id}</h2>
			<div class="ho-panel-body">
				<dl class="ho-ticket-details">
					<dt>{t()('Status')}</dt><dd><TicketStatus open={!!ticket.open} /></dd>
					<dt>{t()('Requester')}</dt><dd>{ticket.author.username ?? '?'}</dd>
					<dt>{t()('Created')}</dt><dd>{when(ticket.createdAt)}</dd>
					{#if ticket.category}<dt>{t()('Category')}</dt><dd>{ticket.category}</dd>{/if}
				</dl>
			</div>
		</section>
		<a href="/help-center/requests" class="ho-button">{t()('My requests')}</a>
	</aside>
</div>
