<script lang="ts">
	import { enhance } from '$app/forms';
	import ContentCard from '#theme/components/ContentCard.svelte';
	import Notice from '#theme/components/Notice.svelte';
	import { quote, type Side } from '#lib/exchangeMarket.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ShopExchangeData, ShopExchangeForm } from '#lib/theme.ts';

	/**
	 * Shop → Exchange: points for diamonds and back. The quote is worked out here as the player types, with the same code
	 * the server prices the trade with; the server refuses to give less than the amount shown. Colours follow the theme's
	 * text colour, so the page reads on light and dark themes alike.
	 */
	let { data, form }: { data: ShopExchangeData; form: ShopExchangeForm } = $props();
	const t = useTranslator();
	const market = $derived(data.exchange);
	const number = (n: number) => n.toLocaleString(data.locale);
	const rateText = (n: number) => n.toLocaleString(data.locale, { maximumFractionDigits: 2 });
	const change = (n: number) => n.toLocaleString(data.locale, { style: 'percent', maximumFractionDigits: 2, signDisplay: 'exceptZero' });
	const share = (n: number) => n.toLocaleString(data.locale, { style: 'percent', maximumFractionDigits: 2 });

	let side = $state<Side>('buy');
	let amount = $state<number | null>(null);
	let busy = $state(false);

	const points = $derived(data.wallet?.points ?? 0);
	const diamonds = $derived(data.wallet?.diamonds ?? 0);
	const balance = $derived(side === 'buy' ? points : diamonds);
	/** The most this side can take now: the rate's limits, the daily limit (selling) and the balance. */
	const most = $derived(market ? Math.min(side === 'buy' ? market.maxBuy : market.maxSell, balance) : 0);
	const amountIn = $derived(amount ?? 0);
	const preview = $derived(market && amount !== null ? quote(market.pool, market.rules, side, amountIn) : null);
	const overDaily = $derived(market && preview?.ok ? (side === 'buy' ? preview.amountOut : preview.amountIn) > market.leftToday : false);
	const problem = $derived.by(() => {
		if (!preview) return null;
		if (!preview.ok) return preview.reason === 'pastLimit' ? t()('That trade would move the rate past its limit. Try a smaller amount.') : t()('That amount is too small to trade.');
		if (amountIn > balance) return t()('You do not have that much to trade.');
		if (overDaily) return t()('That trade would go over your daily limit.');
		return null;
	});
	const canTrade = $derived(!!market?.open && !market.inHotel && !!preview?.ok && !problem && !busy);

	/** The last 30 days of the rate as a line, scaled between its own lowest and highest point. */
	const W = 300;
	const H = 64;
	const line = $derived.by(() => {
		const history: { at: string; value: number }[] = market?.history ?? [];
		if (history.length < 2) return null;
		const values = history.map((h) => h.value);
		const low = Math.min(...values);
		const span = Math.max(...values) - low || 1;
		return history.map((h, i) => `${((i / (history.length - 1)) * W).toFixed(1)},${(H - 4 - ((h.value - low) / span) * (H - 8)).toFixed(1)}`).join(' ');
	});

	const choose = (next: Side) => {
		side = next;
		amount = null;
	};
</script>

<svelte:head><title>{t()('Exchange')} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12 lg:col-span-7">
	<ContentCard icon="currency-icon" title={t()('Exchange')} subtitle={t()('Trade points for diamonds and back')}>
		<Notice success={form && 'success' in form ? form.success : null} error={form && 'error' in form ? form.error : null} />
		{#if !market || !market.open}
			<p class="text-sm">{t()('The exchange is closed right now.')}</p>
		{:else}
			{#if market.inHotel}
				<p class="mb-3 rounded border border-current/15 bg-current/10 p-3 text-sm">{t()('Leave the hotel to trade: the game keeps your balance while you are in it.')}</p>
			{/if}
			<div class="mb-3 grid grid-cols-2 gap-2" role="radiogroup" aria-label={t()('Exchange')}>
				{#each [['buy', t()('Buy diamonds')], ['sell', t()('Sell diamonds')]] as [value, label] (value)}
					<button type="button" role="radio" aria-checked={side === value} onclick={() => choose(value as Side)} class={['rounded border-2 px-3 py-2 font-semibold', side === value ? 'border-[var(--atom-accent,#eeb425)] bg-[var(--atom-accent,#eeb425)] text-white' : 'border-current/15 hover:bg-current/10']}>{label}</button>
				{/each}
			</div>
			<form
				method="POST"
				action="?/trade"
				{@attach enhance(() => {
					busy = true;
					return async ({ result, update }) => {
						await update({ reset: false });
						if (result.type === 'success') amount = null;
						busy = false;
					};
				})}
				class="flex flex-col gap-3"
			>
				<input type="hidden" name="side" value={side} />
				<input type="hidden" name="minOut" value={preview?.ok ? preview.amountOut : 0} />
				<label class="flex flex-col gap-1 text-sm">
					<span class="flex justify-between gap-2">
						<span>{side === 'buy' ? t()('Points to pay') : t()('Diamonds to sell')}</span>
						<span class="opacity-75">{t()('You have :amount', { amount: number(balance) })}</span>
					</span>
					<span class="flex gap-2">
						<input name="amountIn" type="number" min="1" max={most || undefined} step="1" required bind:value={amount} inputmode="numeric" class="grow rounded border-4 border-current/15 bg-transparent" />
						<button type="button" disabled={most < 1} onclick={() => (amount = most)} class="rounded border-2 border-current/15 px-3 font-semibold hover:bg-current/10 disabled:opacity-50">{t()('Most')}</button>
					</span>
				</label>
				<div class="rounded border border-current/15 p-3 text-sm" aria-live="polite">
					{#if preview?.ok}
						<p class="text-lg font-bold">{side === 'buy' ? t()('You get :amount diamonds', { amount: number(preview.amountOut) }) : t()('You get :amount points', { amount: number(preview.amountOut) })}</p>
						<p class="opacity-75">{t()('Fee: :amount', { amount: number(preview.fee) })} · {t()('Rate after: :rate', { rate: rateText(preview.rateAfter) })}</p>
					{:else}
						<p class="opacity-75">{t()('Enter an amount to see what you get.')}</p>
					{/if}
					{#if problem}<p class="mt-1 font-semibold text-red-600">{problem}</p>{/if}
				</div>
				<button disabled={!canTrade} class="rounded bg-[var(--atom-accent,#eeb425)] px-4 py-2 font-semibold text-white hover:bg-[var(--atom-accent-dark,#d49f1c)] disabled:opacity-50">{busy ? t()('Trading…') : t()('Trade')}</button>
				<p class="text-xs opacity-75">{t()('Left today: :left of :limit diamonds', { left: number(market.leftToday), limit: number(market.dailyLimit) })}</p>
			</form>
		{/if}
	</ContentCard>
</div>

<div class="col-span-12 lg:col-span-5 flex flex-col gap-4">
	{#if market}
		<ContentCard icon="currency-icon" title={t()('Rate')} subtitle={t()('Points per diamond')}>
			<p class="text-3xl font-bold">{rateText(market.rate)}</p>
			{#if market.change24h !== null}<p class="text-sm opacity-75">{t()(':change in 24 hours', { change: change(market.change24h) })}</p>{/if}
			{#if line}
				<svg viewBox={`0 0 ${W} ${H}`} class="mt-2 h-16 w-full" preserveAspectRatio="none" role="img" aria-label={t()('The rate over the last 30 days')}>
					<polyline points={line} fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round" />
				</svg>
			{/if}
			<ul class="mt-3 flex flex-col gap-1 text-sm">
				<li>{t()('Fee: :fee of what you pay, burned', { fee: share(market.feeBps / 10_000) })}</li>
				<li>{t()('The rate stays between :floor and :ceiling.', { floor: rateText(market.floor), ceiling: rateText(market.ceiling) })}</li>
				<li class="opacity-75">{t()('Buying makes diamonds dearer and selling makes them cheaper; over time the rate drifts back.')}</li>
			</ul>
		</ContentCard>
		<ContentCard icon="currency-icon" title={t()('Your trades')}>
			{#if market.trades.length === 0}
				<p class="text-sm opacity-75">{t()('No trades yet.')}</p>
			{:else}
				<ul class="flex flex-col divide-y divide-current/15 text-sm">
					{#each market.trades as trade (trade.id)}
						<li class="flex justify-between gap-2 py-1">
							<span>{trade.side === 'buy' ? t()(':in points → :out diamonds', { in: number(trade.amountIn), out: number(trade.amountOut) }) : t()(':in diamonds → :out points', { in: number(trade.amountIn), out: number(trade.amountOut) })}</span>
							<time class="opacity-75" datetime={trade.at}>{new Date(trade.at).toLocaleDateString(data.locale)}</time>
						</li>
					{/each}
				</ul>
			{/if}
		</ContentCard>
	{/if}
</div>
