<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import { enhance } from '$app/forms';
	import Fallback from '../../Atom-Theme/pages/Ticket.svelte';
	import SubNav from '../components/help/SubNav.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { helpArticlesOn, type TicketData, type TicketForm } from '#lib/theme.ts';

	/** One request with its conversation, and the details on the right, as on the Origins help site. */
	let { data, form }: { data: TicketData; form: TicketForm } = $props();
	const t = useTranslator();
	const ticket = $derived(data.ticket);
	const when = (iso: string | null) => (iso ? formatDateTime(new Date(iso), data.locale) : '');
	const head = (look: string | null) => `${data.site.avatarImager}${look ?? ''}&headonly=1&direction=2&head_direction=2&size=s`;
	const success = $derived((form && 'success' in form ? form.success : null) ?? (data.notice ? t()(data.notice) : null));
	const failure = $derived(form && 'error' in form ? form.error : null);
</script>

<svelte:head>{#if helpArticlesOn(data.themeSettings)}<title>{ticket.title} – {data.site.hotelName}</title>{/if}</svelte:head>

{#if helpArticlesOn(data.themeSettings)}
	<div class="zd-container">
		<SubNav crumbs={[{ label: t()('My requests'), href: '/help-center/requests' }, { label: ticket.title }]} />
		{#if success}<p class="zd-notification zd-notification-success" role="status">{success}</p>{/if}
		{#if failure}<p class="zd-notification zd-notification-error" role="alert">{failure}</p>{/if}
		<header class="zd-page-header"><h1>{ticket.title}</h1></header>

		<div class="zd-request-container">
			<section class="zd-request-main">
				<ul class="zd-comment-list">
					<li class="zd-comment">
						<img class="zd-comment-avatar" src={head(ticket.author.look)} alt="" />
						<div>
							<p class="zd-comment-meta"><b>{ticket.author.username ?? '?'}</b> · {when(ticket.createdAt)}</p>
							<div class="zd-comment-body">{ticket.content}</div>
							<div class="zd-comment-actions">
								{#if ticket.can.edit}<a href={`/help-center/tickets/${ticket.id}/edit`} class="zd-link-button">{t()('Edit')}</a>{/if}
								{#if ticket.can.toggle}<form method="POST" action="?/toggle" use:enhance><button class="zd-link-button">{ticket.open ? t()('Close ticket') : t()('Reopen ticket')}</button></form>{/if}
								{#if ticket.can.delete}<form method="POST" action="?/delete" use:enhance={({ cancel }) => { if (!confirm(t()('Delete this ticket?'))) cancel(); }}><button class="zd-link-button zd-danger">{t()('Delete')}</button></form>{/if}
							</div>
						</div>
					</li>
					{#each ticket.replies as reply (reply.id)}
						<li class="zd-comment">
							<img class="zd-comment-avatar" src={head(reply.author.look)} alt="" />
							<div>
								<p class="zd-comment-meta"><b>{reply.author.username ?? '?'}</b>{#if reply.staff} <span class="zd-status-label zd-status-label-staff">{t()('Staff')}</span>{/if} · {when(reply.createdAt)}</p>
								<div class="zd-comment-body">{reply.content}</div>
								{#if reply.canDelete}
									<form method="POST" action="?/deleteReply" use:enhance class="zd-comment-actions"><input type="hidden" name="reply_id" value={reply.id} /><button class="zd-link-button zd-danger">{t()('Delete')}</button></form>
								{/if}
							</div>
						</li>
					{/each}
				</ul>

				{#if ticket.can.reply}
					<form method="POST" action="?/reply" use:enhance class="zd-form" style="margin-top: 25px">
						<div class="zd-form-field">
							<label for="reply-content">{t()('Add to conversation')}</label>
							<textarea id="reply-content" name="content" rows="5" minlength="10" maxlength="10000" required></textarea>
						</div>
						<button type="submit">{t()('Submit')}</button>
					</form>
				{:else if !ticket.open}
					<p class="zd-empty">{t()('This ticket is closed.')} <a href="/help-center/tickets/create">{t()('Submit a request')}</a></p>
				{/if}
			</section>

			<aside class="zd-request-sidebar">
				<dl>
					<dt>{t()('Requester')}</dt><dd>{ticket.author.username ?? '?'}</dd>
					<dt>{t()('Created')}</dt><dd>{when(ticket.createdAt)}</dd>
					<dt>{t()('Id')}</dt><dd>#{ticket.id}</dd>
					<dt>{t()('Status')}</dt><dd><span class={['zd-status-label', ticket.open && 'zd-status-label-open']}>{ticket.open ? t()('Open') : t()('Closed')}</span></dd>
					{#if ticket.category}<dt>{t()('Category')}</dt><dd>{ticket.category}</dd>{/if}
				</dl>
			</aside>
		</div>
	</div>
{:else}
	<Fallback {data} {form} />
{/if}
