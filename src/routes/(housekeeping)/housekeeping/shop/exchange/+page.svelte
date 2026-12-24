<script lang="ts">
	import { enhance } from '$app/forms';
	import Empty from '#lib/housekeeping/Empty.svelte';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import TrendChart from '#lib/housekeeping/TrendChart.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	/** The points ↔ diamonds exchange: its rules, how it is going, and who traded what. */
	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
	const number = (n: number) => n.toLocaleString(data.locale);
	const rate = (n: number) => n.toLocaleString(data.locale, { maximumFractionDigits: 2 });
	const hours = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
	const ex = $derived(data.exchange);
	const stats = $derived(
		ex
			? ([
					['Trades in 24 hours', number(ex.day.trades), 'payments'],
					['Players in 24 hours', number(ex.day.players), 'users'],
					['Diamonds bought', number(ex.day.diamondsBought), 'shop'],
					['Diamonds sold', number(ex.day.diamondsSold), 'shop'],
					['Points burned', number(ex.day.pointsBurned), 'trash'],
					['Diamonds burned', number(ex.day.diamondsBurned), 'trash']
				] as const)
			: []
	);
</script>

<PageHead title={t()('Exchange')} subtitle={t()('Players trade points for diamonds and back. Buying makes diamonds dearer, selling makes them cheaper, and the rate drifts back to the target over time.')}>
	{#snippet actions()}<a href="/housekeeping/shop" class="hk-btn"><Icon name="back" />{t()('Shop')}</a>{/snippet}
</PageHead>
<Flash success={form && 'success' in form ? form.success : null} error={form && 'error' in form ? form.error : null} />

{#if !ex}
	<Empty text={data.playerFound ? t()('The exchange table is missing: restart the website so its migrations run.') : t()('No player is called ":name".', { name: data.player })} />
{:else}
	<div class="hk-stats mb-4">
		<div class="hk-stat">
			<span class="hk-stat-icon"><Icon name={ex.enabled ? 'check' : 'close'} /></span>
			<div><p class="hk-stat-label">{ex.enabled ? t()('Open') : t()('Closed')}</p><p class="hk-stat-value">{rate(ex.rate)}</p><p class="hk-muted text-xs">{t()('points per diamond')}</p></div>
		</div>
		{#each stats as [label, value, icon] (label)}
			<div class="hk-stat">
				<span class="hk-stat-icon"><Icon name={icon} /></span>
				<div><p class="hk-stat-label">{t()(label)}</p><p class="hk-stat-value">{value}</p></div>
			</div>
		{/each}
	</div>

	<Panel title={t()('Rate')} subtitle={t()('Points per diamond each hour, over the last 30 days.')}>
		<TrendChart points={ex.history} kind="line" label={t()('Rate')} formatAt={(at) => hours.format(at)} formatValue={rate} empty={t()('Nothing recorded yet: the rate is saved each hour someone looks or trades.')} />
	</Panel>

	<Panel title={t()('Rules')} subtitle={t()('Saving keeps the rate where the market took it (inside the new limits), unless you reset it to the target.')}>
		<form method="POST" action="?/save" {@attach enhance(() => async ({ update }) => update({ reset: false }))} class="flex flex-col gap-4">
			<label class="inline-flex items-center gap-2 text-sm font-semibold"><input type="checkbox" name="enabled" checked={ex.enabled} />{t()('Open to players')}</label>
			<div class="flex flex-wrap gap-3">
				<label class="hk-field"><span class="hk-label">{t()('Target rate')}</span><input name="target" type="number" step="any" min="0" required value={ex.rules.target} class="hk-input w-32" /></label>
				<label class="hk-field"><span class="hk-label">{t()('Floor')}</span><input name="floor" type="number" step="any" min="0" required value={ex.rules.floor} class="hk-input w-32" /></label>
				<label class="hk-field"><span class="hk-label">{t()('Ceiling')}</span><input name="ceiling" type="number" step="any" min="0" required value={ex.rules.ceiling} class="hk-input w-32" /></label>
			</div>
			<div class="flex flex-wrap gap-3">
				<label class="hk-field"><span class="hk-label">{t()('Fee (%)')}</span><input name="fee" type="number" step="0.01" min="0" max="20" required value={ex.rules.feeBps / 100} class="hk-input w-24" /></label>
				<label class="hk-field"><span class="hk-label">{t()('Drift back (% a day)')}</span><input name="drift" type="number" step="0.01" min="0" max="100" required value={ex.rules.driftBps / 100} class="hk-input w-24" /></label>
				<label class="hk-field"><span class="hk-label">{t()('Daily limit (diamonds a player)')}</span><input name="dailyLimit" type="number" step="1" min="0" required value={ex.dailyLimit} class="hk-input w-32" /></label>
				<label class="hk-field"><span class="hk-label">{t()('Depth (diamonds)')}</span><input name="depth" type="number" step="1" min="100" required value={Math.round(ex.pool.diamonds)} class="hk-input w-36" /></label>
			</div>
			<p class="hk-muted text-sm">{t()('The fee is burned: it leaves the economy. The depth sets how far one trade moves the rate: the deeper, the less it moves.')}</p>
			<label class="inline-flex items-center gap-2 text-sm"><input type="checkbox" name="resetToTarget" />{t()('Reset the rate to the target')}</label>
			<div><button class="hk-btn hk-btn-primary">{t()('Save')}</button></div>
		</form>
	</Panel>

	<Panel title={data.player ? t()('Trades of :name', { name: data.player }) : t()('Latest trades')} flush>
		{#snippet actions()}
			<form method="GET" class="hk-toolbar" role="search">
				<label class="hk-search"><Icon name="search" /><input name="player" value={data.player} placeholder={t()('Player name')} aria-label={t()('Player name')} class="hk-input" /></label>
				<button class="hk-btn hk-btn-primary">{t()('Search')}</button>
			</form>
		{/snippet}
		{#if ex.trades.length === 0}
			<Empty text={t()('No trades yet.')} />
		{:else}
			<div class="hk-table-wrap">
				<table class="hk-table">
					<thead><tr><th>{t()('When')}</th><th>{t()('Player')}</th><th>{t()('Trade')}</th><th class="hk-num">{t()('Fee')}</th><th class="hk-num">{t()('Rate after')}</th></tr></thead>
					<tbody>
						{#each ex.trades as trade (trade.id)}
							<tr>
								<td><time datetime={trade.at}>{hours.format(new Date(trade.at))}</time></td>
								<td><a href={`/housekeeping/users/${trade.user.id}`} class="font-semibold hover:underline">{trade.user.username ?? `#${trade.user.id}`}</a></td>
								<td>{trade.side === 'buy' ? t()(':in points → :out diamonds', { in: number(trade.amountIn), out: number(trade.amountOut) }) : t()(':in diamonds → :out points', { in: number(trade.amountIn), out: number(trade.amountOut) })}</td>
								<td class="hk-num">{number(trade.fee)}</td>
								<td class="hk-num">{rate(trade.rate)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</Panel>
{/if}
