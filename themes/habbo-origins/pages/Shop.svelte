<script lang="ts">
	import ShopPicture from '#lib/components/ShopPicture.svelte';
	import { enhance } from '$app/forms';
	import ShopSide from '../components/ShopSide.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ShopData, ShopForm } from '#lib/theme.ts';

	/**
	 * habbo-origins' shop: the balance, voucher field and categories on the left, the packages as Origins boxes (yellow
	 * title bar, paper body, green Buy button) on the right. Same forms and actions as Atom's shop.
	 */
	let { data, form }: { data: ShopData; form: ShopForm } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	let giftFor = $state<number | null>(null);
	let busy = $state<number | null>(null);
	const typeIcon: Record<string, string> = { currency: '💰', furniture: '🪑', badge: '🏅', rank: '⭐' };
	const paypalNotes = $derived<Record<string, string | null>>({
		completed: null,
		pending: t('Your payment is still being verified. Your balance will update automatically.'),
		failed: t('Something went wrong, please try again later'),
		cancelled: t('You have canceled the transaction'),
		amount: t('Choose an amount between 1 and :max.', { max: data.paypal.max }),
		busy: t('Too many attempts. Please wait a minute and try again.'),
		unavailable: t('Please setup the paypal credentials to allow for top ups')
	});
</script>

<svelte:head><title>{t(':hotel Shop', { hotel })}</title></svelte:head>

<div class="ho-shop">
	<ShopSide balance={data.balance} categories={data.categories} current={data.category} />

	<div class="ho-shop-main">
		<h1 class="ho-title ho-title-big">{t(':hotel Shop', { hotel })}</h1>
		<p class="ho-shop-intro">
			{t('Purchase :hotel items', { hotel })}
			{#if data.balance !== null}· <a href="/shop/prepaid">{t('Top up account')}</a>{/if}
		</p>

		{#if form && 'success' in form}<p class="ho-notice ho-notice-ok" role="status">{form.success}</p>{/if}
		{#if form && 'error' in form}<p class="ho-notice ho-notice-error" role="alert">{form.error}</p>{/if}
		{#if !form && data.paypal.result}
			{#if data.paypal.result === 'completed'}<p class="ho-notice ho-notice-ok" role="status">{t('Transaction successful')}</p>
			{:else if paypalNotes[String(data.paypal.result)]}<p class="ho-notice ho-notice-error" role="alert">{paypalNotes[String(data.paypal.result)]}</p>{/if}
		{/if}

		{#if data.packages.length === 0}
			<p class="ho-shop-empty">{t('There are no packages for sale right now.')}</p>
		{:else}
			<div class="ho-shop-grid">
				{#each data.packages as item (item.id)}
					<article class="ho-shop-package">
						<h2 class="ho-shop-package-title">{item.name}</h2>
						<div class="ho-shop-package-body">
							<div class="ho-shop-package-top">
								<span class="ho-shop-package-image">
									<ShopPicture src={item.image} icon={item.icon}><img src="/themes/habbo-origins/furni.png" alt="" /></ShopPicture>
								</span>
								<p class="ho-shop-price">{data.prices[item.id]}</p>
							</div>
							{#if item.description}<p class="ho-shop-description">{item.description}</p>{/if}
							<ul class="ho-shop-contents">
								{#each item.items as entry, index (index)}
									<li>
										<ShopPicture src={entry.image} icon={entry.icon}><span aria-hidden="true">{typeIcon[entry.type] ?? '•'}</span></ShopPicture>
										{entry.quantity > 1 ? `${entry.quantity}× ` : ''}{entry.name}
									</li>
								{/each}
							</ul>
							{#if item.stock !== null}<p class="ho-shop-stock">{t(':count left', { count: item.stock })}</p>{/if}
							{#if !data.user}
								<a href="/login?next=/shop" class="ho-button ho-button-green ho-shop-buy">{t('Log in to buy')}</a>
							{:else}
								<form
									method="POST"
									action="?/buy"
									class="ho-shop-form"
									{@attach enhance(({ cancel }) => {
										if (!confirm(t('Buy :name for :price?', { name: item.name, price: data.prices[item.id] }))) {
											cancel();
											return;
										}
										busy = item.id;
										return async ({ update }) => {
											busy = null;
											await update();
										};
									})}
								>
									<input type="hidden" name="package_id" value={item.id} />
									{#if item.giftable && giftFor === item.id}
										<!-- svelte-ignore a11y_autofocus -->
										<input name="receiver" class="ho-field" placeholder={t('Username of the receiver')} aria-label={t('Username of the receiver')} maxlength="50" autofocus />
									{/if}
									<button class="ho-button ho-button-green ho-shop-buy" disabled={busy !== null}>{busy === item.id ? t('Buying...') : t('Buy')}</button>
									{#if item.giftable && giftFor !== item.id}<button type="button" class="ho-shop-gift" onclick={() => (giftFor = item.id)}>🎁 {t('Buy as a gift')}</button>{/if}
								</form>
							{/if}
						</div>
					</article>
				{/each}
			</div>
		{/if}
	</div>
</div>
