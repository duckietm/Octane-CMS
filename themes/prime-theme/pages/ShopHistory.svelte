<script lang="ts">
	import '../css/hubbo-commerce.css';
	import { useTranslator } from '#lib/i18n.ts';
	import { historyLabel } from '#lib/shopHistory.ts';
	import type { ShopHistoryData } from '#lib/theme.ts';
	import { formatDate, formatNumber } from '../components/prime';

	/**
	 * The shop history in the Prime commerce look (the old shop had no page of its own for it: the hero and panels of
	 * shop/shop.blade.php). What the player bought, was given, redeemed and topped up; players only.
	 */
	let { data }: { data: ShopHistoryData } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	const number = (value: number) => formatNumber(data.locale, value);
	const counts = $derived({
		purchases: data.history.filter((entry: ShopHistoryData['history'][number]) => entry.kind === 'purchase' || entry.kind === 'gift-sent').length,
		gifts: data.history.filter((entry: ShopHistoryData['history'][number]) => entry.kind === 'gift-received').length,
		topups: data.history.filter((entry: ShopHistoryData['history'][number]) => entry.kind === 'voucher' || entry.kind === 'topup').length
	});
	const icon: Record<string, string> = { purchase: '✦', 'gift-sent': '◇', 'gift-received': '♥', voucher: '◆', topup: '＋' };
	const when = (at: string | null) => formatDate(data.locale, at, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
</script>

<svelte:head><title>{t('My history')} - {hotel}</title></svelte:head>

<section class="hp-commerce hp-prime-page">
	<header class="hp-commerce-hero">
		<div class="hp-commerce-hero__copy">
			<span class="hp-commerce-kicker">{t(':hotel Prime Commerce', { hotel })}</span>
			<h1>{t('Your purchases')} <em>{t('at a glance.')}</em></h1>
			<p>{t('Everything you bought, gave, received, redeemed and topped up in the :hotel shop.', { hotel })}</p>

			<div class="hp-commerce-hero__actions">
				<a class="hp-commerce-button hp-commerce-button--primary" href="/shop">{t('Back to the shop')}</a>
				<a class="hp-commerce-button" href="/shop/prepaid">{t('Top up balance')}</a>
			</div>
		</div>

		<aside class="hp-commerce-wallet">
			<div class="hp-commerce-wallet__head">
				<span aria-hidden="true">＋</span>
				<div>
					<small>{t('Your shop balance')}</small>
					<strong>{data.balance ?? '–'}</strong>
				</div>
			</div>

			<p>{t('Available right away for all packages and gifts.')}</p>

			<div class="hp-commerce-wallet__stats">
				<article><span>{t('Purchases')}</span><b>{number(counts.purchases)}</b></article>
				<article><span>{t('Gifts received')}</span><b>{number(counts.gifts)}</b></article>
				<article><span>{t('Top-ups')}</span><b>{number(counts.topups)}</b></article>
			</div>

			<span class="hp-commerce-wallet__secure"><i aria-hidden="true"></i> {t('Purchases are checked on the server')}</span>
		</aside>
	</header>

	<section class="hp-commerce-catalog hp-history" id="commerce-history">
		<div class="hp-commerce-section-head">
			<div>
				<small>{t('Shop history')}</small>
				<h2>{t('My history')}</h2>
				<p>{t('Newest first.')}</p>
			</div>
			<span>{data.history.length === 1 ? t('1 entry') : t(':count entries', { count: number(data.history.length) })}</span>
		</div>

		{#if data.history.length}
			<div class="hp-ui-table-wrap">
				<table class="hp-ui-table">
					<thead>
						<tr><th>{t('Date')}</th><th>{t('What')}</th><th>{t('Amount')}</th></tr>
					</thead>
					<tbody>
						{#each data.history as entry, index (index)}
							<tr>
								<td class="hp-history-date">{when(entry.at)}</td>
								<td><span class="hp-history-icon" aria-hidden="true">{icon[entry.kind] ?? '•'}</span>{historyLabel(t, entry)}</td>
								<td class="hp-history-amount">{entry.price ?? '–'}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{:else}
			<div class="hp-commerce-empty">
				<span aria-hidden="true">✦</span>
				<strong>{t('You have not bought anything yet.')}</strong>
				<p>{t('Open a package, check what is inside and then buy it safely.')}</p>
				<a href="/shop">{t('Show all packages')}</a>
			</div>
		{/if}
	</section>
</section>

<style>
	.hp-history {
		margin-top: 30px;
	}
	.hp-history-date {
		white-space: nowrap;
		color: #9eaa9f !important;
		font-size: 13px;
	}
	.hp-history-amount {
		white-space: nowrap;
		font-weight: 900;
		color: var(--prime-accent-hover, #a3e635) !important;
	}
	.hp-history-icon {
		display: inline-grid;
		place-items: center;
		width: 28px;
		height: 28px;
		margin-right: 10px;
		border-radius: 9px;
		background: rgba(var(--prime-accent-rgb), 0.1);
		color: var(--prime-accent-hover);
		font-size: 12px;
	}
	@media (max-width: 720px) {
		.hp-ui-table-wrap {
			overflow-x: auto;
		}
		.hp-ui-table {
			min-width: 520px;
		}
	}
</style>
