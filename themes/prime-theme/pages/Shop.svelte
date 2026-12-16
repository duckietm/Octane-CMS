<script lang="ts">
	import '../css/hubbo-commerce.css';
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ShopData, ShopForm } from '#lib/theme.ts';
	import ShopLoginWindow from '../components/ShopLoginWindow.svelte';
	import { formatNumber } from '../components/prime';

	/**
	 * The Prime shop (shop/shop.blade.php with shop/partials/package-card.blade.php): the hero with the wallet, the
	 * categories with search and sorting, the package cards (contents and the gift option in their details), and the
	 * sidebar with the PayPal top-up, the voucher and the safety tips. Guests can look around; buying opens the
	 * shop's login window, which brings them back here.
	 */
	let { data, form }: { data: ShopData; form: ShopForm } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	const number = (value: number) => formatNumber(data.locale, value);
	type Package = ShopData['packages'][number];
	type Category = ShopData['categories'][number];
	type Entry = Package['items'][number];

	// The search and the sorting live in the address (a GET form, as on the old site); the CMS sends every package.
	const search = $derived((page.url.searchParams.get('q') ?? '').trim().slice(0, 100));
	const sort = $derived(page.url.searchParams.get('sort') ?? 'recommended');
	const activeCategory = $derived(data.categories.find((category: Category) => category.slug === data.category) ?? null);
	const shopUrl = (slug: string | null, keep = true) => {
		const query = new URLSearchParams();
		if (keep && sort !== 'recommended') query.set('sort', sort);
		const base = slug ? `/shop/${encodeURIComponent(slug)}` : '/shop';
		return query.size ? `${base}?${query}` : base;
	};

	const articles = $derived.by(() => {
		const needle = search.toLowerCase();
		const found = needle
			? data.packages.filter((item: Package) => [item.name, item.description ?? '', ...item.items.map((entry: Entry) => entry.name)].some((text: string) => text.toLowerCase().includes(needle)))
			: [...data.packages];
		if (sort === 'price_asc') found.sort((a: Package, b: Package) => a.price - b.price);
		else if (sort === 'price_desc') found.sort((a: Package, b: Package) => b.price - a.price);
		else if (sort === 'name') found.sort((a: Package, b: Package) => a.name.localeCompare(b.name, data.locale));
		return found;
	});

	const stats = $derived({ packages: data.packages.length, categories: data.categories.length, giftable: data.packages.filter((item: Package) => item.giftable).length });
	const categoryCount = (id: number) => data.packages.filter((item: Package) => item.categoryId === id).length;

	/** An amount of cents in the shop's money, as the number and the symbol apart ("12,50" and "€"). */
	const priceParts = (cents: number) => {
		const parts = new Intl.NumberFormat(data.locale, { style: 'currency', currency: data.currency }).formatToParts(cents / 100);
		return {
			amount: parts.filter((part) => part.type !== 'currency').map((part) => part.value).join('').trim(),
			symbol: parts.find((part) => part.type === 'currency')?.value ?? data.currency
		};
	};
	const priceRange = $derived(data.packages.length ? { minimum: priceParts(Math.min(...data.packages.map((item: Package) => item.price))), maximum: priceParts(Math.max(...data.packages.map((item: Package) => item.price))) } : null);

	const limit = (text: string, size: number) => (text.length > size ? `${text.slice(0, size).trimEnd()}…` : text);
	const amountOf = (entry: Entry) => (entry.quantity > 1 ? `${number(entry.quantity)}× ${entry.name}` : entry.name);
	const typeIcon: Record<string, string> = { currency: '◆', furniture: '▦', badge: '★', rank: '♛' };
	const typeLabel = $derived<Record<string, string>>({ currency: t('Hotel currency'), furniture: t('Furniture'), badge: t('Badge'), rank: t('Hotel rank') });
	const soldOut = (item: Package) => item.stock !== null && item.stock <= 0;

	// What the forms answered (the buy and voucher actions), or where PayPal sent the player back from.
	const success = $derived(form && 'success' in form ? form.success : !form && data.paypal.result === 'completed' ? t('Transaction successful') : null);
	const failure = $derived(
		form && 'error' in form
			? form.error
			: !form && data.paypal.result
				? (({
						completed: null,
						pending: t('Your payment is still being verified. Your balance will update automatically.'),
						failed: t('Something went wrong, please try again later'),
						cancelled: t('You have canceled the transaction'),
						amount: t('Choose an amount between 1 and :max.', { max: data.paypal.max }),
						busy: t('Too many attempts. Please wait a minute and try again.'),
						unavailable: t('Please setup the paypal credentials to allow for top ups')
					}) as Record<string, string | null>)[data.paypal.result]
				: null
	);

	// Which form answered: the voucher's answer shows in its panel, a purchase's above the shop (scrolled to).
	let source = $state<'buy' | 'voucher'>('buy');
	let message = $state<HTMLElement>();
	let busy = $state<number | null>(null);
	const purchase = (item: Package) => (({ cancel, formData }: { cancel: () => void; formData: FormData }) => {
		const receiver = String(formData.get('receiver') ?? '').trim();
		const question = receiver ? t('Really buy “:name” for :username?', { name: item.name, username: receiver }) : t('Really buy “:name”?', { name: item.name });
		if (!confirm(question)) {
			cancel();
			return;
		}
		busy = item.id;
		source = 'buy';
		return async ({ update }: { update: () => Promise<void> }) => {
			busy = null;
			await update();
			message?.scrollIntoView({ behavior: 'smooth', block: 'center' });
		};
	}) as Parameters<typeof enhance>[1];

	/** One package's details open at a time (the old shop's script). */
	const onlyOne = (event: Event) => {
		const details = event.currentTarget as HTMLDetailsElement;
		if (!details.open) return;
		for (const other of document.querySelectorAll<HTMLDetailsElement>('.hp-commerce-package__details[open]')) if (other !== details) other.open = false;
	};

	// The shop's login window for guests; after logging in the player comes back to this page.
	let loginOpen = $state(false);
	const openLogin = (event?: Event) => {
		event?.preventDefault();
		loginOpen = true;
	};

	const methods = $derived([
		{ name: 'PayPal', icon: 'P', active: data.paypal.enabled, label: data.paypal.enabled ? t('Available') : t('Not available'), target: '#commerce-paypal' },
		{ name: t('Voucher'), icon: '◇', active: true, label: t('Available'), target: '#commerce-voucher' }
	]);
</script>

<svelte:head><title>{t(':hotel Shop', { hotel })}</title></svelte:head>

{#snippet price(cents: number)}
	{@const parts = priceParts(cents)}{parts.amount} <span>{parts.symbol}</span>
{/snippet}

{#snippet card(item: Package)}
	{@const out = soldOut(item)}
	{@const highlights = item.items.slice(0, 4)}
	<article class="hp-commerce-package hp-commerce-package--standard">
		<div class={['hp-commerce-package__visual', !item.image && 'is-placeholder']}>
			{#if item.giftable}
				<span class="hp-commerce-package__selection"><i aria-hidden="true">◇</i> {t('Giftable')}</span>
			{/if}
			{#if item.image}
				<img src={item.image} alt={item.name} loading="lazy" onerror={(event) => (event.currentTarget as HTMLElement).parentElement?.classList.add('is-placeholder')} />
			{/if}
			<span class="hp-commerce-package__fallback" aria-hidden="true"><i>{hotel.charAt(0).toUpperCase()}</i><small>PRIME</small></span>
		</div>

		<div class="hp-commerce-package__body">
			<div class="hp-commerce-package__headline">
				<div>
					<small>{t('Shop package')}</small>
					<h3>{item.name}</h3>
				</div>
				<strong>{@render price(item.price)}</strong>
			</div>

			{#if item.description}<p>{limit(item.description.trim(), 125)}</p>{/if}

			{#if highlights.length}
				<div class="hp-commerce-package__highlights">
					{#each highlights as entry, index (index)}<span>{amountOf(entry)}</span>{/each}
				</div>
			{/if}

			<div class="hp-commerce-package__status">
				{#if out}
					<span class="is-sold-out">{t('Sold out')}</span>
				{:else if item.stock !== null}
					<span class="is-missing">{t(':count left', { count: number(item.stock) })}</span>
				{:else}
					<span class="is-ready"><i></i> {t('Available')}</span>
				{/if}
			</div>

			<div class="hp-commerce-package__actions">
				{#if out}
					<button class="hp-commerce-button hp-commerce-button--disabled" type="button" disabled>{t('Sold out')} <strong>{data.prices[item.id]}</strong></button>
				{:else if !data.user}
					<button class="hp-commerce-button hp-commerce-button--primary" type="button" onclick={openLogin}>{t('Log in to buy')} <strong>{data.prices[item.id]}</strong></button>
				{:else}
					<form method="POST" action="?/buy" use:enhance={purchase(item)}>
						<input type="hidden" name="package_id" value={item.id} />
						<button class="hp-commerce-button hp-commerce-button--primary" type="submit" disabled={busy !== null}>
							{busy === item.id ? t('Buying...') : t('Buy now')} <strong>{data.prices[item.id]}</strong>
						</button>
					</form>
				{/if}
			</div>

			<details class="hp-commerce-package__details" ontoggle={onlyOne}>
				<summary>
					<span>{item.giftable ? t('Package details and gift option') : t('Package details')}</span>
					<i aria-hidden="true">＋</i>
				</summary>

				<div class="hp-commerce-package__details-content">
					<section>
						<h4>{t('Package contents')}</h4>
						<div class="hp-commerce-content-list">
							{#each item.items as entry, index (index)}
								<div>
									<span aria-hidden="true">{#if entry.image}<img src={entry.image} alt="" loading="lazy" />{:else}{typeIcon[entry.type] ?? '•'}{/if}</span>
									<p>
										<strong>{amountOf(entry)}</strong>
										<small>{typeLabel[entry.type] ?? entry.type}</small>
									</p>
								</div>
							{:else}
								<p>{item.description ?? item.name}</p>
							{/each}
						</div>
					</section>

					{#if item.limitPerUser !== null || item.minRank !== null || item.maxRank !== null}
						<section>
							<h4>{t('Good to know')}</h4>
							<ul class="hp-commerce-package__features hp-commerce-package__features--all">
								{#if item.limitPerUser !== null}<li><span aria-hidden="true">✓</span> {t('At most :count per player', { count: number(item.limitPerUser) })}</li>{/if}
								{#if item.minRank !== null}<li><span aria-hidden="true">✓</span> {t('From rank :rank', { rank: item.minRank })}</li>{/if}
								{#if item.maxRank !== null}<li><span aria-hidden="true">✓</span> {t('Up to rank :rank', { rank: item.maxRank })}</li>{/if}
							</ul>
						</section>
					{/if}

					{#if item.giftable && !out}
						<section class="hp-commerce-gift">
							<h4>{t('Give this package as a gift')}</h4>
							{#if data.user}
								<form method="POST" action="?/buy" use:enhance={purchase(item)}>
									<input type="hidden" name="package_id" value={item.id} />
									<label for={`commerce-receiver-${item.id}`}>{t('Receiver')}</label>
									<input id={`commerce-receiver-${item.id}`} name="receiver" type="text" maxlength="50" placeholder={t('Exact username')} required />
									<button class="hp-commerce-button" type="submit" disabled={busy !== null}>{t('Give as a gift')}</button>
								</form>
							{:else}
								<button class="hp-commerce-button" type="button" onclick={openLogin}>{t('Log in to buy')}</button>
							{/if}
						</section>
					{/if}
				</div>
			</details>
		</div>
	</article>
{/snippet}

<section class="hp-commerce hp-prime-page">
	<header class="hp-commerce-hero">
		<div class="hp-commerce-hero__copy">
			<span class="hp-commerce-kicker">{t(':hotel Prime Commerce', { hotel })}</span>
			<h1>{t('Special packages for your')} <em>{t(':hotel experience.', { hotel })}</em></h1>
			<p>{t('Discover exclusive content, visible perks and gifts for friends. Every purchase also supports running and developing :hotel.', { hotel })}</p>

			<div class="hp-commerce-hero__benefits">
				<span><i aria-hidden="true">✓</i>{t('Instant delivery')}</span>
				<span><i aria-hidden="true">✓</i>{t('Clear package contents')}</span>
				<span><i aria-hidden="true">✓</i>{t('Securely checked')}</span>
			</div>

			<div class="hp-commerce-hero__actions">
				<a class="hp-commerce-button hp-commerce-button--primary" href="#commerce-packages">{t('Discover packages')}</a>
				{#if data.user}
					<a class="hp-commerce-button" href="#commerce-balance">{t('Top up balance')}</a>
					{#if data.exchange}<a class="hp-commerce-button" href="/shop/exchange">{t('Exchange')}</a>{/if}
					<a class="hp-commerce-button" href="/shop/history">{t('My history')}</a>
				{:else}
					<a class="hp-commerce-button" href="#commerce-login" onclick={openLogin}>{t('Log in')}</a>
				{/if}
			</div>
		</div>

		<aside class="hp-commerce-wallet">
			<div class="hp-commerce-wallet__head">
				<span aria-hidden="true">{priceParts(0).symbol}</span>
				<div>
					<small>{t('Your shop balance')}</small>
					<strong>{data.balance ?? '–'}</strong>
				</div>
			</div>

			<p>{data.user ? t('Available right away for all packages and gifts.') : t('Log in to see your balance and buy packages.')}</p>

			{#if priceRange}
				<div class="hp-commerce-wallet__range">
					<span>{t('Price range')}</span>
					<strong>{priceRange.minimum.amount} – {priceRange.maximum.amount} {priceRange.maximum.symbol}</strong>
				</div>
			{/if}

			<div class="hp-commerce-wallet__stats">
				<article><span>{t('Packages')}</span><b>{number(stats.packages)}</b></article>
				<article><span>{t('Categories')}</span><b>{number(stats.categories)}</b></article>
				<article><span>{t('Giftable')}</span><b>{number(stats.giftable)}</b></article>
			</div>

			<span class="hp-commerce-wallet__secure"><i aria-hidden="true"></i> {t('Purchases are checked on the server')}</span>
		</aside>
	</header>

	{#snippet alerts()}
	{#if success}
		<div class="hp-ui-alert hp-ui-alert--success hp-commerce-message" role="status"><span class="hp-ui-alert__icon" aria-hidden="true">✓</span><div><strong>{t('Done.')}</strong><span>{success}</span></div></div>
	{/if}
	{#if failure}
		<div class="hp-ui-alert hp-ui-alert--danger hp-commerce-message" role="alert"><span class="hp-ui-alert__icon" aria-hidden="true">!</span><div><strong>{t('That did not work.')}</strong><span>{failure}</span></div></div>
	{/if}
	{/snippet}
	{#if source === 'buy' && (success || failure)}<div bind:this={message}>{@render alerts()}</div>{/if}

	<div class="hp-commerce-discovery">
		<nav class="hp-commerce-categories" aria-label={t('Shop categories')}>
			<a class={[activeCategory === null && 'is-active']} href={shopUrl(null)} aria-label={t('Show all shop packages')}>
				<span class="hp-commerce-category__icon">✦</span>
				<span>
					<strong>{t('All packages')}</strong>
					<small>{activeCategory === null ? t(':count available', { count: number(stats.packages) }) : t('The whole shop')}</small>
				</span>
			</a>

			{#each data.categories as category (category.id)}
				<a class={[activeCategory?.id === category.id && 'is-active']} href={shopUrl(category.slug)} aria-label={t('Open the shop category :name', { name: category.name })}>
					<span class={['hp-commerce-category__icon', !category.icon && 'is-fallback']}>
						{#if category.icon}
							<img src={category.icon} alt="" loading="lazy" onerror={(event) => { const image = event.currentTarget as HTMLElement; image.style.display = 'none'; image.parentElement?.classList.add('is-fallback'); }} />
						{/if}
						<i>{category.name.charAt(0).toUpperCase()}</i>
					</span>
					<span>
						<strong>{category.name}</strong>
						<small>{activeCategory === null || activeCategory.id === category.id ? t(':count packages', { count: number(categoryCount(category.id)) }) : t('Open category')}</small>
					</span>
				</a>
			{/each}
		</nav>

		<form class="hp-commerce-search" method="GET" action={activeCategory ? `/shop/${encodeURIComponent(activeCategory.slug)}` : '/shop'}>
			<label>
				<span aria-hidden="true">⌕</span>
				<input type="search" name="q" value={search} placeholder={t('Search for a package or its contents …')} autocomplete="off" aria-label={t('Search the shop packages')} />
			</label>

			<select name="sort" aria-label={t('Sort packages')}>
				<option value="recommended" selected={sort === 'recommended'}>{t('Recommended')}</option>
				<option value="price_asc" selected={sort === 'price_asc'}>{t('Price ascending')}</option>
				<option value="price_desc" selected={sort === 'price_desc'}>{t('Price descending')}</option>
				<option value="name" selected={sort === 'name'}>{t('Name A–Z')}</option>
			</select>

			<button type="submit">{t('Apply')}</button>

			{#if search !== '' || sort !== 'recommended'}
				<a href={shopUrl(activeCategory?.slug ?? null, false)}>{t('Reset')}</a>
			{/if}
		</form>
	</div>

	<div class="hp-commerce-layout">
		<div class="hp-commerce-main">
			{#if articles.length}
				<section class="hp-commerce-catalog" id="commerce-packages">
					<div class="hp-commerce-section-head">
						<div>
							<small>{activeCategory ? t('Category') : search !== '' ? t('Search results') : t('All packages')}</small>
							<h2>{activeCategory?.name || (search !== '' ? t('Matching packages') : t(':hotel Shop', { hotel }))}</h2>
							<p>{search !== '' ? t('Results for “:search”.', { search }) : t('Open a package, check what is inside and then buy it safely.')}</p>
						</div>
						<span>{articles.length === 1 ? t('1 package') : t(':count packages', { count: number(articles.length) })}</span>
					</div>

					<div class={['hp-commerce-catalog-grid hp-commerce-package-list', articles.length === 1 && 'is-single']}>
						{#each articles as item (item.id)}{@render card(item)}{/each}
					</div>
				</section>

				{#if !activeCategory && search === ''}
					<section class="hp-commerce-support hp-commerce-support--inline">
						<span aria-hidden="true">♥</span>
						<div>
							<small>{t('Building :hotel together', { hotel })}</small>
							<h2>{t('Your purchase supports the project directly.')}</h2>
							<p>{t('The shop pays for servers, infrastructure, maintenance, development and new community content.')}</p>
							<div class="hp-commerce-support__points">
								<span>{t('Server')}</span>
								<span>{t('Development')}</span>
								<span>{t('Community')}</span>
							</div>
						</div>
					</section>
				{/if}
			{:else}
				<div class="hp-commerce-empty" id="commerce-packages">
					<span aria-hidden="true">⌕</span>
					{#if data.packages.length}
						<strong>{t('No matching packages found')}</strong>
						<p>{t('Change the search term or open the whole shop again.')}</p>
						<a href="/shop">{t('Show all packages')}</a>
					{:else}
						<strong>{t('There are no packages for sale right now.')}</strong>
						<p>{t('New packages appear here as soon as the hotel offers them.')}</p>
					{/if}
				</div>
			{/if}
		</div>

		<aside class="hp-commerce-sidebar">
			{#if data.user}
				<section class="hp-commerce-panel hp-commerce-panel--balance" id="commerce-balance">
					<div class="hp-commerce-panel__head">
						<span aria-hidden="true">＋</span>
						<div>
							<small>{t('Balance')}</small>
							<h2>{t(':amount available', { amount: data.balance ?? '' })}</h2>
						</div>
					</div>

					<div class="hp-commerce-method-status">
						{#each methods as method (method.name)}
							<a class={method.active ? 'is-active' : 'is-inactive'} href={method.target} aria-label={`${method.name}: ${method.label}`}>
								<span>{method.icon}</span>
								<strong>{method.name}</strong>
								<small>{method.label}</small>
							</a>
						{/each}
					</div>

					<div id="commerce-paypal">
						{#if data.paypal.enabled}
							<!-- A plain form (no enhance): the answer sends the browser on to PayPal. -->
							<form class="hp-commerce-topup" action="/paypal/start" method="POST" data-sveltekit-reload>
								<label for="commerce-topup-amount">{t('PayPal top-up')}</label>
								<div>
									<input id="commerce-topup-amount" name="amount" type="number" min="1" max={data.paypal.max} step="1" value="5" required />
									<span>{priceParts(0).symbol}</span>
								</div>
								<button class="hp-commerce-button hp-commerce-button--primary" type="submit">{t('Top up with PayPal')}</button>
							</form>
						{:else}
							<div class="hp-commerce-panel__notice">
								<span aria-hidden="true">○</span>
								<p>{t('PayPal top-ups are not available right now. Vouchers can still be used.')}</p>
							</div>
						{/if}
					</div>
				</section>

				<section class="hp-commerce-panel" id="commerce-voucher">
					<div class="hp-commerce-panel__head">
						<span aria-hidden="true">◇</span>
						<div>
							<small>{t('Voucher')}</small>
							<h2>{t('Redeem a code')}</h2>
						</div>
					</div>

					{#if source === 'voucher'}{@render alerts()}{/if}
					<form class="hp-commerce-voucher" action="?/voucher" method="POST" use:enhance={() => { source = 'voucher'; }}>
						<label for="commerce-voucher-code">{t('Voucher code')}</label>
						<input id="commerce-voucher-code" name="code" type="text" maxlength="255" placeholder={t('Enter the code')} autocomplete="off" required />
						<button class="hp-commerce-button" type="submit">{t('Redeem voucher')}</button>
					</form>
				</section>
			{:else}
				<section class="hp-commerce-panel hp-commerce-panel--balance" id="commerce-balance">
					<div class="hp-commerce-panel__head">
						<span aria-hidden="true">＋</span>
						<div>
							<small>{t('Balance')}</small>
							<h2>{t('Log in to buy')}</h2>
						</div>
					</div>
					<div class="hp-commerce-panel__notice">
						<span aria-hidden="true">○</span>
						<p>{t('Log in to top up your balance, redeem vouchers and buy packages.')}</p>
					</div>
					<button class="hp-commerce-button hp-commerce-button--primary" type="button" onclick={openLogin}>{t('Log in')}</button>
				</section>
			{/if}

			<section class="hp-commerce-panel hp-commerce-panel--trust">
				<div class="hp-commerce-panel__head">
					<span aria-hidden="true">✓</span>
					<div>
						<small>{t('Shop safely')}</small>
						<h2>{t('Before you buy')}</h2>
					</div>
				</div>

				<ul>
					<li>{t('Check the whole package contents')}</li>
					<li>{t('Write the receiver’s name exactly')}</li>
					<li>{t('Mind your current rank for rank packages')}</li>
					<li>{t('Use the help center if there is a problem')}</li>
				</ul>

				<a href={data.user ? '/help-center' : '/help-center/rules'}>{t('Open the help center')} →</a>
			</section>
		</aside>
	</div>
</section>

{#if !data.user}
	<ShopLoginWindow {data} bind:open={loginOpen} />
{/if}

<style>
	/* .hp-commerce button { font: inherit } would win over the button look: buttons read like the link buttons. */
	.hp-commerce :global(button.hp-commerce-button) {
		font-weight: 950;
		font-size: 13px;
	}
	@media (max-width: 720px) {
		.hp-commerce :global(button.hp-commerce-button) {
			font-size: 12px;
		}
	}
	.hp-commerce-message {
		margin: 14px 0 0;
	}
	.hp-commerce-content-list img {
		max-width: 100%;
		max-height: 100%;
		object-fit: contain;
		image-rendering: pixelated;
	}
</style>
