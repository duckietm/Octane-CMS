<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';
	import type { RareValueData } from '#lib/theme.ts';

	/** habbo-origins' page of one rare: the rare and its values in an Origins box, and who owns it beside it. */
	let { data }: { data: RareValueData } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const value = $derived(data.value);
	const currencyName = $derived(value.currencyType.charAt(0).toUpperCase() + value.currencyType.slice(1));
</script>

<svelte:head><title>{value.name} - {data.site.hotelName}</title></svelte:head>

<div class="ho-rare-page">
	<section class="ho-shop-package ho-rare-show" aria-labelledby="ho-rare-name">
		<h1 id="ho-rare-name" class="ho-shop-package-title">{value.name}</h1>
		<div class="ho-shop-package-body">
			<span class="ho-rare-icon ho-rare-icon-big"><img src={value.icon} alt="" /></span>
			<dl class="ho-rare-values">
				{#if value.creditValue}
					<div><dt><img src="/assets/images/icons/currency/credits.png" alt="" />{t('Credits')}</dt><dd>{value.creditValue}</dd></div>
				{/if}
				{#if value.currencyValue}
					<div><dt><img src={`/assets/images/icons/currency/${value.currencyType}.png`} alt="" />{t(currencyName)}</dt><dd>{value.currencyValue}</dd></div>
				{/if}
			</dl>
			<a href="/values" class="ho-rare-back">« {t('All values')}</a>
		</div>
	</section>

	<section class="ho-rare-owners" aria-labelledby="ho-rare-owners">
		<h2 id="ho-rare-owners" class="ho-title ho-title-big">{t('Who owns it')}</h2>
		<p class="ho-shop-intro">{t(':count players own this rare', { count: data.holders.length })}</p>
		{#if data.holders.length === 0}
			<p class="ho-shop-empty">{t('Nobody owns this rare yet')}</p>
		{:else}
			<ul class="ho-rare-holders">
				{#each data.holders as holder (holder.username)}
					<li>
						<span class="ho-rare-head"><img src={`${data.site.avatarImager}${holder.look}&headonly=1&size=s&direction=2&head_direction=3`} alt="" /></span>
						<a href={`/home/${encodeURIComponent(holder.username)}`}>{holder.username}</a>
						<span class="ho-rare-count">×{holder.count}</span>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
</div>
