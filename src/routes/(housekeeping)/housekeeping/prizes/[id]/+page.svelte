<script lang="ts">
	import { enhance } from '$app/forms';
	import Empty from '#lib/housekeeping/Empty.svelte';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	/** One event's prizes per finishing position, and its winners with what reached them. */
	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
	const currencyName = (type: number) => data.currencies.find((c) => c.type === type)?.name ?? `#${type}`;
	type Part = { kind: 'currency'; type: number; amount: number } | { kind: 'badge'; code: string };
	const describe = (parts: Part[]) => parts.map((p) => (p.kind === 'badge' ? `${t()('Badge')} ${p.code}` : `${p.amount.toLocaleString()} ${t()(currencyName(p.type))}`)).join(', ');

	// How many positions the form shows: the ones with a prize, at least one, plus any staff add.
	let added = $state(0);
	const shown = $derived(Math.min(data.maxPositions, Math.max(1, ...data.prizes.map((p) => p.position)) + added));
	const partsAt = (position: number): (Part | null)[] => {
		const parts: (Part | null)[] = [...(data.prizes.find((p) => p.position === position)?.parts ?? [])];
		while (parts.length < data.maxParts) parts.push(null);
		return parts;
	};
	const prized = $derived(data.prizes.map((p) => p.position).filter((position) => !data.winners.some((w) => w.position === position)));
	const keep = () => async ({ update }: { update: (options?: { reset?: boolean }) => Promise<void> }) => update({ reset: false });
</script>

<PageHead title={data.event.title} subtitle={t()('Prizes and winners')}>
	{#snippet actions()}<a href="/housekeeping/prizes" class="hk-btn"><Icon name="back" />{t()('Event prizes')}</a><a href={`/housekeeping/community/events/${data.event.id}`} class="hk-btn">{t()('Edit the event')}</a>{/snippet}
</PageHead>

<Flash success={form && 'success' in form ? form.success : null} error={form && 'error' in form ? form.error : null} />

<div class="grid grid-cols-1 gap-5 xl:grid-cols-2 xl:items-start">
	<Panel title={t()('Prizes')} subtitle={t()('Up to five parts per position: an amount of any hotel currency, or a badge. Changing them later does not change what winners already got.')}>
		<form method="POST" action="?/save" {@attach enhance(keep)} class="flex flex-col gap-4">
			{#each Array.from({ length: shown }, (_, i) => i + 1) as position (position)}
				<fieldset class="hk-card p-3">
					<legend class="px-1 font-semibold">{t()('Position :n', { n: position })}</legend>
					<div class="flex flex-col gap-2">
						{#each partsAt(position) as part, n (n)}
							<div class="flex gap-2">
								<select name={`p${position}_${n + 1}_kind`} class="hk-input w-40" aria-label={t()('Kind')}>
									<option value="">–</option>
									{#each data.currencies as currency (currency.type)}<option value={currency.type} selected={part?.kind === 'currency' && part.type === currency.type}>{t()(currency.name)}</option>{/each}
									<option value="badge" selected={part?.kind === 'badge'}>{t()('Badge')}</option>
								</select>
								<input name={`p${position}_${n + 1}_value`} value={part ? (part.kind === 'badge' ? part.code : part.amount) : ''} class="hk-input grow" aria-label={t()('Amount or badge code')} placeholder={t()('Amount or badge code')} />
							</div>
						{/each}
					</div>
				</fieldset>
			{/each}
			<div class="flex gap-2">
				{#if shown < data.maxPositions}<button type="button" class="hk-btn" onclick={() => (added += 1)}><Icon name="plus" />{t()('Add a position')}</button>{/if}
				<button class="hk-btn hk-btn-primary ml-auto">{t()('Save the prizes')}</button>
			</div>
		</form>
	</Panel>

	<Panel title={t()('Winners')} subtitle={t()('Naming a winner hands them the prize at once: through the emulator, or in the database when they are offline.')}>
		{#if prized.length > 0}
			<form method="POST" action="?/award" {@attach enhance()} class="mb-4 flex flex-wrap items-end gap-2">
				<label class="hk-field"><span class="hk-label">{t()('Position')}</span>
					<select name="position" class="hk-input w-32">{#each prized as position (position)}<option value={position}>{position}</option>{/each}</select>
				</label>
				<label class="hk-field grow"><span class="hk-label">{t()('Winner (player name)')}</span><input name="username" required maxlength="50" class="hk-input" /></label>
				<button class="hk-btn hk-btn-primary">{t()('Hand over the prize')}</button>
			</form>
		{:else if data.prizes.length === 0}
			<p class="hk-muted mb-4 text-sm">{t()('Set the prizes first.')}</p>
		{/if}
		{#if data.winners.length === 0}
			<Empty text={t()('No winners yet.')} />
		{:else}
			<ul class="flex flex-col gap-3">
				{#each data.winners as winner (winner.id)}
					<li class="hk-card p-3">
						<div class="flex flex-wrap items-center gap-2">
							<strong>{winner.position}.</strong>
							<a href={`/housekeeping/users/${winner.user.id}`}>{winner.user.name ?? `#${winner.user.id}`}</a>
							<span class="hk-muted text-xs">{t()('by :name', { name: winner.by ?? '–' })} · {new Date(winner.at).toLocaleString()}</span>
							<form method="POST" action="?/remove" {@attach enhance(({ cancel }) => { if (!confirm(t()('Take this winner off the list? What they were given stays theirs.'))) cancel(); })} class="ml-auto">
								<input type="hidden" name="winner" value={winner.id} /><button class="hk-btn hk-btn-ghost hk-btn-sm">{t()('Remove')}</button>
							</form>
						</div>
						<div class="mt-1 text-sm">{describe(winner.prize)}</div>
						{#if winner.missed.length > 0}
							<div class="hk-alert hk-alert-danger mt-2 flex items-center gap-2">
								<span class="grow">{t()('Not handed over yet: :parts', { parts: describe(winner.missed) })}</span>
								<form method="POST" action="?/retry" {@attach enhance()}><input type="hidden" name="winner" value={winner.id} /><button class="hk-btn hk-btn-sm">{t()('Try again')}</button></form>
							</div>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
	</Panel>
</div>
