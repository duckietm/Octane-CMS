<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import { enhance } from '$app/forms';
	import PrimaryButton from '#theme/components/form/PrimaryButton.svelte';
	import Notice from '#theme/components/Notice.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { TicketData, TicketForm } from '#lib/theme.ts';

	/** One ticket: its question in a box with the staff actions, the replies under it and the reply form. */
	let { data, form }: { data: TicketData; form: TicketForm } = $props();
	const t = useTranslator();
	const ticket = $derived(data.ticket);
	const when = (iso: string | null) => (iso ? formatDateTime(new Date(iso), data.locale) : '');
</script>

<svelte:head><title>{ticket.title} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12 flex min-w-0 flex-col gap-6 hb-ticket">
	<Notice success={(form && 'success' in form ? form.success : null) ?? (data.notice ? t()(data.notice) : null)} error={form && 'error' in form ? form.error : null} />

	<article class="hb-box">
		<header class="hb-box-head hb-ticket-head">
			<span class={['hb-ticket-state hb-condensed', ticket.open && 'is-open']}>{ticket.open ? t()('Open') : t()('Closed')}</span>
			<div class="min-w-0">
				<h1 class="hb-condensed">{ticket.title}</h1>
				<p>{ticket.category ?? ''} · {ticket.author.username ?? '?'} · {when(ticket.createdAt)}</p>
			</div>
		</header>
		<div class="hb-box-body hb-box-flow">
			<p class="hb-ticket-text">{ticket.content}</p>
			{#if ticket.can.edit || ticket.can.toggle || ticket.can.delete}
				<div class="hb-ticket-actions">
					{#if ticket.can.edit}<a href={`/help-center/tickets/${ticket.id}/edit`} class="hb-btn hb-btn-blue">{t()('Edit')}</a>{/if}
					{#if ticket.can.toggle}<form method="POST" action="?/toggle" {@attach enhance()}><button class="hb-btn hb-btn-blue">{ticket.open ? t()('Close ticket') : t()('Reopen ticket')}</button></form>{/if}
					{#if ticket.can.delete}<form method="POST" action="?/delete" {@attach enhance(({ cancel }) => { if (!confirm(t()('Delete this ticket?'))) cancel(); })}><button class="hb-btn hb-ticket-danger">{t()('Delete')}</button></form>{/if}
				</div>
			{/if}
		</div>
	</article>

	{#if ticket.replies.length}
		<ol class="hb-ticket-replies">
			{#each ticket.replies as reply (reply.id)}
				<li class={['hb-ticket-reply', reply.staff && 'is-staff']}>
					<img src={`${data.site.avatarImager}${reply.author.look ?? ''}&headonly=1&direction=2&head_direction=3`} alt="" class="hb-ticket-head-img" loading="lazy" />
					<div class="min-w-0 flex-1">
						<p class="hb-ticket-by">
							<b>{reply.author.username ?? '?'}</b>
							{#if reply.staff}<span class="hb-ticket-staff hb-condensed">{t()('Staff')}</span>{/if}
							<span class="hb-ticket-when">{when(reply.createdAt)}</span>
						</p>
						<p class="hb-ticket-text">{reply.content}</p>
					</div>
					{#if reply.canDelete}
						<form method="POST" action="?/deleteReply" {@attach enhance()}><input type="hidden" name="reply_id" value={reply.id} /><button class="hb-ticket-remove">{t()('Delete')}</button></form>
					{/if}
				</li>
			{/each}
		</ol>
	{/if}

	{#if ticket.can.reply}
		<section class="hb-box">
			<form method="POST" action="?/reply" {@attach enhance()} class="hb-box-body hb-box-flow">
				<label for="content" class="hb-label hb-ticket-reply-label hb-condensed">{t()('Reply')}</label>
				<textarea id="content" name="content" rows="5" minlength="10" maxlength="10000" required class="hb-input"></textarea>
				<PrimaryButton>{t()('Send reply')}</PrimaryButton>
			</form>
		</section>
	{:else if !ticket.open}
		<p class="hb-empty">{t()('This ticket is closed.')}</p>
	{/if}
</div>

<style>
	.hb-ticket-head {
		flex-wrap: wrap;
	}

	.hb-ticket-head h1 {
		font-size: 26px;
		line-height: 1.1;
		text-transform: uppercase;
		color: #fff;
		overflow-wrap: anywhere;
	}

	.hb-ticket-head p {
		overflow-wrap: anywhere;
	}

	.hb-ticket-state {
		flex: none;
		padding: 3px 10px;
		border-radius: 3px;
		background: #6b8196;
		font-size: 15px;
		text-transform: uppercase;
		color: #fff;
	}

	.hb-ticket-state.is-open {
		background: var(--hb-green);
	}

	.hb-ticket-text {
		white-space: pre-line;
		overflow-wrap: anywhere;
		line-height: 1.55;
	}

	.hb-ticket-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
	}

	.hb-ticket-danger {
		background: #c0392b;
		border-color: #ff7b6b;
	}

	.hb-ticket-danger:hover {
		background: #d64534;
	}

	.hb-ticket-replies {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.hb-ticket-reply {
		display: flex;
		align-items: flex-start;
		gap: 12px;
		padding: 14px 18px;
		background: var(--hb-box);
		color: #e6f1fb;
		box-shadow: 0 3px 0 rgb(0 0 0 / 0.2);
	}

	.hb-ticket-reply.is-staff {
		background: var(--hb-box-head);
		box-shadow: inset 4px 0 0 #ffd54a, 0 3px 0 rgb(0 0 0 / 0.2);
	}

	.hb-ticket-head-img {
		flex: none;
		width: 54px;
		height: 62px;
		object-fit: none;
		object-position: center;
	}

	.hb-ticket-by {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px 8px;
		margin-bottom: 4px;
		font-size: 14px;
		color: #fff;
	}

	.hb-ticket-staff {
		padding: 1px 7px;
		border-radius: 3px;
		background: #ffd54a;
		font-size: 13px;
		text-transform: uppercase;
		color: #0b2c40;
	}

	.hb-ticket-when {
		color: #9fc8ea;
	}

	.hb-ticket-remove {
		font-size: 14px;
		font-weight: 700;
		color: #ffb3a8;
		cursor: pointer;
	}

	.hb-ticket-remove:hover {
		text-decoration: underline;
	}

	.hb-ticket-reply-label {
		margin: 0;
		font-size: 22px;
		font-weight: 400;
		text-transform: uppercase;
	}

	@media (max-width: 479px) {
		.hb-ticket-reply {
			flex-wrap: wrap;
			padding: 12px;
		}

		.hb-ticket-head-img {
			width: 44px;
		}
	}
</style>
