<script lang="ts">
	import { enhance } from '$app/forms';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	/** One campaign calendar: when it runs, and the rewards behind its doors (per day, or a random pool). */
	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();

	const errors = $derived<Record<string, string>>(form && 'errors' in form ? (form.errors as Record<string, string>) : {});
	type Campaign = PageData['campaign'];
	type Reward = Campaign['rewards'][number];
	const source = $derived<Campaign>(form && 'values' in form && form.values ? (form.values as Campaign) : data.campaign);

	const blank = (day: number | null): Reward => ({ day, product_name: '', custom_image: '', credits: 0, pixels: 0, points: 0, points_type: 5, badge: '', item_id: 0, subscription_type: '', subscription_days: 0 });
	let rewards = $state<(Reward & { key: number })[]>([]);
	let next = 0;
	$effect(() => {
		rewards = source.rewards.map((reward) => ({ ...reward, key: next++ }));
	});
	let totalDays = $state(24);
	$effect(() => {
		totalDays = source.total_days;
	});

	const add = () => {
		const used = new Set(rewards.map((reward) => reward.day));
		const free = Array.from({ length: totalDays }, (_, index) => index + 1).find((day) => !used.has(day)) ?? null;
		rewards = [...rewards, { ...blank(data.days ? free : null), key: next++ }];
	};
	/** A reward for every day that has none yet (to fill in). */
	const fillDays = () => {
		const used = new Set(rewards.map((reward) => reward.day));
		rewards = [...rewards, ...Array.from({ length: totalDays }, (_, index) => index + 1).filter((day) => !used.has(day)).map((day) => ({ ...blank(day), key: next++ }))];
	};
	const remove = (index: number) => (rewards = rewards.filter((_, at) => at !== index));
	const keep = () => async ({ update }: { update: (options?: { reset?: boolean }) => Promise<void> }) => update({ reset: false });
	const reloadText = $derived(data.reload === 'reloaded' ? t()('The campaign was saved; the hotel uses it now.') : t()('The campaign was saved; the hotel uses it after its next restart (the emulator could not be reached to reload).'));
</script>

<PageHead title={source.id === null ? t()('New campaign') : source.name} subtitle={t()('A door per day in the hotel, each with a reward.')}>
	{#snippet actions()}<a href="/housekeeping/emulator/calendar" class="hk-btn"><Icon name="back" />{t()('Campaign calendar')}</a>{/snippet}
</PageHead>

<Flash success={data.saved ? reloadText : null} error={Object.keys(errors).length ? t()('Some values were not saved; see below.') : null} />

<form method="POST" {@attach enhance(keep)}>
	<Panel title={t()('Campaign')}>
		<div class="hk-form-grid">
			<div class="grid gap-4 sm:grid-cols-3">
				<label class="hk-field sm:col-span-3">
					<span class="hk-label">{t()('Name')}</span>
					<input name="name" value={source.name} required maxlength="255" placeholder="advent_2026" class="hk-input" />
					<span class="hk-help">{t()('The emulator and the client know the campaign by this name (its texts and pictures in the client use it).')}</span>
					{#if errors.name}<span class="hk-error">{errors.name}</span>{/if}
				</label>
				<label class="hk-field">
					<span class="hk-label">{t()('First day')}</span>
					<input type="date" name="starts_on" value={source.starts_on} required class="hk-input" />
					{#if errors.starts_on}<span class="hk-error">{errors.starts_on}</span>{/if}
				</label>
				<label class="hk-field">
					<span class="hk-label">{t()('Days')}</span>
					<input type="number" name="total_days" bind:value={totalDays} min="1" max="366" required class="hk-input" />
					{#if errors.total_days}<span class="hk-error">{errors.total_days}</span>{/if}
				</label>
				<label class="hk-field">
					<span class="hk-label">{t()('Picture')}</span>
					<input name="image" value={source.image} maxlength="255" class="hk-input" />
					<span class="hk-help">{t()('The client\'s image name, or an address (the website shows an address).')}</span>
					{#if errors.image}<span class="hk-error">{errors.image}</span>{/if}
				</label>
			</div>
			<label class="hk-check-row"><input type="checkbox" name="lock_expired" checked={source.lock_expired} class="hk-check" /> {t()('Missed days stay locked (a door can only be opened on its own day)')}</label>
			<label class="hk-check-row"><input type="checkbox" name="enabled" checked={source.enabled} class="hk-check" /> {t()('On (players see the calendar in the hotel while it runs)')}</label>
		</div>
	</Panel>

	<Panel title={t()('Rewards')} subtitle={data.days ? t()('A reward with a day is given on that day; several on one day: one of them at random. Rewards without a day are the random pool for the other days.') : t()('This emulator gives one of the rewards at random each day.')}>
		{#snippet actions()}
			{#if data.days}<button type="button" class="hk-btn hk-btn-sm" onclick={fillDays}>{t()('A row for every day')}</button>{/if}
			<button type="button" class="hk-btn hk-btn-sm" onclick={add}>+ {t()('Add a reward')}</button>
		{/snippet}
		{#if errors.rewards}<p class="hk-error mb-3">{errors.rewards}</p>{/if}
		<div class="hk-table-wrap">
			<table class="hk-table hk-rewards">
				<thead>
					<tr>
						{#if data.days}<th>{t()('Day')}</th>{/if}
						<th>{t()('Product name')}</th>
						<th>{t()('Picture')}</th>
						<th>{t()('Credits')}</th>
						<th>{t()('Duckets')}</th>
						<th>{t()('Points')}</th>
						<th title={t()('The currency type of the points (5 = diamonds in most hotels)')}>{t()('Type')}</th>
						<th>{t()('Badge')}</th>
						<th>{t()('Item id')}</th>
						<th>{t()('Subscription')}</th>
						<th>{t()('Sub. days')}</th>
						<th><span class="sr-only">{t()('Remove')}</span></th>
					</tr>
				</thead>
				<tbody>
					{#each rewards as reward, index (reward.key)}
						<tr>
							{#if data.days}<td><input name="reward_day" bind:value={reward.day} type="number" min="1" max="366" placeholder={t()('any')} class="hk-input w-16" aria-label={t()('Day')} /></td>{/if}
							<td><input name="reward_product_name" bind:value={reward.product_name} maxlength="128" class="hk-input min-w-32" aria-label={t()('Product name')} /></td>
							<td><input name="reward_custom_image" bind:value={reward.custom_image} maxlength="128" class="hk-input min-w-28" aria-label={t()('Picture')} /></td>
							<td><input name="reward_credits" bind:value={reward.credits} type="number" min="0" class="hk-input w-20" aria-label={t()('Credits')} /></td>
							<td><input name="reward_pixels" bind:value={reward.pixels} type="number" min="0" class="hk-input w-20" aria-label={t()('Duckets')} /></td>
							<td><input name="reward_points" bind:value={reward.points} type="number" min="0" class="hk-input w-20" aria-label={t()('Points')} /></td>
							<td><input name="reward_points_type" bind:value={reward.points_type} type="number" min="0" class="hk-input w-16" aria-label={t()('Type')} /></td>
							<td><input name="reward_badge" bind:value={reward.badge} maxlength="25" class="hk-input w-24 hk-mono" aria-label={t()('Badge')} /></td>
							<td><input name="reward_item_id" bind:value={reward.item_id} type="number" min="0" class="hk-input w-24" aria-label={t()('Item id')} /></td>
							<td><input name="reward_subscription_type" bind:value={reward.subscription_type} maxlength="128" placeholder="HABBO_CLUB" class="hk-input w-32" aria-label={t()('Subscription')} /></td>
							<td><input name="reward_subscription_days" bind:value={reward.subscription_days} type="number" min="0" class="hk-input w-20" aria-label={t()('Sub. days')} /></td>
							<td><button type="button" class="hk-btn hk-btn-ghost hk-btn-sm hk-danger-text" onclick={() => remove(index)} aria-label={t()('Remove')}>✕</button></td>
						</tr>
					{:else}
						<tr><td colspan="12" class="hk-help">{t()('No rewards yet.')}</td></tr>
					{/each}
				</tbody>
			</table>
		</div>
		<p class="hk-help mt-3">{t()('Item id: the furni (items_base id) given. Badge: a badge code. Subscription: the type the emulator knows (like HABBO_CLUB) with its days.')}</p>
		{#snippet footer()}
			<a href="/housekeeping/emulator/calendar" class="hk-btn">{t()('Cancel')}</a>
			<button class="hk-btn hk-btn-primary">{t()('Save campaign')}</button>
		{/snippet}
	</Panel>
</form>

<style>
	.hk-rewards td {
		padding: 6px 4px;
		vertical-align: top;
	}
</style>
