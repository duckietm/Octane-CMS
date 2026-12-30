<script lang="ts">
	import ShopPicture from '#lib/components/ShopPicture.svelte';
	import { enhance } from '$app/forms';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ShopData, ShopForm } from '#lib/theme.ts';

	/**
	 * The shop in the 2010 frame: the balance, the top-up and the categories in boxes on the left, every package a box
	 * with the glossy title bar on the right, with the green Buy button of the old hotel.
	 */
	let { data, form }: { data: ShopData; form: ShopForm } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	let giftFor = $state<number | null>(null);
	let busy = $state<number | null>(null);
	const typeIcon: Record<string, string> = { currency: '💰', furniture: '🪑', badge: '🏅', rank: '⭐' };
	const hotel = $derived(data.site.hotelName);
	const paypalNotice = $derived.by(() => {
		if (form || !data.paypal.result) return null;
		if (data.paypal.result === 'completed') return { ok: true, text: t('Transaction successful') };
		const errors: Record<string, string> = {
			pending: t('Your payment is still being verified. Your balance will update automatically.'),
			failed: t('Something went wrong, please try again later'),
			cancelled: t('You have canceled the transaction'),
			amount: t('Choose an amount between 1 and :max.', { max: data.paypal.max }),
			busy: t('Too many attempts. Please wait a minute and try again.'),
			unavailable: t('Please setup the paypal credentials to allow for top ups')
		};
		const text = errors[String(data.paypal.result)];
		return text ? { ok: false, text } : null;
	});
</script>

<svelte:head><title>{t(':hotel Shop', { hotel })}</title></svelte:head>

<div class="classic-settings classic-shop">
	<div class="classic-settings-main">
		{#if data.balance !== null}
			<section class="classic-box classic-box-green">
				<h2 class="classic-box-title">{t('Your balance')}</h2>
				<div class="classic-box-body classic-settings-form">
					<p class="classic-shop-balance">{data.balance}</p>
					<form method="POST" action="?/voucher" {@attach enhance()} class="classic-settings-form">
						<label for="code"><b>{t('Redeem a voucher')}</b></label>
						<input id="code" name="code" required maxlength="255" autocomplete="off" />
						<button class="classic-button classic-button-orange">{t('Redeem')}</button>
					</form>
				</div>
			</section>

			<section class="classic-box">
				<h2 class="classic-box-title">{t('Top up account')}</h2>
				<div class="classic-box-body classic-settings-form">
					<p class="classic-settings-lead">{t('Donate to :hotel', { hotel })}</p>
					{#if data.paypal.enabled}
						<!-- A plain form (no enhance): the answer sends the browser on to PayPal. -->
						<form method="POST" action="/paypal/start" data-sveltekit-reload class="classic-settings-form">
							<label for="amount"><b>{t('Amount')}</b></label>
							<input id="amount" name="amount" type="number" min="1" max={data.paypal.max} step="1" required value="5" />
							<button class="classic-button">{t('Donate')}</button>
						</form>
					{:else}
						<p class="classic-empty">{t('Please setup the paypal credentials to allow for top ups')}</p>
					{/if}
				</div>
			</section>
		{/if}

		{#if data.categories.length}
			<nav class="classic-box classic-box-orange classic-settings-menu" aria-labelledby="classic-shop-categories">
				<h2 id="classic-shop-categories" class="classic-box-title">{t('Categories')}</h2>
				<ul>
					<li><a href="/shop" aria-current={!data.category ? 'page' : undefined}>{t('All packages')}</a></li>
					{#each data.categories as category (category.id)}
						<li>
							<a href={`/shop/${category.slug}`} aria-current={data.category === category.slug ? 'page' : undefined}>
								{#if category.icon}<img src={category.icon} alt="" class="classic-shop-icon" />{/if}{category.name}
							</a>
						</li>
					{/each}
				</ul>
			</nav>
		{/if}
	</div>

	<div class="classic-settings-main">
		<section class="classic-box">
			<h1 class="classic-box-title">{t(':hotel Shop', { hotel })}</h1>
			<div class="classic-box-body">
				<p class="classic-settings-lead">{t('Purchase :hotel items', { hotel })}</p>
				{#if form && 'success' in form}<p class="classic-notice classic-shop-notice" role="status">{form.success}</p>{/if}
				{#if form && 'error' in form}<p class="classic-notice classic-notice-error classic-shop-notice" role="alert">{form.error}</p>{/if}
				{#if paypalNotice}<p class={['classic-notice classic-shop-notice', !paypalNotice.ok && 'classic-notice-error']} role="status">{paypalNotice.text}</p>{/if}
				{#if data.packages.length === 0}<p class="classic-empty">{t('There are no packages for sale right now.')}</p>{/if}
			</div>
		</section>

		{#if data.packages.length}
			<div class="classic-shop-packages">
				{#each data.packages as item (item.id)}
					<article class="classic-box classic-shop-package">
						<h2 class="classic-box-title">{item.name}</h2>
						<div class="classic-box-body classic-shop-package-body">
							<div class="classic-shop-package-head">
								<ShopPicture src={item.image} icon={item.icon} class="classic-shop-image" />
								<span class="classic-shop-price">{data.prices[item.id]}</span>
							</div>
							{#if item.description}<p class="classic-shop-description">{item.description}</p>{/if}
							{#if item.items.length}
								<ul class="classic-shop-items">
									{#each item.items as entry, index (index)}
										<li><ShopPicture src={entry.image} icon={entry.icon}><span aria-hidden="true">{typeIcon[entry.type] ?? '•'}</span></ShopPicture>{entry.quantity > 1 ? `${entry.quantity}× ` : ''}{entry.name}</li>
									{/each}
								</ul>
							{/if}
							{#if item.stock !== null}<p class="classic-settings-lead">{t(':count left', { count: item.stock })}</p>{/if}
							{#if !data.user}
								<a href="/" class="classic-button classic-button-green classic-shop-buy">{t('Log in to buy')}</a>
							{:else}
								<form
									method="POST"
									action="?/buy"
									class="classic-shop-buy-form"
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
										<input name="receiver" placeholder={t('Username of the receiver')} aria-label={t('Username of the receiver')} maxlength="50" />
									{/if}
									<button disabled={busy !== null} class="classic-button classic-button-green classic-shop-buy">{busy === item.id ? t('Buying...') : t('Buy')}</button>
									{#if item.giftable && giftFor !== item.id}<button type="button" class="classic-footer-button classic-shop-gift" onclick={() => (giftFor = item.id)}>🎁 {t('Buy as a gift')}</button>{/if}
								</form>
							{/if}
						</div>
					</article>
				{/each}
			</div>
		{/if}
	</div>
</div>
