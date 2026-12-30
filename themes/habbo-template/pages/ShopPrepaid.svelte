<script lang="ts">
	import { enhance } from '$app/forms';
	import LoginModal from '#theme/components/LoginModal.svelte';
	import ShopTabs from '#theme/components/ShopTabs.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ShopPrepaidData, ShopPrepaidForm } from '#lib/theme.ts';

	/** Prepaid: redeem a voucher code, or top up the website balance with PayPal. */
	let { data, form }: { data: ShopPrepaidData; form: ShopPrepaidForm } = $props();
	const t = useTranslator();
	const hotel = $derived(data.site.hotelName);
	let login = $state(false);
	let busy = $state(false);
</script>

<svelte:head><title>{t()('Get prepaid')} - {hotel}</title></svelte:head>

<ShopTabs user={!!data.user} />

<div class="hb-home hb-home-flat">
	<div class="flex min-w-0 flex-col gap-8">
		<section>
			<h1 class="hb-title hb-condensed">{t()('Redeem a voucher')}</h1>
			<p class="hb-com-lead">{t()('Got a voucher code? Enter it here and its value is added to your balance.')}</p>
			{#if form && 'success' in form}<p class="hb-notice hb-notice-ok" role="status">{form.success}</p>{/if}
			{#if form && 'error' in form}<p class="hb-notice hb-notice-bad" role="alert">{form.error}</p>{/if}
			{#if data.user}
				<form
					method="POST"
					action="?/voucher"
					class="hb-com-search"
					{@attach enhance(() => {
						busy = true;
						return async ({ update }) => {
							busy = false;
							await update();
						};
					})}
				>
					<input name="code" required maxlength="255" autocomplete="off" placeholder={t()('Voucher code')} aria-label={t()('Voucher code')} />
					<button class="hb-btn hb-btn-green" disabled={busy}>{t()('Redeem')}</button>
				</form>
			{:else}
				<button type="button" class="hb-btn hb-btn-green" onclick={() => (login = true)}>{t()('Login')}</button>
			{/if}
		</section>

		<section>
			<h2 class="hb-title hb-condensed">{t()('Top up account')}</h2>
			{#if !data.paypal.enabled}
				<p class="hb-com-lead">{t()('Topping up online is not available right now. Vouchers still work.')}</p>
			{:else if data.user}
				<p class="hb-com-lead">{t()('Add money to your website balance with PayPal, then spend it on packages in the shop.')}</p>
				<!-- A plain form (no enhance): the answer sends the browser on to PayPal. -->
				<form method="POST" action="/paypal/start" data-sveltekit-reload class="hb-com-search">
					<input name="amount" type="number" min="1" max={data.paypal.max} step="1" required value="5" aria-label={t()('Amount')} />
					<button class="hb-btn hb-btn-blue">{t()('Pay with PayPal')}</button>
				</form>
				<p class="hb-shop-legal mt-3">{t()('Always ask your parents or whoever pays the bills for permission first.')}</p>
			{:else}
				<p class="hb-com-lead">{t()('Add money to your website balance with PayPal, then spend it on packages in the shop.')}</p>
				<button type="button" class="hb-btn hb-btn-green" onclick={() => (login = true)}>{t()('Login')}</button>
			{/if}
			{#if data.user && data.moreTopUps}<p class="hb-com-lead mt-3"><a href="/shop/topup">{t()('More ways to top up')} &rarr;</a></p>{/if}
		</section>
	</div>

	<aside class="flex flex-col gap-6">
		{#if data.balance}
			<section class="hb-box">
				<h3 class="hb-condensed">{t()('Your balance')}</h3>
				<div class="hb-box-body"><p class="hb-shop-balance">{data.balance}</p></div>
			</section>
		{/if}
		<section class="hb-box">
			<h3 class="hb-condensed">{t()('Please remember')}</h3>
			<p class="hb-box-body">{t()('All real ways to top up are shown here. Buying credits anywhere else can get you scammed and banned.')}</p>
		</section>
	</aside>
</div>

{#if !data.user}<LoginModal providers={data.socialProviders} bind:open={login} />{/if}
