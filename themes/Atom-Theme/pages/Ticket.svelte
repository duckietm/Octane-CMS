<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import { enhance } from '$app/forms';
	import PrimaryButton from '#theme/components/form/PrimaryButton.svelte';
	import Notice from '#theme/components/Notice.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { TicketData, TicketForm } from '#lib/theme.ts';

	let { data, form }: { data: TicketData; form: TicketForm } = $props();
	const t = useTranslator();
	const ticket = $derived(data.ticket);
	const when = (iso: string | null) => (iso ? formatDateTime(new Date(iso), data.locale) : '');
</script>

<svelte:head><title>{ticket.title} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12 space-y-4">
	<Notice success={(form && 'success' in form ? form.success : null) ?? (data.notice ? t()(data.notice) : null)} error={form && 'error' in form ? form.error : null} />

	<article class="min-w-0 rounded-lg bg-white p-5 shadow-sm [overflow-wrap:anywhere] dark:bg-gray-800 dark:text-gray-200">
		<div class="mb-3 flex flex-wrap items-center gap-2">
			<span class={['rounded px-2 text-sm text-white', ticket.open ? 'bg-green-600' : 'bg-gray-500']}>{ticket.open ? t()('Open') : t()('Closed')}</span>
			<h1 class="min-w-0 text-xl font-semibold">{ticket.title}</h1>
			<span class="ml-auto text-sm text-gray-500">{ticket.category ?? ''} · {ticket.author.username ?? '?'} · {when(ticket.createdAt)}</span>
		</div>
		<p class="min-w-0 whitespace-pre-line [overflow-wrap:anywhere]">{ticket.content}</p>
		<div class="mt-4 flex flex-wrap gap-2 text-sm">
			{#if ticket.can.edit}<a href={`/help-center/tickets/${ticket.id}/edit`} class="rounded border px-3 py-1 dark:border-gray-600">{t()('Edit')}</a>{/if}
			{#if ticket.can.toggle}<form method="POST" action="?/toggle" {@attach enhance()}><button class="rounded border px-3 py-1 dark:border-gray-600">{ticket.open ? t()('Close ticket') : t()('Reopen ticket')}</button></form>{/if}
			{#if ticket.can.delete}<form method="POST" action="?/delete" {@attach enhance(({ cancel }) => { if (!confirm(t()('Delete this ticket?'))) cancel(); })}><button class="rounded border border-red-500 px-3 py-1 text-red-600">{t()('Delete')}</button></form>{/if}
		</div>
	</article>

	{#each ticket.replies as reply (reply.id)}
		<div class={['flex gap-3 rounded-lg p-4 shadow-sm dark:text-gray-200', reply.staff ? 'bg-yellow-50 dark:bg-gray-700' : 'bg-white dark:bg-gray-800']}>
			<img src={`${data.site.avatarImager}${reply.author.look ?? ''}&headonly=1&direction=2&head_direction=3`} alt="" class="h-12 w-12" />
			<div class="min-w-0 flex-1">
				<p class="text-sm"><span class="font-semibold">{reply.author.username ?? '?'}</span>{#if reply.staff} <span class="rounded bg-[var(--atom-accent,#eeb425)] px-1 text-xs text-white">{t()('Staff')}</span>{/if} <span class="text-gray-500">{when(reply.createdAt)}</span></p>
				<p class="min-w-0 whitespace-pre-line [overflow-wrap:anywhere]">{reply.content}</p>
			</div>
			{#if reply.canDelete}
				<form method="POST" action="?/deleteReply" {@attach enhance()}><input type="hidden" name="reply_id" value={reply.id} /><button class="text-sm text-red-600 hover:underline">{t()('Delete')}</button></form>
			{/if}
		</div>
	{/each}

	{#if ticket.can.reply}
		<form method="POST" action="?/reply" {@attach enhance()} class="flex flex-col gap-2 rounded-lg bg-white p-5 shadow-sm dark:bg-gray-800 dark:text-gray-200">
			<label for="content" class="font-semibold">{t()('Reply')}</label>
			<textarea id="content" name="content" rows="5" minlength="10" maxlength="10000" required class="rounded border-4 border-gray-200 dark:border-gray-700 dark:bg-gray-900"></textarea>
			<PrimaryButton>{t()('Send reply')}</PrimaryButton>
		</form>
	{:else if !ticket.open}
		<p class="text-center text-sm text-gray-500">{t()('This ticket is closed.')}</p>
	{/if}
</div>
