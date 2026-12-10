<script lang="ts">
	import { page } from '$app/state';
	import { useTranslator } from '#lib/i18n.ts';
	import type { RareValuesData } from '#lib/theme.ts';

	/**
	 * habbo-origins' rare values: the categories as the steel-blue menu on the left; on the right the search and every
	 * category as an Origins box (yellow title bar, paper body) of rare tiles with their values.
	 */
	let { data }: { data: RareValuesData } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	const current = $derived(page.params.category ?? null);
</script>

<svelte:head><title>{data.title ?? t('Rare values')} - {hotel}</title></svelte:head>

<div class="ho-shop">
	<div class="ho-shop-side">
		<nav class="ho-settings-menu ho-frame" aria-labelledby="ho-rare-categories">
			<h2 id="ho-rare-categories" class="ho-signin-head">{t('Rare categories')}</h2>
			<ul>
				<li><a href="/values" aria-current={!current && !data.search ? 'page' : undefined}>{t('All values')}</a></li>
				{#each data.nav as category (category.id)}
					<li><a href={`/values/category/${category.id}`} aria-current={current === String(category.id) ? 'page' : undefined}>{category.name}</a></li>
				{/each}
			</ul>
		</nav>
	</div>

	<div class="ho-shop-main">
		<h1 class="ho-title ho-title-big">{data.title ?? t('Rare values')}</h1>
		<p class="ho-shop-intro">{t('Get an overview of all of the rares on :hotel', { hotel })}</p>

		<form method="GET" action="/values" class="ho-rare-search" role="search">
			<input name="search" class="ho-field" value={data.search} placeholder={t('Search for a rare')} aria-label={t('Search for rares')} />
			<button class="ho-button">{t('Search')}</button>
		</form>

		{#if data.search && data.categories.length === 0}
			<p class="ho-shop-empty">{t('It seems like there were no rares matching your search input')}</p>
		{/if}

		{#each data.categories as category (category.id)}
			<section class="ho-shop-package ho-rare-category" aria-labelledby={`ho-rare-${category.id}`}>
				<h2 id={`ho-rare-${category.id}`} class="ho-shop-package-title">
					{#if category.badge}<img src={`${data.site.badgesPath}${category.badge}.gif`} alt="" />{/if}{category.name}
				</h2>
				{#if category.values.length === 0}
					<p class="ho-rare-none">{t('We currently have no rares listed here')}</p>
				{:else}
					<ul class="ho-rare-grid">
						{#each category.values as value (value.id)}
							<li>
								<a href={`/values/${value.id}`} class="ho-rare-tile">
									<span class="ho-rare-icon"><img src={value.icon} alt="" /></span>
									<b>{value.name}</b>
									<span class="ho-rare-prices">
										{#if value.creditValue}<span class="ho-rare-price"><img src="/assets/images/icons/currency/credits.png" alt={t('Credits')} />{value.creditValue}</span>{/if}
										{#if value.currencyValue}<span class="ho-rare-price"><img src={`/assets/images/icons/currency/${value.currencyType}.png`} alt={value.currencyType} />{value.currencyValue}</span>{/if}
									</span>
								</a>
							</li>
						{/each}
					</ul>
				{/if}
			</section>
		{/each}
	</div>
</div>
