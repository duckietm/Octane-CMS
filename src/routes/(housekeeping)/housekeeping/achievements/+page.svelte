<script lang="ts">
	import { imageError } from '#lib/imageError.ts';
	import { enhance } from '$app/forms';
	import Empty from '#lib/housekeeping/Empty.svelte';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Pager from '#lib/housekeeping/Pager.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
	const label = (category: string) => category.replace('_', ' ').replace(/^./, (c) => c.toUpperCase());
	let creating = $state(false);
	$effect(() => {
		if (form?.error) creating = true;
	});
</script>

<PageHead title={t()('Achievements')} subtitle={t()('Levels, rewards and points of every achievement; a save reloads them in the hotel.')}>
	{#snippet actions()}
		<button type="button" class="hk-btn hk-btn-primary" onclick={() => (creating = !creating)}><Icon name="plus" />{t()('New achievement')}</button>
	{/snippet}
</PageHead>
<Flash error={form?.error ?? null} />

{#if creating}
	<Panel title={t()('New achievement')} subtitle={t()('It starts with one level; add more on its page. Its badges are ACH_<name>1, ACH_<name>2, ... in the badge folder.')}>
		<form method="POST" action="?/create" {@attach enhance()} class="hk-form-grid">
			<div class="hk-field">
				<label class="hk-label" for="a-name">{t()('Name')}</label>
				<input id="a-name" name="name" value={form?.name ?? ''} maxlength="60" required pattern="[A-Za-z0-9_]+" placeholder="RoomEntry" class="hk-input hk-mono" />
			</div>
			<div class="hk-field">
				<label class="hk-label" for="a-category">{t()('Category')}</label>
				<select id="a-category" name="category" class="hk-input">
					{#each data.categories as category (category)}<option value={category}>{t()(label(category))}</option>{/each}
				</select>
			</div>
			<div class="hk-span"><button class="hk-btn hk-btn-primary">{t()('Create')}</button></div>
		</form>
	</Panel>
{/if}

<Panel title={t()('Achievements')} flush>
	{#snippet actions()}
		<form method="GET" class="hk-toolbar" role="search">
			<select name="category" class="hk-input" aria-label={t()('Category')} onchange={(event) => event.currentTarget.form?.requestSubmit()}>
				<option value="">{t()('All categories')}</option>
				{#each data.categories as category (category)}<option value={category} selected={data.category === category}>{t()(label(category))}</option>{/each}
			</select>
			<label class="hk-search"><Icon name="search" /><input name="q" value={data.search} placeholder={t()('Search by name')} aria-label={t()('Search')} class="hk-input" /></label>
			<button class="hk-btn hk-btn-primary">{t()('Search')}</button>
		</form>
	{/snippet}
	{#if data.rows.length === 0}
		<Empty text={t()('Nothing found.')} />
	{:else}
		<div class="hk-table-wrap">
			<table class="hk-table">
				<thead><tr><th></th><th>{t()('Name')}</th><th>{t()('Category')}</th><th class="hk-num">{t()('Levels')}</th><th class="hk-num">{t()('Progress to the last level')}</th><th class="hk-num">{t()('Points')}</th></tr></thead>
				<tbody>
					{#each data.rows as row (row.name)}
						<tr>
							<td class="w-12"><span class="hk-badge-image"><img src={`${data.badgesPath}ACH_${row.name}1.gif`} alt="" loading="lazy" {@attach imageError((event) => ((event.currentTarget as HTMLImageElement).style.visibility = "hidden"))} /></span></td>
							<td><a href={`/housekeeping/achievements/${encodeURIComponent(row.name)}`} class="hk-row-link hk-mono">{row.name}</a></td>
							<td><span class="hk-badge">{t()(label(row.category))}</span></td>
							<td class="hk-num">{row.levels}</td>
							<td class="hk-num">{row.progress.toLocaleString(data.locale)}</td>
							<td class="hk-num">{row.points.toLocaleString(data.locale)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
	<Pager page={data.page} more={data.more} />
</Panel>
