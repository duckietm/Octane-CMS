<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import { enhance } from '$app/forms';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { fillIn, insertReply } from '#lib/housekeeping/cannedReplies.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
	const ticket = $derived(data.ticket);
	const when = (iso: string | null) => (iso ? formatDateTime(new Date(iso), data.locale) : '');
	/** The reply being written; a canned reply goes in it (with the player's name), or below what is already there. */
	let answer = $state('');
	$effect.pre(() => {
		if (form && 'content' in form) answer = String(form.content ?? '');
	});
	const useCanned = (event: Event & { currentTarget: HTMLSelectElement }) => {
		const reply = data.cannedReplies.find((each) => each.id === event.currentTarget.value);
		if (reply) answer = insertReply(answer, fillIn(reply.text, ticket.author.username));
		event.currentTarget.value = '';
	};
	const head = (look: string | null) => `${data.site.avatarImager}${look ?? ''}&headonly=1&direction=2&head_direction=2`;
</script>

<PageHead title={ticket.title} subtitle={`#${ticket.id} · ${ticket.category ?? t()('No category')} · ${when(ticket.createdAt)}`}>
	{#snippet actions()}
		<a href="/housekeeping/tickets" class="hk-btn"><Icon name="back" />{t()('Help tickets')}</a>
		<form method="POST" action="?/toggle" {@attach enhance()}><button class="hk-btn">{ticket.open ? t()('Close ticket') : t()('Reopen ticket')}</button></form>
		{#if ticket.can.delete}
			<form method="POST" action="?/delete" {@attach enhance(({ cancel }) => { if (!confirm(t()('Delete this ticket and its replies?'))) cancel(); })}><button class="hk-btn hk-btn-ghost hk-danger-text">{t()('Delete')}</button></form>
		{/if}
	{/snippet}
</PageHead>
<Flash success={form && 'success' in form ? form.success : null} error={form && 'error' in form ? form.error : null} />

<div class="hk-thread">
	<article class="hk-message">
		<img src={head(ticket.author.look)} alt="" />
		<div class="hk-message-body">
			<div class="hk-message-head"><strong>{ticket.author.username ?? '?'}</strong> <span class="hk-badge">{t()('Player')}</span> <span class="hk-muted">{when(ticket.createdAt)}</span></div>
			<p class="whitespace-pre-line">{ticket.content}</p>
		</div>
	</article>
	{#each ticket.replies as reply (reply.id)}
		<article class={['hk-message', reply.staff && 'is-staff']}>
			<img src={head(reply.author.look)} alt="" />
			<div class="hk-message-body">
				<div class="hk-message-head">
					<strong>{reply.author.username ?? '?'}</strong>
					<span class={['hk-badge', reply.staff ? 'hk-badge-blue' : '']}>{reply.staff ? t()('Staff') : t()('Player')}</span>
					<span class="hk-muted">{when(reply.createdAt)}</span>
					{#if reply.canDelete}
						<form method="POST" action="?/deleteReply" {@attach enhance(({ cancel }) => { if (!confirm(t()('Delete this reply?'))) cancel(); })} class="ml-auto">
							<input type="hidden" name="reply_id" value={reply.id} /><button class="hk-btn hk-btn-ghost hk-btn-sm hk-danger-text">{t()('Delete')}</button>
						</form>
					{/if}
				</div>
				<p class="whitespace-pre-line">{reply.content}</p>
			</div>
		</article>
	{/each}
</div>

{#if ticket.open}
	<form method="POST" action="?/reply" {@attach enhance(() => async ({ result, update }) => { await update(); if (result.type === 'success') answer = ''; })}>
		<Panel title={t()('Reply')}>
			{#snippet actions()}
				{#if data.cannedReplies.length > 0}
					<select class="hk-input w-auto max-w-56 py-1 text-sm" aria-label={t()('Insert a canned reply')} onchange={useCanned}>
						<option value="">{t()('Insert a canned reply')}</option>
						{#each data.cannedReplies as reply (reply.id)}<option value={reply.id}>{reply.title}</option>{/each}
					</select>
				{/if}
				<a href="/housekeeping/tickets/replies" class="hk-btn hk-btn-ghost hk-btn-sm">{t()('Canned replies')}</a>
			{/snippet}
			<textarea name="content" rows="5" minlength="10" maxlength="10000" required class="hk-input" placeholder={t()('Write your answer to the player')} bind:value={answer}></textarea>
			{#snippet footer()}
				<label class="hk-check-row mr-auto"><input type="checkbox" name="close" class="hk-check" />{t()('Close the ticket after this reply')}</label>
				<button class="hk-btn hk-btn-primary">{t()('Send reply')}</button>
			{/snippet}
		</Panel>
	</form>
{:else}
	<div class="hk-alert hk-alert-info"><Icon name="info" /><span>{t()('This ticket is closed; reopen it to reply.')}</span></div>
{/if}
