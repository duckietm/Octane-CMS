<script lang="ts">
	import AtomShopExchange from '../../Atom-Theme/pages/ShopExchange.svelte';
	import ShopTabs from '#theme/components/ShopTabs.svelte';
	import type { ShopExchangeData, ShopExchangeForm } from '#lib/theme.ts';

	/** The exchange (the shared page, with all its logic) under Habbo Template's shop tabs. */
	let { data, form }: { data: ShopExchangeData; form: ShopExchangeForm } = $props();
</script>

<ShopTabs user={!!data.user} />
<AtomShopExchange {data} {form} />
