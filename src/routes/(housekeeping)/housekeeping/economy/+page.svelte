<script lang="ts">
	import Empty from '#lib/housekeeping/Empty.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import TrendChart from '#lib/housekeeping/TrendChart.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { PageData } from './$types';

	/** How much of each currency exists, who holds it, and how a currency moved over the last 90 days. */
	let { data }: { data: PageData } = $props();
	const t = useTranslator();
	const number = (n: number) => n.toLocaleString(data.locale);
	const percent = (n: number, sign = false) => n.toLocaleString(data.locale, { style: 'percent', maximumFractionDigits: 1, signDisplay: sign ? 'exceptZero' : 'auto' });
	const days = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
	const LABEL: Record<string, string> = { credits: 'Credits', duckets: 'Duckets', diamonds: 'Diamonds', points: 'Points' };
	const label = (c: { type: number; name: string | null }) => (c.name ? t()(LABEL[c.name]!) : t()('Type :type', { type: c.type }));
	const players = (c: { total: number; staff: number }) => c.total - c.staff;
	const selected = $derived(data.currencies.find((c) => c.type === data.type) ?? data.currencies[0]!);
</script>

<PageHead title={t()('Currencies')} subtitle={t()('How much of each currency exists and who holds it. Staff balances are counted apart, since they say little about players.')} />

<div class="hk-stats mb-4">
	<div class="hk-stat">
		<span class="hk-stat-icon"><Icon name="payments" /></span>
		<div><p class="hk-stat-label">{t()('Website balance')}</p><p class="hk-stat-value">{data.balance.total}</p><p class="hk-muted text-xs">{t()(':n players hold some', { n: number(data.balance.holders) })}</p></div>
	</div>
</div>

<Panel title={t()('Currencies')} subtitle={t()('Choose a currency to see its trend and its richest players.')} flush>
	<div class="hk-table-wrap">
		<table class="hk-table">
			<thead><tr><th>{t()('Currency')}</th><th class="hk-num">{t()('Players holding some')}</th><th class="hk-num">{t()('Held by players')}</th><th class="hk-num">{t()('Held by staff')}</th><th class="hk-num">{t()('Ten richest players')}</th><th class="hk-num">{t()('Average per player')}</th></tr></thead>
			<tbody>
				{#each data.currencies as c (c.type)}
					<tr aria-current={c.type === data.type ? 'true' : undefined} class={c.type === data.type ? 'font-semibold' : ''}>
						<td><a href={`?type=${c.type}`} data-sveltekit-noscroll class="hover:underline">{label(c)}</a> {#if c.type !== -1}<span class="hk-muted text-xs">#{c.type}</span>{/if}</td>
						<td class="hk-num">{number(c.holders)}</td>
						<td class="hk-num">{number(players(c))}</td>
						<td class="hk-num">{number(c.staff)}</td>
						<td class="hk-num" title={t()('Share of what players hold')}>{percent(players(c) > 0 ? c.topTen / players(c) : 0)}</td>
						<td class="hk-num" title={t()('What players hold, divided by the players holding some')}>{c.holders > 0 ? number(Math.round(players(c) / c.holders)) : '–'}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</Panel>

<div class="grid gap-4 lg:grid-cols-3">
	<div class="lg:col-span-2">
		<Panel title={t()(':currency held by players', { currency: label(selected) })} subtitle={data.change?.ratio != null ? t()(':change in :days days', { change: percent(data.change.ratio, true), days: data.change.days }) : t()('At the start of each day, over the last :days days.', { days: data.days })}>
			<TrendChart points={data.history} kind="line" label={label(selected)} formatAt={(at) => days.format(at)} formatValue={number} empty={t()('Nothing recorded yet: the website saves each currency once a day from now on.')} />
		</Panel>
	</div>
	<Panel title={t()('Richest players')} subtitle={t()('Staff left out.')} flush>
		{#if data.richest.length === 0}
			<Empty text={t()('Nobody holds any yet.')} />
		{:else}
			<ol class="hk-feed">
				{#each data.richest as player, i (player.id)}
					<li class="flex items-center justify-between gap-2">
						<span><span class="hk-muted text-xs">{i + 1}.</span> <a href={`/housekeeping/users/${player.id}`} class="font-semibold hover:underline">{player.username}</a>{#if player.online} <span class="hk-badge">{t()('Online')}</span>{/if}</span>
						<span class="hk-num">{number(player.amount)}</span>
					</li>
				{/each}
			</ol>
		{/if}
	</Panel>
</div>
