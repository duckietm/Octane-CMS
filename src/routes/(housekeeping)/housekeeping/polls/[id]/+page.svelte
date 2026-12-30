<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { untrack } from 'svelte';
	import { formatDateTime } from '#lib/datetime.ts';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	/**
	 * One poll: its title, text, state and dates, and its questions (one choice, several choices or free text, the
	 * choices one per line). Once someone voted the questions are locked, and each shows its results. Dates are the
	 * staff member's local time, sent as instants.
	 */
	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
	/** A "one|many" text, with :n filled in. */
	const counted = (key: string, n: number) => {
		const [one, many] = t()(key).split('|');
		return (n === 1 ? one! : (many ?? one!)).replace(':n', String(n));
	};

	type QuestionType = 'single' | 'multiple' | 'text';
	interface Draft {
		question: string;
		type: QuestionType;
		options: string;
	}

	const pad = (n: number) => String(n).padStart(2, '0');
	/** An instant as a datetime-local field shows it, in this browser's time zone. */
	const local = (iso: string | null) => {
		if (!iso) return '';
		const d = new Date(iso);
		return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
	};

	// The form starts from the saved poll; a save reloads the page with it.
	const start = untrack(() => data.poll);
	let title = $state(start?.title ?? '');
	let description = $state(start?.description ?? '');
	let status = $state<string>(start?.status ?? 'draft');
	let showResults = $state(start?.showResults ?? true);
	let startsAt = $state(local(start?.startsAt ?? null));
	let endsAt = $state(local(start?.endsAt ?? null));
	let questions = $state<Draft[]>(start?.questions.map((q) => ({ question: q.question, type: q.type, options: q.options.join('\n') })) ?? [{ question: '', type: 'single', options: '' }]);
	const locked = $derived((data.poll?.voters ?? 0) > 0);

	const payload = $derived(
		JSON.stringify({
			title,
			description,
			status,
			showResults,
			startsAt: startsAt ? new Date(startsAt).toISOString() : null,
			endsAt: endsAt ? new Date(endsAt).toISOString() : null,
			questions: questions.map((q) => ({
				question: q.question,
				type: q.type,
				options: q.type === 'text' ? [] : q.options.split('\n').map((o) => o.trim()).filter(Boolean)
			}))
		})
	);

	const move = (i: number, by: number) => {
		const next = [...questions];
		const [q] = next.splice(i, 1);
		if (q) next.splice(i + by, 0, q);
		questions = next;
	};
	const share = (votes: number, results: number[]) => {
		const total = results.reduce((a, b) => a + b, 0);
		return total ? Math.round((votes / total) * 100) : 0;
	};
	const saved = $derived(page.url.searchParams.has('saved') && !form ? t()('Poll saved.') : null);
</script>

<PageHead title={data.poll ? data.poll.title : t()('New poll')} subtitle={data.poll ? counted(':n player voted|:n players voted', data.poll.voters) : t()('Write the poll, then open it.')}>
	{#snippet actions()}
		<a href="/housekeeping/polls" class="hk-btn">{t()('All polls')}</a>
		{#if data.poll}
			<form method="POST" action="?/delete" {@attach enhance(({ cancel }) => { if (!confirm(t()('Delete this poll and every vote in it? This cannot be undone.'))) cancel(); })}>
				<button class="hk-btn hk-btn-danger">{t()('Delete')}</button>
			</form>
		{/if}
	{/snippet}
</PageHead>

<Flash success={form && 'success' in form ? form.success : saved} error={form && 'error' in form ? form.error : null} />

<form method="POST" action="?/save" {@attach enhance(() => async ({ update }) => update({ reset: false }))} class="flex flex-col gap-5">
	<input type="hidden" name="poll" value={payload} />
	<Panel title={t()('Poll')}>
		<div class="hk-form-grid">
			<label class="hk-field"><span class="hk-label">{t()('Title')}</span><input bind:value={title} required maxlength="255" class="hk-input" /></label>
			<label class="hk-field"><span class="hk-label">{t()('Text')}</span><textarea bind:value={description} maxlength="5000" class="hk-input"></textarea></label>
			<label class="hk-field">
				<span class="hk-label">{t()('State')}</span>
				<select bind:value={status} class="hk-input">
					<option value="draft">{t()('Draft (not on the site)')}</option>
					<option value="active">{t()('Open')}</option>
					<option value="closed">{t()('Closed')}</option>
				</select>
			</label>
			<label class="hk-check-row"><input type="checkbox" bind:checked={showResults} />{t()('Show the results before voting')}</label>
			<label class="hk-field"><span class="hk-label">{t()('Opens')}</span><input type="datetime-local" bind:value={startsAt} class="hk-input" /></label>
			<label class="hk-field"><span class="hk-label">{t()('Closes')}</span><input type="datetime-local" bind:value={endsAt} class="hk-input" /></label>
			<p class="hk-help">{t()('Optional, in your local time. An open poll takes votes only between them.')}</p>
		</div>
	</Panel>

	{#if locked}
		<div class="hk-alert hk-alert-info"><span>{t()('Someone has voted: the questions stay as they are, so no vote is counted under a question it was not given for. Title, text, state and dates still change.')}</span></div>
	{/if}

	{#each questions as q, i (i)}
		{const result = $derived(data.poll?.questions[i])}
		<Panel title={t()('Question :n', { n: i + 1 })}>
			{#snippet actions()}
				{#if !locked}
					<button type="button" class="hk-btn hk-btn-sm" disabled={i === 0} onclick={() => move(i, -1)} aria-label={t()('Move up')}>↑</button>
					<button type="button" class="hk-btn hk-btn-sm" disabled={i === questions.length - 1} onclick={() => move(i, 1)} aria-label={t()('Move down')}>↓</button>
					<button type="button" class="hk-btn hk-btn-sm hk-btn-ghost" disabled={questions.length === 1} onclick={() => (questions = questions.filter((_, j) => j !== i))}>{t()('Remove')}</button>
				{/if}
			{/snippet}
			<fieldset disabled={locked} class="hk-form-grid">
				<label class="hk-field"><span class="hk-label">{t()('Question')}</span><input bind:value={q.question} required maxlength="500" class="hk-input" /></label>
				<label class="hk-field">
					<span class="hk-label">{t()('Kind of answer')}</span>
					<select bind:value={q.type} class="hk-input">
						<option value="single">{t()('One choice')}</option>
						<option value="multiple">{t()('Several choices')}</option>
						<option value="text">{t()('Free text')}</option>
					</select>
				</label>
				{#if q.type !== 'text'}
					<label class="hk-field"><span class="hk-label">{t()('Choices, one per line')}</span><textarea bind:value={q.options} class="hk-input"></textarea></label>
				{/if}
			</fieldset>
			{#if result && result.answers > 0}
				<div class="mt-4 flex flex-col gap-2 border-t pt-3" style="border-color: var(--hk-border)">
					{#if result.type === 'text'}
						<p class="hk-muted text-sm">{counted(':n written answer|:n written answers', result.answers)}{#if result.answers > result.written.length} · {t()('the newest :n shown', { n: result.written.length })}{/if}</p>
						<ul class="hk-feed max-h-96 overflow-y-auto">
							{#each result.written as answer, w (w)}
								<li class="flex-col items-start">
									<span class="hk-muted text-xs">{#if answer.username}<a href={`/housekeeping/users/${answer.userId}`}>{answer.username}</a>{:else}#{answer.userId}{/if} · {formatDateTime(new Date(answer.at), data.locale)}</span>
									<span class="whitespace-pre-wrap">{answer.answer}</span>
								</li>
							{/each}
						</ul>
					{:else}
						{#each result.options as option, o (option)}
							{const votes = $derived(result.results[o] ?? 0)}
							<div class="flex items-center gap-3 text-sm">
								<span class="w-40 truncate" title={option}>{option}</span>
								<span class="h-2 flex-1 overflow-hidden rounded-full" style="background: var(--hk-surface-2)"><span class="block h-full rounded-full" style="width: {share(votes, result.results)}%; background: var(--hk-accent)"></span></span>
								<span class="hk-muted w-16 text-right tabular-nums">{votes} · {share(votes, result.results)}%</span>
							</div>
						{/each}
					{/if}
				</div>
			{/if}
		</Panel>
	{/each}

	<div class="flex flex-wrap justify-between gap-2">
		{#if !locked}
			<button type="button" class="hk-btn" disabled={questions.length >= 30} onclick={() => (questions = [...questions, { question: '', type: 'single', options: '' }])}>{t()('Add a question')}</button>
		{:else}<span></span>{/if}
		<button class="hk-btn hk-btn-primary">{t()('Save')}</button>
	</div>
</form>
