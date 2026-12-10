<script lang="ts">
	import { formatDay } from '#lib/datetime.ts';
	import ContentCard from '#theme/components/ContentCard.svelte';
	import Notice from '#theme/components/Notice.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { HelpRequestsData } from '#lib/theme.ts';

	/** My requests: the signed-in player's tickets. */
	let { data }: { data: HelpRequestsData } = $props();
	const t = useTranslator();
</script>

<svelte:head><title>{t()('My requests')} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12 space-y-4">
	<Notice success={data.deleted ? t()('The ticket has been deleted!') : null} />
	<ContentCard icon="chat-icon" title={t()('My requests')} subtitle={t()('Ask the staff for help')}>
		<div class="flex flex-wrap gap-3 text-sm font-semibold">
			<a href="/help-center/tickets/create" class="rounded bg-[var(--atom-accent,#eeb425)] px-4 py-2 text-white hover:bg-[var(--atom-accent-dark,#d49f1c)]">{t()('Submit a request')}</a>
			{#if data.manage}<a href="/help-center/tickets/all" class="self-center hover:underline dark:text-gray-200">{t()('Open tickets')} &raquo;</a>{/if}
		</div>
		<table class="w-full text-left text-sm dark:text-gray-200">
			<thead class="text-gray-500"><tr><th class="py-2">{t()('Subject')}</th><th>{t()('Category')}</th><th>{t()('Created')}</th><th>{t()('Status')}</th></tr></thead>
			<tbody>
				{#each data.tickets as ticket (ticket.id)}
					<tr class="border-t dark:border-gray-700">
						<td class="py-2"><a href={`/help-center/tickets/${ticket.id}`} class="font-semibold hover:underline">{ticket.title}</a></td>
						<td>{ticket.category ?? ''}</td>
						<td>{ticket.createdAt ? formatDay(new Date(ticket.createdAt), data.locale) : ''}</td>
						<td>{ticket.open ? t()('Open') : t()('Closed')}</td>
					</tr>
				{:else}
					<tr><td colspan="4" class="py-2 text-gray-500">{t()('You have no tickets.')}</td></tr>
				{/each}
			</tbody>
		</table>
	</ContentCard>
</div>
