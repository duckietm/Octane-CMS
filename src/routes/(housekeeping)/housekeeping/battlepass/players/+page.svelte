<script lang="ts">
	import { enhance } from '$app/forms';
	import { formatDateTime } from '#lib/datetime.ts';
	import Empty from '#lib/housekeeping/Empty.svelte';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { rewardName, type RewardType } from '#lib/battlePass.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
	const player = $derived(data.player);
	const nameOf = (reward: { label: string; type: RewardType; amount: number }) => rewardName(reward, t());
	const percent = $derived(player && !player.level.max ? Math.round((player.level.into / player.level.needed) * 100) : 100);
</script>

<PageHead title={t()('Battle pass players')} subtitle={t()('Look up a player, give or take XP and the Gold pass. Every change is in the housekeeping log.')} />
<Flash success={form && 'success' in form && form.success ? t()(form.success, form.values) : null} error={form && 'error' in form ? t()(form.error ?? '') : null} />

{#if !data.season}
	<Panel title={t()('Players')}><Empty text={t()('There is no season yet.')} /></Panel>
{:else}
	<Panel title={t()('Find a player')}>
		<form method="GET" class="flex flex-wrap items-end gap-3">
			<label class="hk-field">
				<span class="hk-label">{t()('Season')}</span>
				<select name="season" class="hk-input">
					{#each data.seasons as season (season.id)}<option value={season.id} selected={season.id === data.season.id}>{season.name}{season.running ? ` (${t()('running')})` : ''}</option>{/each}
				</select>
			</label>
			<label class="hk-field">
				<span class="hk-label">{t()('Username')}</span>
				<input name="user" value={data.name} maxlength="50" class="hk-input" />
			</label>
			<button class="hk-btn hk-btn-primary"><Icon name="search" />{t()('Search')}</button>
		</form>
		{#if data.name && !player}<p class="mt-3 text-sm">{t()('No player with this name.')}</p>{/if}
	</Panel>

	{#if player}
		<Panel title={player.username} subtitle={data.season.name}>
			<div class="bp-hk-player">
				<img src={`${data.site.avatarImager}${player.look}&direction=2&head_direction=3`} alt="" class="h-[110px] w-16 object-none" />
				<div class="bp-hk-player-body">
					<div class="bp-hk-player-stats">
						<span><strong>{t()('Tier')} {player.level.tier}</strong></span>
						<span>{player.xp} XP</span>
						<span class={['hk-badge', player.gold ? 'hk-badge-amber' : '']}>{player.gold ? `★ ${t()('Gold pass')}` : t()('Free pass')}</span>
						<span>{t()(':n rewards claimed', { n: player.claimed.length })}</span>
						{#if player.open}<span class="hk-badge hk-badge-blue">{t()(':n rewards to claim', { n: player.open })}</span>{/if}
					</div>
					<div class="bp-hk-bar" title={player.level.max ? t()('Last tier reached') : `${player.level.into} / ${player.level.needed} XP`}><span style:width={`${percent}%`}></span></div>
					<div class="flex flex-wrap gap-6">
						<form method="POST" action="?/xp" {@attach enhance()} class="flex flex-wrap items-end gap-2">
							<input type="hidden" name="season" value={data.season.id} />
							<input type="hidden" name="user_id" value={player.id} />
							<label class="hk-field">
								<span class="hk-label">{t()('XP (negative takes away)')}</span>
								<input name="amount" type="number" min="-1000000" max="1000000" step="1" required class="hk-input w-36" />
							</label>
							<label class="hk-field">
								<span class="hk-label">{t()('Reason')}</span>
								<input name="reason" maxlength="80" class="hk-input" />
							</label>
							<button class="hk-btn hk-btn-primary"><Icon name="check" />{t()('Save')}</button>
						</form>
						<form method="POST" action="?/gold" {@attach enhance(({ cancel }) => { if (!confirm(t()(player.gold ? 'Take the Gold pass away?' : 'Give the Gold pass for free?'))) cancel(); })} class="flex items-end">
							<input type="hidden" name="season" value={data.season.id} />
							<input type="hidden" name="user_id" value={player.id} />
							<input type="hidden" name="gold" value={player.gold ? '0' : '1'} />
							<button class={['hk-btn', player.gold ? 'hk-btn-danger' : 'hk-btn-success']}>{player.gold ? t()('Take the Gold pass') : t()('Give the Gold pass')}</button>
						</form>
					</div>
				</div>
			</div>
		</Panel>

		<div class="grid gap-5 lg:grid-cols-2">
			<Panel title={t()('Where the XP came from')} flush>
				{#if player.log.length === 0}
					<Empty text={t()('No XP yet.')} />
				{:else}
					<div class="hk-table-wrap">
						<table class="hk-table">
							<tbody>
								{#each player.log as row, index (index)}
									<tr><td class="hk-num"><span class={['hk-badge', row.xp > 0 ? 'hk-badge-green' : 'hk-badge-red']}>{row.xp > 0 ? '+' : ''}{row.xp}</span></td><td>{row.source}</td><td class="hk-actions">{formatDateTime(new Date(row.at), data.locale)}</td></tr>
								{/each}
							</tbody>
						</table>
					</div>
				{/if}
			</Panel>
			<Panel title={t()('Claimed rewards')} flush>
				{#if player.claimed.length === 0}
					<Empty text={t()('Nothing claimed yet.')} />
				{:else}
					<div class="hk-table-wrap">
						<table class="hk-table">
							<tbody>
								{#each player.claimed as reward (reward.id)}
									<tr><td>{t()('Tier')} {reward.tier}</td><td><span class={['hk-badge', reward.track === 'gold' ? 'hk-badge-amber' : '']}>{reward.track === 'gold' ? t()('Gold') : t()('Free')}</span></td><td>{nameOf(reward)}</td></tr>
								{/each}
							</tbody>
						</table>
					</div>
				{/if}
			</Panel>
		</div>
	{/if}

	<Panel title={t()('Top players')} subtitle={data.season.name} flush>
		{#if data.top.length === 0}
			<Empty text={t()('Nobody has XP in this season yet.')} />
		{:else}
			<div class="hk-table-wrap">
				<table class="hk-table">
					<thead><tr><th class="hk-num">#</th><th>{t()('Player')}</th><th class="hk-num">{t()('Tier')}</th><th class="hk-num">XP</th><th>{t()('Gold pass')}</th></tr></thead>
					<tbody>
						{#each data.top as row, index (row.id)}
							<tr>
								<td class="hk-num">{index + 1}</td>
								<td><a href={`?season=${data.season.id}&user=${encodeURIComponent(row.username)}`} class="hk-row-link">{row.username}</a></td>
								<td class="hk-num">{row.tier}</td>
								<td class="hk-num">{row.xp}</td>
								<td>{#if row.gold}<span class="hk-badge hk-badge-amber">★ {t()('Gold')}</span>{/if}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</Panel>
{/if}

<style>
	.bp-hk-player { display: flex; gap: 20px; align-items: flex-start; }
	.bp-hk-player-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 14px; }
	.bp-hk-player-stats { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; font-size: 14px; }
	.bp-hk-bar { height: 10px; border-radius: 999px; background: var(--hk-surface-2); border: 1px solid var(--hk-border); overflow: hidden; }
	.bp-hk-bar span { display: block; height: 100%; background: linear-gradient(90deg, #f5b800, #ffd84d); }
</style>
