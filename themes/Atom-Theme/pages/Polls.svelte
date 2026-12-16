<script lang="ts">
	import { formatDay } from '#lib/datetime.ts';
	import ContentCard from '#theme/components/ContentCard.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { PollsData } from '#lib/theme.ts';

	/** Community → Polls: every poll that is not a draft, each opening to its questions or results. */
	let { data }: { data: PollsData } = $props();
	const t = useTranslator();
	const PHASE: Record<string, string> = { open: 'Open', upcoming: 'Soon', closed: 'Closed' };
	const TONE: Record<string, string> = {
		open: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-200',
		upcoming: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200',
		closed: 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300'
	};
	const day = (iso: string) => formatDay(new Date(iso), data.locale);
	/** A "one|many" text (Octane's plural keys), with :n filled in. */
	const counted = (key: string, n: number) => {
		const [one, many] = t()(key).split('|');
		return (n === 1 ? one! : (many ?? one!)).replace(':n', String(n));
	};
</script>

<svelte:head><title>{t()('Polls')} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12 flex flex-col gap-4">
	<ContentCard icon="hotel-icon" title={t()('Polls')} subtitle={t()('Share your opinion in the community polls')}>
		<ul class="flex flex-col gap-2">
			{#each data.polls as poll (poll.id)}
				<li>
					<a href={`/community/polls/${poll.id}`} class="flex flex-wrap items-center gap-3 rounded-lg border border-black/10 p-3 hover:bg-black/5 dark:border-white/10 dark:hover:bg-white/5">
						<span class="min-w-0 flex-1">
							<span class="block truncate font-semibold">{poll.title}</span>
							<span class="block text-xs opacity-70">
								{counted(':n question|:n questions', poll.questions)}
								{#if poll.phase === 'upcoming' && poll.startsAt} · {t()('Opens :date', { date: day(poll.startsAt) })}{:else if poll.endsAt} · {t()('Ends :date', { date: day(poll.endsAt) })}{/if}
							</span>
						</span>
						<span class={`rounded-full px-2 py-0.5 text-xs font-semibold ${TONE[poll.phase]}`}>{t()(PHASE[poll.phase] ?? poll.phase)}</span>
					</a>
				</li>
			{:else}
				<li class="opacity-70">{t()('No polls yet.')}</li>
			{/each}
		</ul>
	</ContentCard>
</div>
