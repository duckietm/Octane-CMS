<script lang="ts">
	import { enhance } from '$app/forms';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { CHANGE_TYPES } from '#lib/changelog.ts';
	import type { ActionData, PageData } from './$types';

	/** One release: version, title, summary, area, status, date, published, and its changes in order. */
	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();

	const errors = $derived<Record<string, string>>(form && 'errors' in form ? (form.errors as Record<string, string>) : {});
	type Release = PageData['release'];
	const source = $derived<Release>(form && 'values' in form && form.values ? (form.values as Release) : data.release);

	// The changes, kept here so they can be added, moved and removed before saving.
	let entries = $state<{ key: number; type: string; title: string; body: string }[]>([]);
	let next = 0;
	$effect(() => {
		entries = source.entries.map((entry) => ({ ...entry, key: next++ }));
	});

	const add = () => (entries = [...entries, { key: next++, type: 'feature', title: '', body: '' }]);
	const remove = (index: number) => (entries = entries.filter((_, at) => at !== index));
	const move = (index: number, by: number) => {
		const target = index + by;
		if (target < 0 || target >= entries.length) return;
		const copy = [...entries];
		[copy[index], copy[target]] = [copy[target], copy[index]];
		entries = copy;
	};
	const keep = () => async ({ update }: { update: (options?: { reset?: boolean }) => Promise<void> }) => update({ reset: false });
</script>

<PageHead title={source.id === null ? t()('New release') : `${t()('Release')} ${source.version}`} subtitle={t()('What changed in this version. Players see it on /changelog once it is published.')}>
	{#snippet actions()}<a href="/housekeeping/community/changelog" class="hk-btn"><Icon name="back" />{t()('Changelog')}</a>{/snippet}
</PageHead>

<Flash success={data.saved ? t()('The release was saved.') : null} error={Object.keys(errors).length ? t()('Some values were not saved; see below.') : null} />

<form method="POST" {@attach enhance(keep)}>
	<Panel title={t()('Release')}>
		<div class="hk-form-grid">
			<div class="grid gap-4 sm:grid-cols-3">
				<label class="hk-field">
					<span class="hk-label">{t()('Version')}</span>
					<input name="version" value={source.version} required maxlength="40" placeholder="v1.4.0" class="hk-input hk-mono" />
					{#if errors.version}<span class="hk-error">{errors.version}</span>{/if}
				</label>
				<label class="hk-field">
					<span class="hk-label">{t()('Date')}</span>
					<input type="date" name="released_on" value={source.released_on} required class="hk-input" />
					{#if errors.released_on}<span class="hk-error">{errors.released_on}</span>{/if}
				</label>
				<label class="hk-field">
					<span class="hk-label">{t()('Status')}</span>
					<input name="status" value={source.status} list="changelog-statuses" maxlength="30" class="hk-input" />
					<datalist id="changelog-statuses">{#each data.statuses as status (status)}<option value={status}></option>{/each}</datalist>
					{#if errors.status}<span class="hk-error">{errors.status}</span>{/if}
				</label>
			</div>
			<label class="hk-field">
				<span class="hk-label">{t()('Title')}</span>
				<input name="title" value={source.title} required maxlength="150" placeholder={t()('Seasonal Design Scheduler')} class="hk-input" />
				{#if errors.title}<span class="hk-error">{errors.title}</span>{/if}
			</label>
			<label class="hk-field">
				<span class="hk-label">{t()('Area')}</span>
				<input name="area" value={source.area} list="changelog-areas" maxlength="60" class="hk-input" />
				<datalist id="changelog-areas">{#each data.areas as area (area)}<option value={area}></option>{/each}</datalist>
				<span class="hk-help">{t()('The part of the website it is about (Shop, Housekeeping, Community...): players can filter on it.')}</span>
				{#if errors.area}<span class="hk-error">{errors.area}</span>{/if}
			</label>
			<label class="hk-field">
				<span class="hk-label">{t()('Summary')}</span>
				<textarea name="summary" rows="3" maxlength="1000" class="hk-input">{source.summary}</textarea>
				{#if errors.summary}<span class="hk-error">{errors.summary}</span>{/if}
			</label>
			<label class="hk-check-row"><input type="checkbox" name="published" checked={source.published} class="hk-check" /> {t()('Published (shown on /changelog)')}</label>
		</div>
	</Panel>

	<Panel title={t()('Changes')} subtitle={t()('Every change with its type, a title and an optional description; in the order shown here.')}>
		{#snippet actions()}<button type="button" class="hk-btn hk-btn-sm" onclick={add}>+ {t()('Add a change')}</button>{/snippet}
		{#if errors.entries}<p class="hk-error mb-3">{errors.entries}</p>{/if}
		<div class="hk-changes">
			{#each entries as entry, index (entry.key)}
				<div class="hk-change" data-kind={CHANGE_TYPES[entry.type]?.class ?? ''}>
					<span class="hk-change__number">{index + 1}</span>
					<div class="hk-change__fields">
						<div class="hk-change__line">
							<select name="entry_type" bind:value={entry.type} class="hk-input hk-change__type" aria-label={t()('Type')}>
								{#each data.types as type (type)}<option value={type}>{CHANGE_TYPES[type].icon} {t()(CHANGE_TYPES[type].label)}</option>{/each}
								<!-- A type that is not offered (an imported release): kept as it is. -->
								{#if !data.types.includes(entry.type)}<option value={entry.type}>• {entry.type}</option>{/if}
							</select>
							<input name="entry_title" bind:value={entry.title} maxlength="150" placeholder={t()('What changed')} class="hk-input" aria-label={t()('Title')} />
						</div>
						<textarea name="entry_body" bind:value={entry.body} rows="2" maxlength="2000" placeholder={t()('Description (optional)')} class="hk-input" aria-label={t()('Description')}></textarea>
					</div>
					<div class="hk-change__tools">
						<button type="button" class="hk-btn hk-btn-ghost hk-btn-sm" onclick={() => move(index, -1)} disabled={index === 0} aria-label={t()('Move up')}>↑</button>
						<button type="button" class="hk-btn hk-btn-ghost hk-btn-sm" onclick={() => move(index, 1)} disabled={index === entries.length - 1} aria-label={t()('Move down')}>↓</button>
						<button type="button" class="hk-btn hk-btn-ghost hk-btn-sm hk-danger-text" onclick={() => remove(index)} aria-label={t()('Remove')}>✕</button>
					</div>
				</div>
			{:else}
				<p class="hk-help">{t()('No changes yet.')}</p>
			{/each}
		</div>
		<p class="hk-help mt-3">{t()('The types are the usual release-note kinds (as on GitHub): Breaking change, Added, Feature, Improved, Changed, Performance, Fixed, Security, Deprecated, Removed, Design, Accessibility, Documentation and Dependencies.')}</p>
		{#snippet footer()}
			<a href="/housekeeping/community/changelog" class="hk-btn">{t()('Cancel')}</a>
			<button class="hk-btn hk-btn-primary">{t()('Save release')}</button>
		{/snippet}
	</Panel>
</form>

<style>
	.hk-changes {
		display: grid;
		gap: 10px;
	}

	.hk-change {
		display: grid;
		grid-template-columns: 28px minmax(0, 1fr) auto;
		gap: 10px;
		align-items: start;
		padding: 12px;
		border: 1px solid var(--hk-border, #e2e8f0);
		border-radius: 12px;
	}

	.hk-change__number {
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border-radius: 8px;
		background: var(--hk-border, #e2e8f0);
		font-size: 12px;
		font-weight: 700;
	}

	.hk-change__fields {
		display: grid;
		gap: 8px;
	}

	/* An optional description: two lines to start with (the housekeeping's textareas are taller by default). */
	.hk-change__fields textarea.hk-input {
		min-height: 64px;
	}

	.hk-change__line {
		display: grid;
		grid-template-columns: 170px minmax(0, 1fr);
		gap: 8px;
	}

	.hk-change__tools {
		display: flex;
		gap: 4px;
	}

	@media (max-width: 700px) {
		.hk-change {
			grid-template-columns: 1fr;
		}

		.hk-change__line {
			grid-template-columns: 1fr;
		}
	}
</style>
