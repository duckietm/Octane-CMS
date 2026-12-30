<script lang="ts">
	import { enhance } from '$app/forms';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ShopPrepaidData, ShopPrepaidForm } from '#lib/theme.ts';

	/** habbo-origins' vouchers page: redeeming a code and topping up with PayPal, as two steel-blue Origins boxes. */
	let { data, form }: { data: ShopPrepaidData; form: ShopPrepaidForm } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
</script>

<svelte:head><title>{t('Get prepaid')} - {hotel}</title></svelte:head>

<div class="ho-shop-prepaid">
	<h1 class="ho-title ho-title-big">{t('Get prepaid')}</h1>
	{#if data.balance !== null}<p class="ho-shop-intro">{t('Your balance')}: <b>{data.balance}</b></p>{/if}

	<div class="ho-shop-boxes">
		<section class="ho-signin ho-frame" aria-labelledby="ho-voucher-title">
			<h2 id="ho-voucher-title" class="ho-signin-head">{t('Redeem a voucher')}</h2>
			<div class="ho-signin-body">
				{#if form && 'success' in form}<p class="ho-signin-ok" role="status">{form.success}</p>{/if}
				{#if form && 'error' in form}<p class="ho-signin-error" role="alert">{form.error}</p>{/if}
				{#if data.user}
					<form method="POST" action="?/voucher" {@attach enhance()}>
						<label class="ho-signin-label" for="code">{t('Code')}</label>
						<input id="code" name="code" class="ho-input" required maxlength="255" autocomplete="off" />
						<div class="ho-signin-actions"><span></span><button class="ho-button">{t('Redeem')}</button></div>
					</form>
				{:else}
					<a href="/login?next=/shop/prepaid" class="ho-button ho-button-green">{t('Log in to buy')}</a>
				{/if}
			</div>
		</section>

		<section class="ho-signin ho-frame" aria-labelledby="ho-topup-title">
			<h2 id="ho-topup-title" class="ho-signin-head">{t('Top up account')}</h2>
			<div class="ho-signin-body">
				<p class="ho-signin-text">{t('Donate to :hotel', { hotel })}</p>
				{#if !data.paypal.enabled}
					<p class="ho-signin-note">{t('Please setup the paypal credentials to allow for top ups')}</p>
				{:else if data.user}
					<!-- A plain form (no enhance): the answer sends the browser on to PayPal. -->
					<form method="POST" action="/paypal/start" data-sveltekit-reload>
						<label class="ho-signin-label" for="amount">{t('Amount')}</label>
						<input id="amount" name="amount" type="number" class="ho-input" min="1" max={data.paypal.max} step="1" required value="5" />
						<div class="ho-signin-actions"><span></span><button class="ho-button ho-button-green">{t('Donate')}</button></div>
					</form>
				{:else}
					<a href="/login?next=/shop/prepaid" class="ho-button ho-button-green">{t('Log in to buy')}</a>
				{/if}
				{#if data.user && data.moreTopUps}<p class="ho-signin-text"><a href="/shop/topup">{t('More ways to top up')} &rarr;</a></p>{/if}
			</div>
		</section>
	</div>
</div>
