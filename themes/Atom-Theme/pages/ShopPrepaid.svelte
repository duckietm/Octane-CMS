<script lang="ts">
	import { enhance } from '$app/forms';
	import ContentCard from '#theme/components/ContentCard.svelte';
	import Notice from '#theme/components/Notice.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ShopPrepaidData, ShopPrepaidForm } from '#lib/theme.ts';

	/** Vouchers and PayPal top-ups (habbo-template has its own version). */
	let { data, form }: { data: ShopPrepaidData; form: ShopPrepaidForm } = $props();
	const t = useTranslator();
</script>

<svelte:head><title>{t()('Get prepaid')} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12 md:col-span-6">
	<ContentCard icon="currency-icon" title={t()('Redeem a voucher')} subtitle={data.balance ?? ''}>
		<Notice success={form && 'success' in form ? form.success : null} error={form && 'error' in form ? form.error : null} />
		{#if data.user}
			<form method="POST" action="?/voucher" {@attach enhance()} class="flex flex-col gap-2">
				<input name="code" required maxlength="255" autocomplete="off" aria-label={t()('Redeem a voucher')} class="rounded border-4 border-gray-200 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200" />
				<button class="rounded bg-[var(--atom-accent,#eeb425)] px-4 py-2 font-semibold text-white hover:bg-[var(--atom-accent-dark,#d49f1c)]">{t()('Redeem')}</button>
			</form>
		{:else}
			<a href="/" class="font-semibold hover:underline">{t()('Log in to buy')}</a>
		{/if}
	</ContentCard>
</div>

<div class="col-span-12 md:col-span-6">
	<ContentCard icon="currency-icon" title={t()('Top up account')} subtitle={t()('Donate to :hotel', { hotel: data.site.hotelName })}>
		{#if data.user && data.paypal.enabled}
			<form method="POST" action="/paypal/start" data-sveltekit-reload class="flex flex-col gap-2">
				<input name="amount" type="number" min="1" max={data.paypal.max} step="1" required value="5" aria-label={t()('Amount')} class="rounded border-4 border-gray-200 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200" />
				<button class="rounded bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700">{t()('Donate')}</button>
			</form>
		{:else if !data.paypal.enabled}
			<p class="text-xs dark:text-gray-100">{t()('Please setup the paypal credentials to allow for top ups')}</p>
		{/if}
		{#if data.user && data.moreTopUps}<a href="/shop/topup" class="mt-2 inline-block text-sm font-semibold hover:underline dark:text-gray-100">{t()('More ways to top up')} &rarr;</a>{/if}
	</ContentCard>
</div>
