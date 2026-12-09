<script lang="ts">
	import Panel from '../components/Panel.svelte';
	import { formatDateTime } from '#lib/datetime.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import { historyLabel } from '#lib/shopHistory.ts';
	import type { ShopHistoryData } from '#lib/theme.ts';

	/** habbo-origins' purchase history: what the player bought, was given, redeemed and topped up, in a paper Origins box. */
	let { data }: { data: ShopHistoryData } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
</script>

<svelte:head><title>{t('My history')} - {data.site.hotelName}</title></svelte:head>

<div class="ho-shop-history">
	<Panel title={t('My history')} heading="h1">
	{#if data.balance}<p class="ho-shop-intro">{t('Your balance')}: <b>{data.balance}</b></p>{/if}
	{#if data.history.length === 0}
		<p class="ho-shop-empty">{t('You have not bought anything yet.')} <a href="/shop">{t('Shop')} »</a></p>
	{:else}
		<div class="ho-settings-table">
			<table>
				<tbody>
					{#each data.history as entry, index (index)}
						<tr>
							<td class="ho-shop-when">{entry.at ? formatDateTime(new Date(entry.at), data.locale) : ''}</td>
							<td>{historyLabel(t, entry)}</td>
							<td class="ho-shop-paid">{entry.price ?? ''}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
	</Panel>
</div>
