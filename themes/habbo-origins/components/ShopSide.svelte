<script lang="ts">
	import { enhance } from '$app/forms';
	import { useTranslator } from '#lib/i18n.ts';

	/**
	 * The shop's left column in habbo-origins: a steel-blue box with the player's balance and the voucher field, and
	 * the categories as the settings-style menu. `voucher` is the form action that redeems a code.
	 */
	let {
		balance,
		voucher = '?/voucher',
		categories = [],
		current = null
	}: {
		balance: string | null;
		voucher?: string;
		categories?: { id: number; slug: string; name: string; icon: string | null }[];
		current?: string | null;
	} = $props();
	const translate = useTranslator();
	const t = $derived(translate());
</script>

<div class="ho-shop-side">
	{#if balance !== null}
		<section class="ho-shop-wallet ho-frame" aria-labelledby="ho-shop-wallet-title">
			<h2 id="ho-shop-wallet-title" class="ho-signin-head">{t('Your balance')}</h2>
			<div class="ho-shop-wallet-body">
				<p class="ho-shop-balance">{balance}</p>
				<form method="POST" action={voucher} {@attach enhance()} class="ho-shop-voucher">
					<label for="ho-voucher-code">{t('Redeem a voucher')}</label>
					<input id="ho-voucher-code" name="code" class="ho-input" required maxlength="255" autocomplete="off" />
					<button class="ho-button">{t('Redeem')}</button>
				</form>
			</div>
		</section>
	{/if}

	{#if categories.length}
		<nav class="ho-settings-menu ho-frame" aria-labelledby="ho-shop-categories">
			<h2 id="ho-shop-categories" class="ho-signin-head">{t('Categories')}</h2>
			<ul>
				<li><a href="/shop" aria-current={!current ? 'page' : undefined}>{t('All packages')}</a></li>
				{#each categories as category (category.id)}
					<li>
						<a href={`/shop/${category.slug}`} aria-current={current === category.slug ? 'page' : undefined}>
							{#if category.icon}<img src={category.icon} alt="" class="ho-shop-category-icon" />{/if}{category.name}
						</a>
					</li>
				{/each}
			</ul>
		</nav>
	{/if}
</div>
