<script lang="ts">
	import { enhance } from '$app/forms';
	import Empty from '#lib/housekeeping/Empty.svelte';
	import Flash from '#lib/housekeeping/Flash.svelte';
	import Icon from '#lib/housekeeping/Icon.svelte';
	import PageHead from '#lib/housekeeping/PageHead.svelte';
	import Panel from '#lib/housekeeping/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ActionData, PageData } from './$types';

	/** Top-up packages: fixed prices players pay with Stripe or PayPal, with an optional bonus on their balance. */
	let { data, form }: { data: PageData; form: ActionData } = $props();
	const t = useTranslator();
	const next = $derived(data.packages.length ? Math.max(...data.packages.map((p) => p.position)) + 1 : 1);
</script>

<PageHead title={t()('Top-up packages')} subtitle={t()('Fixed amounts players pay by card (Stripe) or PayPal, with an optional bonus on top of their balance.')}>
	{#snippet actions()}<a href="/housekeeping/shop" class="hk-btn"><Icon name="back" />{t()('Shop')}</a>{/snippet}
</PageHead>
<Flash success={form && 'success' in form ? form.success : null} error={form && 'error' in form ? form.error : null} />
{#if !data.providers.stripe && !data.providers.paypal}
	<div class="hk-alert hk-alert-info mb-4"><span>{t()('Neither Stripe nor PayPal is set up, so players do not see these packages yet.')}</span></div>
{/if}

{#snippet fields(p: { priceText: string; bonusText: string; position: number; active: boolean })}
	<label class="hk-field"><span class="hk-label">{t()('Price')}</span><input name="price" value={p.priceText} required inputmode="decimal" placeholder="4.99" class="hk-input w-28" /></label>
	<label class="hk-field"><span class="hk-label">{t()('Bonus')}</span><input name="bonus" value={p.bonusText} inputmode="decimal" placeholder="0.50" class="hk-input w-28" /></label>
	<label class="hk-field"><span class="hk-label">{t()('Order')}</span><input name="position" type="number" min="0" max="10000" value={p.position} class="hk-input w-20" /></label>
	<label class="inline-flex items-center gap-1 pb-2 text-sm"><input type="checkbox" name="active" checked={p.active} />{t()('On sale')}</label>
{/snippet}

<Panel title={t()('Packages')} subtitle={t()('Prices and bonuses are in the shop currency. A payment keeps the price and bonus it started with.')}>
	{#if data.packages.length === 0}
		<Empty text={t()('No packages yet: players can still choose a free amount.')} />
	{:else}
		<ul class="flex flex-col gap-3">
			{#each data.packages as pack (pack.id)}
				<li class="hk-card flex flex-wrap items-end gap-2 p-3">
					<form method="POST" action="?/save" {@attach enhance()} class="flex flex-wrap items-end gap-2">
						<input type="hidden" name="id" value={pack.id} />
						{@render fields(pack)}
						<button class="hk-btn hk-btn-sm">{t()('Save')}</button>
					</form>
					<span class="hk-muted pb-2 text-sm">{t()(':price gives :total', { price: pack.priceMoney, total: pack.totalMoney })}</span>
					<form method="POST" action="?/delete" {@attach enhance(({ cancel }) => { if (!confirm(t()('Delete this package?'))) cancel(); })} class="ml-auto">
						<input type="hidden" name="id" value={pack.id} /><button class="hk-btn hk-btn-ghost hk-btn-sm">{t()('Delete')}</button>
					</form>
				</li>
			{/each}
		</ul>
	{/if}
	{#if data.packages.length < data.max}
		<form method="POST" action="?/save" {@attach enhance()} class="mt-4 flex flex-wrap items-end gap-2">
			{@render fields({ priceText: '', bonusText: '', position: next, active: true })}
			<button class="hk-btn hk-btn-primary hk-btn-sm"><Icon name="plus" />{t()('Add a package')}</button>
		</form>
	{/if}
</Panel>
