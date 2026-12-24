<script lang="ts">
	import { imageError } from '#lib/imageError.ts';
	import { enhance } from '$app/forms';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
	const label = (category: string) => category.replace('_', ' ').replace(/^./, (c) => c.toUpperCase());

	type Row = { level: number; reward_amount: number; reward_type: number; points: number; progress_needed: number; title: string };
	let rows = $state<Row[]>([]);
	$effect(() => {
		rows = data.levels.map((level) => ({ ...level }));
	});
	const known = $derived(new Set(data.rewardTypes.map((type) => type.value)));

	const addLevel = () => {
		const last = rows.at(-1);
		rows.push({ level: rows.length + 1, reward_amount: last?.reward_amount ?? 100, reward_type: last?.reward_type ?? 0, points: last?.points ?? 10, progress_needed: (last?.progress_needed ?? 0) * 2 || 1, title: '' });
	};
	const keep = () => async ({ update }: { update: (options?: { reset?: boolean }) => Promise<void> }) => update({ reset: false });
</script>

<PageHead title={data.name} subtitle={t()('Players keep their progress; removing levels only lowers what can still be earned.')}>
	{#snippet actions()}
		<a href="/housekeeping/achievements" class="hk-btn hk-btn-ghost"><Icon name="back" />{t()('Achievements')}</a>
	{/snippet}
</PageHead>
<Flash success={form && 'success' in form ? form.success : data.created ? t()('The achievement has been created.') : null} error={form && 'error' in form ? form.error : null} />

<form method="POST" action="?/save" {@attach enhance(keep)}>
	<Panel title={t()('Levels')} flush>
		{#snippet actions()}
			<label class="hk-toolbar">
				<span class="hk-label m-0!">{t()('Category')}</span>
				<select name="category" class="hk-input">
					{#each data.categories as category (category)}<option value={category} selected={data.category === category}>{t()(label(category))}</option>{/each}
				</select>
			</label>
		{/snippet}
		<div class="hk-table-wrap">
			<table class="hk-table hk-table-tight">
				<thead><tr><th>{t()('Level')}</th><th>{t()('Progress needed')}</th><th>{t()('Reward')}</th><th>{t()('Currency')}</th><th>{t()('Points')}</th><th class="hk-actions"></th></tr></thead>
				<tbody>
					{#each rows as row, index (row.level)}
						<tr>
							<td class="whitespace-nowrap">
								<div class="flex items-center gap-2">
									<span class="hk-badge-image"><img src={`${data.badgesPath}ACH_${data.name}${row.level}.gif`} alt="" loading="lazy" {@attach imageError((event) => ((event.currentTarget as HTMLImageElement).style.visibility = "hidden"))} /></span>
									<div><strong>{row.level}</strong>{#if row.title}<div class="hk-muted text-xs">{row.title}</div>{/if}</div>
								</div>
							</td>
							<td><input name={`progress_needed:${row.level}`} type="number" min="1" bind:value={row.progress_needed} class="hk-input w-28" aria-label={t()('Progress needed')} required /></td>
							<td><input name={`reward_amount:${row.level}`} type="number" min="0" max="1000000" bind:value={row.reward_amount} class="hk-input w-[6.5rem]" aria-label={t()('Reward')} required /></td>
							<td>
								<select name={`reward_type:${row.level}`} bind:value={row.reward_type} class="hk-input min-w-32" aria-label={t()('Currency')}>
									{#each data.rewardTypes as type (type.value)}<option value={type.value}>{t()(type.label)}</option>{/each}
									{#if !known.has(row.reward_type)}<option value={row.reward_type}>{t()('Currency')} {row.reward_type}</option>{/if}
								</select>
							</td>
							<td><input name={`points:${row.level}`} type="number" min="0" max="100000" bind:value={row.points} class="hk-input w-24" aria-label={t()('Points')} required /></td>
							<td class="hk-actions">
								{#if index === rows.length - 1 && rows.length > 1}
									<button type="button" class="hk-btn hk-btn-sm hk-btn-ghost hk-icon-btn" aria-label={t()('Remove the last level')} onclick={() => rows.pop()}><Icon name="trash" /></button>
								{/if}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		{#snippet footer()}
			{#if rows.length < data.maxLevels}<button type="button" class="hk-btn mr-auto" onclick={addLevel}><Icon name="plus" />{t()('Add a level')}</button>{/if}
			<button class="hk-btn hk-btn-primary">{t()('Save')}</button>
		{/snippet}
	</Panel>
</form>

<Panel title={t()('Delete achievement')} subtitle={t()('Removes every level from the hotel. Players keep their badges.')}>
	<form method="POST" action="?/delete" {@attach enhance(({ cancel }) => { if (!confirm(t()('Delete this achievement?'))) cancel(); })}>
		<button class="hk-btn hk-btn-danger"><Icon name="trash" />{t()('Delete')}</button>
	</form>
</Panel>
