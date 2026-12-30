<script lang="ts">
	import ShopPicture from '#lib/components/ShopPicture.svelte';
	import { enhance } from '$app/forms';
	import ContentCard from '#theme/components/ContentCard.svelte';
	import Notice from '#theme/components/Notice.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ShopData, ShopForm } from '#lib/theme.ts';

	let { data, form }: { data: ShopData; form: ShopForm } = $props();
	const t = useTranslator();
	let giftFor = $state<number | null>(null);
	let busy = $state<number | null>(null);
	const typeIcon: Record<string, string> = { currency: '💰', furniture: '🪑', badge: '🏅', rank: '⭐' };
</script>

<svelte:head><title>{t()(':hotel Shop', { hotel: data.site.hotelName })}</title></svelte:head>

<div class="col-span-12 space-y-3 md:col-span-4 lg:col-span-3">
	{#if data.balance !== null}
	<ContentCard icon="currency-icon" title={t()('Your balance')} subtitle={data.balance}>
		<form method="POST" action="?/voucher" {@attach enhance()} class="flex flex-col gap-2">
			<label for="code" class="text-sm font-semibold dark:text-gray-300">{t()('Redeem a voucher')}</label>
			<input id="code" name="code" required maxlength="255" autocomplete="off" class="rounded border-4 border-gray-200 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200" />
			<button class="rounded bg-[var(--atom-accent,#eeb425)] px-4 py-2 font-semibold text-white hover:bg-[var(--atom-accent-dark,#d49f1c)]">{t()('Redeem')}</button>
		</form>
	</ContentCard>

	<ContentCard icon="currency-icon" title={t()('Top up account')} subtitle={t()('Donate to :hotel', { hotel: data.site.hotelName })}>
		{#if data.paypal.enabled}
			<!-- A plain form (no enhance): the answer sends the browser on to PayPal. -->
			<form method="POST" action="/paypal/start" data-sveltekit-reload class="flex flex-col gap-2">
				<label for="amount" class="text-sm font-semibold dark:text-gray-300">{t()('Amount')}</label>
				<input id="amount" name="amount" type="number" min="1" max={data.paypal.max} step="1" required value="5" class="rounded border-4 border-gray-200 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200" />
				<button class="rounded border-2 border-blue-500 bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700">{t()('Donate')}</button>
			</form>
		{:else}
			<p class="text-xs dark:text-gray-100">{t()('Please setup the paypal credentials to allow for top ups')}</p>
		{/if}
	</ContentCard>
	{/if}

	{#if data.categories.length}
		<nav class="flex flex-col gap-1 rounded-lg bg-white p-2 shadow-sm dark:bg-gray-800" aria-label={t()('Categories')}>
			<a href="/shop" class={['rounded px-3 py-2 font-semibold dark:text-gray-200', !data.category ? 'bg-[var(--atom-accent,#eeb425)] text-white' : 'hover:bg-gray-100 dark:hover:bg-gray-700']}>{t()('All packages')}</a>
			{#each data.categories as category (category.id)}
				<a href={`/shop/${category.slug}`} class={['flex items-center gap-2 rounded px-3 py-2 font-semibold dark:text-gray-200', data.category === category.slug ? 'bg-[var(--atom-accent,#eeb425)] text-white' : 'hover:bg-gray-100 dark:hover:bg-gray-700']}>
					{#if category.icon}<img src={category.icon} alt="" class="h-5" />{/if}{category.name}
				</a>
			{/each}
		</nav>
	{/if}
	{#if data.user && data.exchange}
		<a href="/shop/exchange" class="block rounded-lg bg-white p-3 font-semibold shadow-sm hover:underline dark:bg-gray-800 dark:text-gray-200">{t()('Exchange points and diamonds')} &rarr;</a>
	{/if}
</div>

<div class="col-span-12 space-y-4 md:col-span-8 lg:col-span-9">
	<ContentCard icon="catalog-icon" title={t()(':hotel Shop', { hotel: data.site.hotelName })} subtitle={t()('Purchase :hotel items', { hotel: data.site.hotelName })}>
		<Notice success={form && 'success' in form ? form.success : null} error={form && 'error' in form ? form.error : null} />
		{#if !form && data.paypal.result}
			<Notice
				success={data.paypal.result === 'completed' ? t()('Transaction successful') : null}
				error={({ completed: null, pending: t()('Your payment is still being verified. Your balance will update automatically.'), failed: t()('Something went wrong, please try again later'), cancelled: t()('You have canceled the transaction'), amount: t()('Choose an amount between 1 and :max.', { max: data.paypal.max }), busy: t()('Too many attempts. Please wait a minute and try again.'), unavailable: t()('Please setup the paypal credentials to allow for top ups') } as Record<string, string | null>)[String(data.paypal.result)]}
			/>
		{/if}
		{#if data.packages.length === 0}<p class="text-gray-500">{t()('There are no packages for sale right now.')}</p>{/if}
	</ContentCard>

	<div class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
		{#each data.packages as item (item.id)}
			<article class="flex flex-col gap-3 rounded-lg bg-white p-4 shadow-sm dark:bg-gray-800 dark:text-gray-200">
				<div class="flex items-center gap-3">
					<ShopPicture src={item.image} icon={item.icon} class="h-14 w-14 object-cover object-right data-[shape=small]:object-contain" />
					<div>
						<h2 class="font-semibold">{item.name}</h2>
						<p class="text-lg font-bold text-[var(--atom-accent-dark,#d49f1c)]">{data.prices[item.id]}</p>
					</div>
				</div>
				{#if item.description}<p class="text-sm whitespace-pre-line text-gray-600 dark:text-gray-400">{item.description}</p>{/if}
				<ul class="flex flex-col gap-1 text-sm">
					{#each item.items as entry, index (index)}
						<li class="flex items-center gap-2"><ShopPicture src={entry.image} icon={entry.icon} class="h-6"><span aria-hidden="true">{typeIcon[entry.type] ?? '•'}</span></ShopPicture>{entry.quantity > 1 ? `${entry.quantity}× ` : ''}{entry.name}</li>
					{/each}
				</ul>
				{#if item.stock !== null}<p class="text-xs text-gray-500">{t()(':count left', { count: item.stock })}</p>{/if}
				{#if !data.user}
					<a href="/" class="mt-auto rounded bg-green-600 px-4 py-2 text-center font-semibold text-white hover:bg-green-700">{t()('Log in to buy')}</a>
				{:else}
				<form method="POST" action="?/buy" {@attach enhance(({ cancel }) => { if (!confirm(t()('Buy :name for :price?', { name: item.name, price: data.prices[item.id] }))) { cancel(); return; } busy = item.id; return async ({ update }) => { busy = null; await update(); }; })} class="mt-auto flex flex-col gap-2">
					<input type="hidden" name="package_id" value={item.id} />
					{#if item.giftable && giftFor === item.id}
						<input name="receiver" placeholder={t()('Username of the receiver')} aria-label={t()('Username of the receiver')} maxlength="50" class="rounded border-4 border-gray-200 text-sm dark:border-gray-700 dark:bg-gray-900" />
					{/if}
					<button disabled={busy !== null} class="rounded bg-green-600 px-4 py-2 font-semibold text-white hover:bg-green-700 disabled:opacity-60">{busy === item.id ? t()('Buying...') : t()('Buy')}</button>
					{#if item.giftable && giftFor !== item.id}<button type="button" class="text-sm hover:underline" onclick={() => (giftFor = item.id)}>{t()('Buy as a gift')}</button>{/if}
				</form>
				{/if}
			</article>
		{/each}
	</div>
</div>
