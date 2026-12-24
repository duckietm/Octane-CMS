<script lang="ts">
	import { enhance } from '$app/forms';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ShopPrepaidData, ShopPrepaidForm } from '#lib/theme.ts';

	/** Vouchers and PayPal top-ups, two 2010 boxes side by side. */
	let { data, form }: { data: ShopPrepaidData; form: ShopPrepaidForm } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
</script>

<svelte:head><title>{t('Get prepaid')} - {data.site.hotelName}</title></svelte:head>

<div class="classic-shop-prepaid">
	<section class="classic-box classic-box-green">
		<h1 class="classic-box-title">{t('Redeem a voucher')}</h1>
		<div class="classic-box-body classic-settings-form">
			{#if data.balance}<p class="classic-shop-line">{t('Your balance')}: <b>{data.balance}</b></p>{/if}
			{#if form && 'success' in form}<p class="classic-notice" role="status">{form.success}</p>{/if}
			{#if form && 'error' in form}<p class="classic-notice classic-notice-error" role="alert">{form.error}</p>{/if}
			{#if data.user}
				<form method="POST" action="?/voucher" {@attach enhance()} class="classic-settings-form">
					<input name="code" required maxlength="255" autocomplete="off" aria-label={t('Redeem a voucher')} />
					<button class="classic-button classic-button-orange">{t('Redeem')}</button>
				</form>
			{:else}
				<a href="/" class="classic-button classic-button-green classic-shop-buy">{t('Log in to buy')}</a>
			{/if}
		</div>
	</section>

	<section class="classic-box">
		<h2 class="classic-box-title">{t('Top up account')}</h2>
		<div class="classic-box-body classic-settings-form">
			<p class="classic-settings-lead">{t('Donate to :hotel', { hotel: data.site.hotelName })}</p>
			{#if data.user && data.paypal.enabled}
				<form method="POST" action="/paypal/start" data-sveltekit-reload class="classic-settings-form">
					<input name="amount" type="number" min="1" max={data.paypal.max} step="1" required value="5" aria-label={t('Amount')} />
					<button class="classic-button">{t('Donate')}</button>
				</form>
			{:else if !data.paypal.enabled}
				<p class="classic-empty">{t('Please setup the paypal credentials to allow for top ups')}</p>
			{/if}
			{#if data.user && data.moreTopUps}<p><a href="/shop/topup">{t('More ways to top up')} &rarr;</a></p>{/if}
		</div>
	</section>
</div>
