<script lang="ts">
	import { enhance } from '$app/forms';
	import { formatDay } from '#lib/datetime.ts';
	import ContentCard from '#theme/components/ContentCard.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { PollData, PollForm } from '#lib/theme.ts';

	/**
	 * One poll: answer it while it is open, or see where the votes went. Results show once the player voted, when the
	 * poll is closed, or always when staff switched them on.
	 */
	let { data, form }: { data: PollData; form: PollForm } = $props();
	const t = useTranslator();
	const poll = $derived(data.poll);
	let sending = $state(false);

	const share = (votes: number, total: number) => (total ? Math.round((votes / total) * 100) : 0);
	const day = (iso: string) => formatDay(new Date(iso), data.locale);
	/** A "one|many" text (Octane's plural keys), with :n filled in. */
	const counted = (key: string, n: number) => {
		const [one, many] = t()(key).split('|');
		return (n === 1 ? one! : (many ?? one!)).replace(':n', String(n));
	};
</script>

<svelte:head><title>{poll.title} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12 flex flex-col gap-4">
	<a href="/community/polls" class="text-sm font-semibold opacity-80 hover:underline hover:opacity-100">&larr; {t()('Polls')}</a>

	<ContentCard icon="hotel-icon" title={poll.title} subtitle={counted(':n player voted|:n players voted', poll.voters)}>
		<div class="flex flex-col gap-4 dark:text-gray-200">
			{#if poll.description}<p class="whitespace-pre-line">{poll.description}</p>{/if}
			{#if poll.phase === 'upcoming' && poll.startsAt}
				<p class="text-sm font-semibold">{t()('This poll opens on :date.', { date: day(poll.startsAt) })}</p>
			{:else if poll.endsAt && poll.phase === 'open'}
				<p class="text-sm opacity-70">{t()('Ends :date', { date: day(poll.endsAt) })}</p>
			{/if}

			{#if form && 'error' in form}<p class="rounded bg-red-100 p-2 text-sm text-red-800 dark:bg-red-900/40 dark:text-red-200" role="alert">{form.error}</p>{/if}
			{#if form && 'success' in form}<p class="rounded bg-green-100 p-2 text-sm text-green-800 dark:bg-green-900/40 dark:text-green-200" role="status">{form.success}</p>{/if}

			{#if poll.canVote}
				<form method="POST" class="flex flex-col gap-5" {@attach enhance(() => { sending = true; return async ({ update }) => { sending = false; await update(); }; })}>
					{#each poll.questions as q (q.id)}
						<fieldset class="flex flex-col gap-2">
							<legend class="mb-1 font-semibold">{q.question}</legend>
							{#if q.type === 'text'}
								<input name={`q${q.id}`} required maxlength="500" placeholder={t()('Your answer...')} class="rounded border border-gray-300 bg-white p-2 text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100" />
							{:else}
								{#each q.options as option (option)}
									<label class="flex cursor-pointer items-center gap-3 rounded bg-black/5 px-3 py-2 text-sm hover:bg-black/10 dark:bg-white/5 dark:hover:bg-white/10">
										<input type={q.type === 'multiple' ? 'checkbox' : 'radio'} name={`q${q.id}`} value={option} required={q.type === 'single'} />
										{option}
									</label>
								{/each}
							{/if}
						</fieldset>
					{/each}
					<button disabled={sending} class="self-start rounded bg-[var(--atom-accent,#eeb425)] px-4 py-2 font-semibold text-white hover:bg-[var(--atom-accent-dark,#d49f1c)] disabled:opacity-60">{t()('Vote')}</button>
				</form>
			{:else}
				{#if poll.voted}
					<p class="text-sm font-semibold">{t()('You have voted. Thank you!')}</p>
				{:else if poll.phase === 'open' && !data.user}
					<p class="text-sm font-semibold">{t()('Log in to vote.')}</p>
				{:else if poll.phase === 'closed'}
					<p class="text-sm font-semibold">{t()('This poll is closed.')}</p>
				{/if}
				{#each poll.questions as q (q.id)}
					<section class="flex flex-col gap-2">
						<h3 class="font-semibold">{q.question}</h3>
						{#if !q.results}
							<p class="text-sm opacity-70">{t()('The results show once you have voted.')}</p>
						{:else if q.type === 'text'}
							<p class="text-sm opacity-70">{counted(':n written answer|:n written answers', q.results.total)}</p>
						{:else}
							{#each q.options as option, i (option)}
								{const votes = $derived(q.results.counts[i] ?? 0)}
								<div class="relative overflow-hidden rounded bg-black/5 px-3 py-2 text-sm dark:bg-white/5">
									<span class="absolute inset-y-0 left-0 bg-[var(--atom-accent,#eeb425)] opacity-30" style="width: {share(votes, q.results.total)}%"></span>
									<span class="relative flex justify-between gap-2"><span>{option}</span><span class="font-semibold tabular-nums">{votes} · {share(votes, q.results.total)}%</span></span>
								</div>
							{/each}
						{/if}
					</section>
				{/each}
			{/if}
		</div>
	</ContentCard>
</div>
