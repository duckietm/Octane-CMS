<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import Empty from '#lib/housekeeping/Empty.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import SectionIndex from '#lib/housekeeping/SectionIndex.svelte';
	import { rewardName, type RewardType } from '#lib/battlePass.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	const t = useTranslator();

	const STATE = { running: ['Running', 'hk-badge-green'], upcoming: ['Upcoming', 'hk-badge-blue'], ended: ['Ended', ''] } as const;
	const nameOf = (reward: { label: string; type: RewardType; amount: number }) => rewardName(reward, t());
	const filled = $derived(data.grid.filter((row) => row.free.length + row.gold.length > 0).length);
</script>

<SectionIndex
	title={t()('Battle pass')}
	subtitle={t()('Seasons with a free and a Gold reward track, missions that give XP and a Gold pass players buy on the website.')}
	icon="ticket"
	resources={data.resources}
	extra={[{ href: '/housekeeping/battlepass/players', title: 'Players' }]}
/>

<Panel title={t()('Seasons')} flush>
	{#snippet actions()}<a href="/housekeeping/battlepass/seasons/new" class="hk-btn hk-btn-primary hk-btn-sm"><Icon name="plus" />{t()('Add')}</a>{/snippet}
	{#if data.seasons.length === 0}
		<Empty text={t()('No seasons yet. Add one, give its tiers rewards, add a few missions and publish it.')} />
	{:else}
		<div class="hk-table-wrap">
			<table class="hk-table">
				<thead>
					<tr>
						<th>{t()('Season')}</th>
						<th>{t()('Runs')}</th>
						<th class="hk-num">{t()('Tiers')}</th>
						<th class="hk-num">{t()('Players')}</th>
						<th class="hk-num">{t()('Gold pass')}</th>
						<th class="hk-num">{t()('Rewards claimed')}</th>
						<th class="hk-actions"><span class="sr-only">{t()('Actions')}</span></th>
					</tr>
				</thead>
				<tbody>
					{#each data.seasons as season (season.id)}
						<tr>
							<td>
								<a href={`?season=${season.id}`} class="hk-row-link">{season.name}</a>
								<span class={['hk-badge', STATE[season.state][1]]}>{t()(STATE[season.state][0])}</span>
								{#if !season.published}<span class="hk-badge hk-badge-amber">{t()('Not published')}</span>{/if}
							</td>
							<td>{formatDateTime(new Date(season.startsAt), data.locale)} – {formatDateTime(new Date(season.endsAt), data.locale)}</td>
							<td class="hk-num">{season.maxTier}</td>
							<td class="hk-num">{season.players}</td>
							<td class="hk-num">{season.gold}</td>
							<td class="hk-num">{season.claims}</td>
							<td class="hk-actions">
								<a href={`?season=${season.id}`} class="hk-btn hk-btn-ghost hk-btn-sm">{t()('Tiers')}</a>
								<a href={`/housekeeping/battlepass/seasons/${season.id}`} class="hk-btn hk-btn-ghost hk-btn-sm">{t()('Edit')}</a>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</Panel>

{#if data.shown}
	<Panel title={data.shown.name} subtitle={t()(':filled of :tiers tiers have a reward · :missions active missions', { filled, tiers: data.grid.length, missions: data.missions })} flush>
		{#snippet actions()}<a href="/housekeeping/battlepass/rewards/new" class="hk-btn hk-btn-primary hk-btn-sm"><Icon name="plus" />{t()('Add reward')}</a>{/snippet}
		<div class="bp-hk-grid">
			<div class="bp-hk-col bp-hk-head">
				<div class="bp-hk-tier">{t()('Tier')}</div>
				<div class="bp-hk-cell bp-hk-gold-label">★ {t()('Gold')}</div>
				<div class="bp-hk-cell">{t()('Free')}</div>
			</div>
			{#each data.grid as row (row.tier)}
				<div class="bp-hk-col">
					<div class="bp-hk-tier"><strong>{row.tier}</strong><small>{row.xp} XP</small></div>
					{#each [row.gold, row.free] as list, index (index)}
						<div class={['bp-hk-cell', index === 0 && 'bp-hk-gold']}>
							{#each list as reward (reward.id)}
								<a href={`/housekeeping/battlepass/rewards/${reward.id}`} class={['bp-hk-reward', reward.featured && 'bp-hk-featured']} title={nameOf(reward)}>
									{#if reward.image}<img src={reward.image} alt="" loading="lazy" />{:else}<span>🎁</span>{/if}
									<small>{nameOf(reward)}</small>
								</a>
							{:else}
								<span class="bp-hk-none">–</span>
							{/each}
						</div>
					{/each}
				</div>
			{/each}
		</div>
	</Panel>
{/if}

{#if data.shown}
	<Panel title={t()('Top player prizes')} subtitle={t()('Sent automatically when the season ends, with an alert in the hotel.')} flush>
		{#snippet actions()}<a href="/housekeeping/battlepass/prizes/new" class="hk-btn hk-btn-primary hk-btn-sm"><Icon name="plus" />{t()('Add prize')}</a>{/snippet}
		{#if data.prizes.length === 0}
			<Empty text={t()('No prizes for this season.')} />
		{:else}
			<div class="hk-table-wrap">
				<table class="hk-table">
					<thead><tr><th>{t()('Ranks')}</th><th>{t()('Prize')}</th><th>{t()('Winners')}</th></tr></thead>
					<tbody>
						{#each data.prizes as prize (prize.id)}
							{const won = $derived(data.winners.filter((winner) => winner.prizeId === prize.id))}
							<tr>
								<td class="hk-top"><strong>{prize.rankFrom === prize.rankTo ? `#${prize.rankFrom}` : `#${prize.rankFrom} - ${prize.rankTo}`}</strong></td>
								<td class="hk-top"><a href={`/housekeeping/battlepass/prizes/${prize.id}`} class="hk-row-link inline-flex items-center gap-2">{#if prize.image}<img src={prize.image} alt="" class="max-h-6 max-w-6" />{/if}{nameOf(prize)}</a></td>
								<td>
									{#each won as winner (winner.username)}
										<span class={['hk-badge mr-1 mb-1', winner.status === 'delivered' ? 'hk-badge-green' : winner.status === 'failed' ? 'hk-badge-red' : 'hk-badge-amber']} title={winner.status === 'pending' ? t()('Waiting for the hotel (:n tries)', { n: winner.attempts }) : t()(winner.status === 'delivered' ? 'Delivered' : winner.status === 'review' ? 'Check in the hotel: the delivery may have arrived' : 'Failed')}>#{winner.rank} {winner.username}</span>
									{:else}
										<span class="text-sm opacity-60">{t()('After the season')}</span>
									{/each}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</Panel>
{/if}

<style>
	.bp-hk-grid { display: flex; overflow-x: auto; padding: 12px; gap: 6px; }
	.bp-hk-col { display: grid; grid-template-rows: 44px 112px 112px; gap: 6px; flex: 0 0 104px; }
	.bp-hk-head { flex-basis: 72px; position: sticky; left: -12px; z-index: 1; background: var(--hk-surface); }
	.bp-hk-head .bp-hk-cell { display: grid; place-items: center; font-weight: 650; font-size: 12px; }
	.bp-hk-tier { display: grid; place-items: center; text-align: center; font-size: 12px; color: var(--hk-muted); line-height: 1.1; }
	.bp-hk-tier strong { font-size: 16px; color: var(--hk-text, inherit); }
	.bp-hk-cell { display: flex; flex-direction: column; gap: 4px; padding: 6px; border: 1px solid var(--hk-border); border-radius: 10px; background: var(--hk-surface-2); overflow: hidden; }
	.bp-hk-gold { background: color-mix(in srgb, #f5b800 12%, var(--hk-surface)); border-color: color-mix(in srgb, #f5b800 45%, var(--hk-border)); }
	.bp-hk-gold-label { color: #b88600; }
	.bp-hk-reward { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 4px; border-radius: 8px; text-align: center; color: inherit; text-decoration: none; }
	.bp-hk-reward:hover { background: var(--hk-accent-soft); }
	.bp-hk-reward img { min-width: 26px; min-height: 26px; max-width: 40px; max-height: 40px; image-rendering: pixelated; object-fit: contain; }
	.bp-hk-reward small { font-size: 11px; line-height: 1.15; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; }
	.bp-hk-featured { box-shadow: inset 0 0 0 2px #f5b800; }
	.bp-hk-none { margin: auto; color: var(--hk-faint); }
</style>
