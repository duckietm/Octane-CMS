<script lang="ts">
	import { formatDateTime } from '#lib/datetime.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ShopHistoryData } from '#lib/theme.ts';
	import { historyLabel } from '#lib/shopHistory.ts';

	/** What the player bought, was given, redeemed and topped up, in a 2010 box. */
	let { data }: { data: ShopHistoryData } = $props();
	const t = useTranslator();
</script>

<svelte:head><title>{t()('My history')} - {data.site.hotelName}</title></svelte:head>

<section class="classic-box classic-shop-wide">
	<h1 class="classic-box-title">{t()('My history')}</h1>
	<div class="classic-box-body">
		{#if data.balance}<p class="classic-shop-line">{t()('Your balance')}: <b>{data.balance}</b></p>{/if}
		<ul class="classic-shop-history">
			{#each data.history as entry, index (index)}
				<li>
					<span class="classic-date">{entry.at ? formatDateTime(new Date(entry.at), data.locale) : ''}</span>
					<span class="classic-shop-history-what">{historyLabel(t(), entry)}</span>
					{#if entry.price}<b>{entry.price}</b>{/if}
				</li>
			{:else}
				<li class="classic-empty">{t()('You have not bought anything yet.')} <a href="/shop">{t()('Shop')} »</a></li>
			{/each}
		</ul>
	</div>
</section>
