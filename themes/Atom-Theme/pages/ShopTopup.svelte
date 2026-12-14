<script lang="ts">
	import ContentCard from '#theme/components/ContentCard.svelte';
	import Notice from '#theme/components/Notice.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ShopTopupData } from '#lib/theme.ts';

	/** Top-up packages (a price and a bonus on top) and a free amount, paid by card (Stripe) or PayPal. */
	let { data }: { data: ShopTopupData } = $props();
	const t = useTranslator();
	const none = $derived(!data.stripe.enabled && !data.paypal.enabled);
	const notice = $derived.by(() => {
		const result = data.stripe.result ?? data.paypal.result;
		if (!result) return { success: null, error: null };
		if (result === 'completed') return { success: t()('Transaction successful'), error: null };
		const errors: Record<string, string> = {
			pending: t()('Your payment is still being verified. Your balance will update automatically.'),
			failed: t()('Something went wrong, please try again later'),
			cancelled: t()('You have canceled the transaction'),
			amount: t()('Choose an amount between 1 and :max.', { max: data.paypal.max }),
			busy: t()('Too many attempts. Please wait a minute and try again.'),
			unavailable: t()('This way of paying is not available right now.')
		};
		return { success: null, error: errors[result] ?? null };
	});
</script>

<svelte:head><title>{t()('Top up account')} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12">
	<ContentCard icon="currency-icon" title={t()('Top up account')} subtitle={data.balance ?? ''}>
		<Notice success={notice.success} error={notice.error} />
		{#if !data.user}
			<a href="/" class="font-semibold hover:underline">{t()('Log in to buy')}</a>
		{:else if none}
			<p class="text-sm dark:text-gray-100">{t()('Top-ups are not available right now.')}</p>
		{:else}
			{#if data.packages.length > 0}
				<div class="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
					{#each data.packages as pack (pack.id)}
						<div class="flex flex-col gap-2 rounded border-4 border-gray-200 p-4 text-center dark:border-gray-700 dark:text-gray-100">
							<strong class="text-2xl">{pack.price}</strong>
							{#if pack.bonus}<span class="rounded bg-green-600 px-2 py-1 text-sm font-semibold text-white">{t()('+ :bonus bonus', { bonus: pack.bonus })}</span>{/if}
							<span class="text-xs">{t()('You get :total on your balance', { total: pack.total })}</span>
							{#if data.stripe.enabled}
								<form method="POST" action="/stripe/start" data-sveltekit-reload><input type="hidden" name="package" value={pack.id} /><button class="w-full rounded bg-[var(--atom-accent,#eeb425)] px-4 py-2 font-semibold text-white hover:bg-[var(--atom-accent-dark,#d49f1c)]">{t()('Pay by card')}</button></form>
							{/if}
							{#if data.paypal.enabled}
								<form method="POST" action="/paypal/start" data-sveltekit-reload><input type="hidden" name="package" value={pack.id} /><button class="w-full rounded bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700">PayPal</button></form>
							{/if}
						</div>
					{/each}
				</div>
			{/if}
			<!-- Plain forms (no enhance): the answer sends the browser on to Stripe or PayPal. -->
			<form method="POST" action={data.stripe.enabled ? '/stripe/start' : '/paypal/start'} data-sveltekit-reload class="flex flex-col gap-2 sm:flex-row sm:items-end">
				<label class="flex grow flex-col gap-1 text-sm dark:text-gray-100">
					{t()('Another amount (1 to :max)', { max: data.paypal.max })}
					<input name="amount" type="number" min="1" max={data.paypal.max} step="1" required value="5" class="rounded border-4 border-gray-200 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200" />
				</label>
				{#if data.stripe.enabled}<button class="rounded bg-[var(--atom-accent,#eeb425)] px-4 py-2 font-semibold text-white hover:bg-[var(--atom-accent-dark,#d49f1c)]">{t()('Pay by card')}</button>{/if}
				{#if data.paypal.enabled}<button formaction="/paypal/start" class="rounded bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700">PayPal</button>{/if}
			</form>
			<p class="mt-3 text-xs dark:text-gray-300">{t()('Card payments are handled by Stripe; the hotel never sees your card number.')}</p>
		{/if}
	</ContentCard>
</div>
