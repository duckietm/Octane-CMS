<script lang="ts">
	import ShopPicture from '#lib/components/ShopPicture.svelte';
	import { enhance } from '$app/forms';
	import LoginModal from '#theme/components/LoginModal.svelte';
	import ShopTabs from '#theme/components/ShopTabs.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ShopData, ShopForm } from '#lib/theme.ts';

	/**
	 * The shop: packages as banner tiles with a price ribbon, grouped by category; a tile opens its details below it
	 * (picture, price, story, what is inside, how to pay). Guests can look around; buying opens the login window.
	 */
	let { data, form }: { data: ShopData; form: ShopForm } = $props();
	const t = useTranslator();
	const hotel = $derived(data.site.hotelName);
	type Item = { name: string; image: string | null; icon: string | null; type: string; quantity: number };
	type Package = { id: number; categoryId: number | null; name: string; description: string | null; image: string | null; icon: string | null; price: number; stock: number | null; giftable: boolean; items: Item[] };
	type Category = { id: number; name: string; slug: string; icon: string | null };
	const categories = $derived(data.categories as Category[]);
	const packages = $derived(data.packages as Package[]);

	let selected = $state<number | null>(null);
	let giftFor = $state<number | null>(null);
	let busy = $state<number | null>(null);
	let login = $state(false);

	/** Categories in their order, each with its packages; packages outside a listed category close the list. */
	type Group = { key: string; title: string; packages: Package[] };
	const groups = $derived.by((): Group[] => {
		if (data.category) return [{ key: data.category, title: categories.find((each) => each.slug === data.category)?.name ?? '', packages }];

		const listed = new Set(categories.map((each) => each.id));
		const list: Group[] = categories.map((category) => ({ key: category.slug, title: category.name, packages: packages.filter((item) => item.categoryId === category.id) }));
		const rest = packages.filter((item) => item.categoryId === null || !listed.has(item.categoryId));
		if (rest.length) list.push({ key: '', title: list.length ? t()('More') : '', packages: rest });
		return list.filter((group) => group.packages.length);
	});

	/** The amount and the currency symbol apart, for the ribbon ("9.98" over "US$"). */
	const priceParts = (cents: number) => {
		const parts = new Intl.NumberFormat(data.locale, { style: 'currency', currency: data.currency }).formatToParts(cents / 100);
		return { amount: parts.filter((part) => part.type !== 'currency' && part.type !== 'literal').map((part) => part.value).join(''), symbol: parts.find((part) => part.type === 'currency')?.value ?? '' };
	};
	const toggle = (item: Package) => {
		selected = selected === item.id ? null : item.id;
		giftFor = null;
	};
	const paypalNotice = $derived(
		!form && data.paypal.result
			? ({
					completed: [true, t()('Transaction successful')],
					pending: [false, t()('Your payment is still being verified. Your balance will update automatically.')],
					failed: [false, t()('Something went wrong, please try again later')],
					cancelled: [false, t()('You have canceled the transaction')],
					amount: [false, t()('Choose an amount between 1 and :max.', { max: data.paypal.max })],
					busy: [false, t()('Too many attempts. Please wait a minute and try again.')],
					unavailable: [false, t()('Please setup the paypal credentials to allow for top ups')]
				} as Record<string, [boolean, string]>)[data.paypal.result]
			: null
	);
</script>

<svelte:head><title>{t()(':hotel Shop', { hotel })}</title></svelte:head>

{#snippet details(item: Package)}
	<div class="hb-shop-details" id={`package-${item.id}`}>
		{#if item.image}<div class="hb-shop-details-image"><ShopPicture src={item.image} icon={item.icon} /></div>{/if}
		<div class="hb-shop-details-body">
			<header class="hb-shop-details-head">
				<h3 class="hb-condensed">{item.name}</h3>
				<span class="hb-shop-details-price">{data.prices[item.id]}</span>
			</header>
			{#if item.description}<p class="hb-shop-story">{item.description}</p>{/if}
			{#if item.items.length}
				<p class="hb-shop-includes">{t()('Includes the following items:')}</p>
				<ul class="hb-shop-contents">
					{#each item.items as entry, index (index)}
						<li title={entry.name} data-count={entry.quantity > 1 ? entry.quantity : undefined}>
							<ShopPicture src={entry.image} icon={entry.icon} alt={entry.name}><span>{entry.name}</span></ShopPicture>
						</li>
					{/each}
				</ul>
			{/if}
			{#if item.stock !== null}<p class="hb-shop-stock">{t()(':count left', { count: item.stock })}</p>{/if}

			<div class="hb-shop-pay">
				<h4 class="hb-condensed">{t()('Choose how to buy')}</h4>
				<p class="hb-shop-legal">{t()('Always ask your parents or whoever pays the bills for permission first.')} {t()('What you buy is delivered straight away, so it cannot be returned once the purchase is done.')}</p>
				{#if !data.user}
					<button type="button" class="hb-btn hb-btn-green" onclick={() => (login = true)}>{t()('Buy now')}</button>
				{:else}
					<form
						method="POST"
						action="?/buy"
						class="hb-shop-buy"
						{@attach enhance(({ cancel }) => {
							if (!confirm(t()('Buy :name for :price?', { name: item.name, price: data.prices[item.id] }))) {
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
						<p class="hb-shop-method">{t()('Pay with your website balance')}{#if data.balance}: <b>{data.balance}</b>{/if}</p>
						{#if item.giftable && giftFor === item.id}
							<input name="receiver" class="hb-input" placeholder={t()('Username of the receiver')} aria-label={t()('Username of the receiver')} maxlength="50" />
						{/if}
						<div class="hb-shop-buy-row">
							<button class="hb-btn hb-btn-green" disabled={busy !== null}>{busy === item.id ? t()('Buying...') : giftFor === item.id ? t()('Buy as a gift') : t()('Buy now')}</button>
							{#if item.giftable && giftFor !== item.id}<button type="button" class="hb-shop-link" onclick={() => (giftFor = item.id)}>{t()('Buy as a gift')}</button>{/if}
							<a href="/shop/prepaid" class="hb-shop-link">{t()('Top up account')}</a>
						</div>
					</form>
				{/if}
			</div>
		</div>
	</div>
{/snippet}

<ShopTabs user={!!data.user} />

<header class="hb-shop-head">
	<h1 class="hb-title hb-condensed">{t()('Buy :hotel credits and more', { hotel })}</h1>
	{#if categories.length > 1}
		<nav class="hb-shop-filter" aria-label={t()('Categories')}>
			<a href="/shop" aria-current={!data.category ? 'page' : undefined}>{t()('All packages')}</a>
			{#each categories as category (category.id)}
				<a href={`/shop/${category.slug}`} aria-current={data.category === category.slug ? 'page' : undefined}>{#if category.icon}<img src={category.icon} alt="" />{/if}{category.name}</a>
			{/each}
		</nav>
	{/if}
</header>

<div class="hb-home hb-home-flat">
	<div class="min-w-0">
		{#if form && 'success' in form}<p class="hb-notice hb-notice-ok" role="status">{form.success}</p>{/if}
		{#if form && 'error' in form}<p class="hb-notice hb-notice-bad" role="alert">{form.error}</p>{/if}
		{#if paypalNotice}<p class={['hb-notice', paypalNotice[0] ? 'hb-notice-ok' : 'hb-notice-bad']}>{paypalNotice[1]}</p>{/if}

		{#each groups as group (group.key)}
			<section class="hb-shop-section">
				{#if group.title}<h2 class="hb-shop-section-title hb-condensed">{group.title}</h2>{/if}
				<ul class="hb-shop-grid">
					{#each group.packages as item (item.id)}
						{const price = $derived(priceParts(item.price))}
						<li class={['hb-shop-item', selected === item.id && 'hb-shop-item-open']}>
							<button type="button" class="hb-shop-tile" aria-expanded={selected === item.id} aria-controls={`package-${item.id}`} onclick={() => toggle(item)}>
								<span class="hb-shop-tile-image"><ShopPicture src={item.image} icon={item.icon}><img src="/assets/images/icons/catalog.png" alt="" data-shape="small" /></ShopPicture></span>
								<span class="hb-shop-ribbon"><b class={price.amount.length > 5 ? 'hb-shop-ribbon-small' : ''}>{price.amount}</b><small>{price.symbol}</small></span>
								<span class="hb-shop-tile-title">{item.name}</span>
							</button>
						</li>
						{#if selected === item.id}<li class="hb-shop-open">{@render details(item)}</li>{/if}
					{/each}
				</ul>
			</section>
		{:else}
			<p class="hb-empty">{t()('There are no packages for sale right now.')}</p>
		{/each}
	</div>

	<aside class="flex flex-col gap-6">
		{#if data.user}
			<section class="hb-box">
				<h3 class="hb-condensed">{t()('Your balance')}</h3>
				<div class="hb-box-body">
					<p class="hb-shop-balance">{data.balance}</p>
					<p><a href="/shop/prepaid">{t()('Redeem a voucher')}</a> · <a href="/shop/prepaid">{t()('Top up account')}</a></p>
				</div>
			</section>
		{:else}
			<section class="hb-box">
				<h3 class="hb-condensed">{t()('Login')}</h3>
				<div class="hb-box-body">
					<p class="mb-3">{t()('Log in to buy')}</p>
					<button type="button" class="hb-btn hb-btn-green" onclick={() => (login = true)}>{t()('Login')}</button>
				</div>
			</section>
		{/if}
		<section class="hb-box">
			<h3 class="hb-condensed">{t()('Info & help')}</h3>
			<div class="hb-box-body hb-shop-info">
				<p>{t()('Wondering what everything for sale is? Open a package to see what is inside.')}</p>
				<p><strong>{t()('All real ways to top up are shown here. Buying credits anywhere else can get you scammed and banned.')}</strong></p>
				<p>{t()('A question about your account or a purchase?')} <a href={data.user ? '/help-center' : '/help-center/rules'}>{t()('Help center')}</a></p>
			</div>
		</section>
	</aside>
</div>

<footer class="hb-shop-notice">
	<section>
		<h3 class="hb-condensed">{t()('Please remember')}</h3>
		<p>{t()('Always ask your parents or whoever pays the bills for permission first.')}</p>
		<p>{t()('What you buy is delivered straight away, so it cannot be returned once the purchase is done.')}</p>
	</section>
	<aside>
		<h4 class="hb-condensed">{t()(':hotel is run by:', { hotel })}</h4>
		<p>{t()('The :hotel team', { hotel })}</p>
		<a href={data.user ? '/help-center' : '/help-center/rules'}>{t()('Help center')}</a>
	</aside>
</footer>

{#if !data.user}<LoginModal providers={data.socialProviders} bind:open={login} />{/if}
