<script lang="ts">
	import '../css/hubbo-commerce.css';
	import { enhance } from '$app/forms';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ShopPrepaidData, ShopPrepaidForm } from '#lib/theme.ts';
	import ShopLoginWindow from '../components/ShopLoginWindow.svelte';

	/**
	 * Vouchers (prepaid codes) and PayPal top-ups in the Prime commerce look: the hero and the balance, voucher and
	 * safety panels of shop/shop.blade.php, side by side. Guests are asked to log in (the shop's login window).
	 */
	let { data, form }: { data: ShopPrepaidData; form: ShopPrepaidForm } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);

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

<svelte:head><title>{t('Get prepaid')} - {hotel}</title></svelte:head>

<section class="hp-commerce hp-prime-page">
	<header class="hp-commerce-hero">
		<div class="hp-commerce-hero__copy">
			<span class="hp-commerce-kicker">{t(':hotel Prime Commerce', { hotel })}</span>
			<h1>{t('Top up your balance')} <em>{t('in seconds.')}</em></h1>
			<p>{t('Redeem a voucher or top up with PayPal. Your balance is available right away for all packages and gifts.')}</p>

			<div class="hp-commerce-hero__benefits">
				<span><i aria-hidden="true">✓</i>{t('Instant delivery')}</span>
				<span><i aria-hidden="true">✓</i>{t('Securely checked')}</span>
			</div>

			<div class="hp-commerce-hero__actions">
				<a class="hp-commerce-button hp-commerce-button--primary" href="/shop">{t('Discover packages')}</a>
				{#if data.user}
					<a class="hp-commerce-button" href="/shop/history">{t('My history')}</a>
				{:else}
					<a class="hp-commerce-button" href="#commerce-login" onclick={openLogin}>{t('Log in')}</a>
				{/if}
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
			<p>{data.user ? t('Available right away for all packages and gifts.') : t('Log in to see your balance and buy packages.')}</p>
			<span class="hp-commerce-wallet__secure"><i aria-hidden="true"></i> {t('Purchases are checked on the server')}</span>
		</aside>
	</header>

	{#if success}
		<div class="hp-ui-alert hp-ui-alert--success hp-commerce-message" role="status"><span class="hp-ui-alert__icon" aria-hidden="true">✓</span><div><strong>{t('Done.')}</strong><span>{success}</span></div></div>
	{/if}
	{#if failure}
		<div class="hp-ui-alert hp-ui-alert--danger hp-commerce-message" role="alert"><span class="hp-ui-alert__icon" aria-hidden="true">!</span><div><strong>{t('That did not work.')}</strong><span>{failure}</span></div></div>
	{/if}

	<div class="hp-prepaid-grid">
		{#if data.user}
			<section class="hp-commerce-panel" id="commerce-voucher">
				<div class="hp-commerce-panel__head">
					<span aria-hidden="true">◇</span>
					<div>
						<small>{t('Voucher')}</small>
						<h2>{t('Redeem a code')}</h2>
					</div>
				</div>

				<form class="hp-commerce-voucher" action="?/voucher" method="POST" use:enhance>
					<label for="commerce-voucher-code">{t('Voucher code')}</label>
					<input id="commerce-voucher-code" name="code" type="text" maxlength="255" placeholder={t('Enter the code')} autocomplete="off" required />
					<button class="hp-commerce-button hp-commerce-button--primary" type="submit">{t('Redeem voucher')}</button>
				</form>
			</section>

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
					{#if data.user && data.moreTopUps}<a class="hp-commerce-button" href="/shop/topup">{t('More ways to top up')}</a>{/if}
					{#if data.paypal.enabled}
						<!-- A plain form (no enhance): the answer sends the browser on to PayPal. -->
						<form class="hp-commerce-topup" action="/paypal/start" method="POST" data-sveltekit-reload>
							<label for="commerce-topup-amount">{t('PayPal top-up')}</label>
							<div>
								<input id="commerce-topup-amount" name="amount" type="number" min="1" max={data.paypal.max} step="1" value="5" required />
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
	</div>
</section>

{#if !data.user}
	<ShopLoginWindow {data} bind:open={loginOpen} />
{/if}

<style>
	.hp-commerce :global(button.hp-commerce-button) {
		font-weight: 950;
		font-size: 13px;
	}
	.hp-commerce-message {
		margin: 22px 0 0;
	}
	.hp-prepaid-grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 14px;
		align-items: start;
		margin-top: 22px;
	}
	@media (max-width: 1000px) {
		.hp-prepaid-grid {
			grid-template-columns: 1fr;
		}
	}
	@media (max-width: 720px) {
		.hp-commerce :global(button.hp-commerce-button) {
			font-size: 12px;
		}
	}
</style>
