<script lang="ts">
	import SectionIndex from '#lib/housekeeping/SectionIndex.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	const t = useTranslator();
</script>

<SectionIndex title={t()('Shop')} subtitle={t()('Categories, items, packages, vouchers, top-up packages, payments and the exchange.')} icon="shop" resources={data.resources} extra={[{ href: '/housekeeping/shop/topup', title: 'Top-up packages' }, { href: '/housekeeping/shop/paypal', title: 'PayPal top-ups' }, { href: '/housekeeping/shop/stripe', title: 'Stripe top-ups' }, { href: '/housekeeping/shop/exchange', title: 'Exchange' }]} />
