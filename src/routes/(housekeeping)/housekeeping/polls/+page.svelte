<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import Empty from '#lib/housekeeping/Empty.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { PageData } from './$types';

	/** Housekeeping → Polls: every poll, each opening to its editor and results. */
	let { data }: { data: PageData } = $props();
	const t = useTranslator();
	/** A "one|many" text, with :n filled in. */
	const counted = (key: string, n: number) => {
		const [one, many] = t()(key).split('|');
		return (n === 1 ? one! : (many ?? one!)).replace(':n', String(n));
	};
	const BADGE: Record<string, string> = { draft: 'hk-badge', active: 'hk-badge hk-badge-green', closed: 'hk-badge hk-badge-blue' };
	const STATE: Record<string, string> = { draft: 'Draft', active: 'Open', closed: 'Closed' };
	const when = (iso: string | null) => (iso ? formatDateTime(new Date(iso), data.locale) : '-');
</script>

<PageHead title={t()('Polls')} subtitle={t()('Write polls, open and close them, and read what players answered.')}>
	{#snippet actions()}<a href="/housekeeping/polls/new" class="hk-btn hk-btn-primary">{t()('New poll')}</a>{/snippet}
</PageHead>

<Panel title={t()('Polls')} flush>
	{#if data.polls.length === 0}
		<Empty text={t()('No polls yet.')} />
	{:else}
		<div class="hk-table-wrap">
			<table class="hk-table">
				<thead><tr><th>{t()('Poll')}</th><th>{t()('State')}</th><th>{t()('Opens')}</th><th>{t()('Closes')}</th><th class="text-right">{t()('Voters')}</th></tr></thead>
				<tbody>
					{#each data.polls as poll (poll.id)}
						<tr>
							<td><a href={`/housekeeping/polls/${poll.id}`} class="hk-row-link font-semibold">{poll.title}</a><div class="hk-muted text-xs">{counted(':n question|:n questions', poll.questions)}</div></td>
							<td><span class={BADGE[poll.status] ?? 'hk-badge'}>{t()(STATE[poll.status] ?? poll.status)}</span></td>
							<td class="whitespace-nowrap">{when(poll.startsAt)}</td>
							<td class="whitespace-nowrap">{when(poll.endsAt)}</td>
							<td class="text-right tabular-nums">{poll.voters}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</Panel>
