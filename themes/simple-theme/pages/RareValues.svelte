<script lang="ts">
	import { page } from '$app/state';
	import { useTranslator } from '#lib/i18n.ts';
	import type { RareValuesData } from '#lib/theme.ts';

	/**
	 * The rare values in the 2010 frame: the categories as the orange menu box on the left; on the right the search and
	 * every category as a box with the glossy title bar, full of rare tiles with their values.
	 */
	let { data }: { data: RareValuesData } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	const current = $derived(page.params.category ?? null);
</script>

<svelte:head><title>{data.title ?? t('Rare values')} - {hotel}</title></svelte:head>

<div class="classic-settings classic-shop">
	<div class="classic-settings-main">
		<nav class="classic-box classic-box-orange classic-settings-menu" aria-labelledby="classic-rare-categories">
			<h2 id="classic-rare-categories" class="classic-box-title">{t('Rare categories')}</h2>
			<ul>
				<li><a href="/values" aria-current={!current && !data.search ? 'page' : undefined}>{t('All values')}</a></li>
				{#each data.nav as category (category.id)}
					<li><a href={`/values/category/${category.id}`} aria-current={current === String(category.id) ? 'page' : undefined}>{category.name}</a></li>
				{/each}
			</ul>
		</nav>
	</div>

	<div class="classic-settings-main">
		<section class="classic-box">
			<h1 class="classic-box-title">{data.title ?? t('Rare values')}</h1>
			<div class="classic-box-body classic-settings-form">
				<p class="classic-settings-lead">{t('Get an overview of all of the rares on :hotel', { hotel })}</p>
				<form method="GET" action="/values" class="classic-rare-search">
					<input name="search" value={data.search} placeholder={t('Search for a rare')} aria-label={t('Search for rares')} />
					<button class="classic-button classic-button-orange">{t('Search')}</button>
				</form>
				{#if data.search && data.categories.length === 0}<p class="classic-empty">{t('It seems like there were no rares matching your search input')}</p>{/if}
			</div>
		</section>

		{#each data.categories as category (category.id)}
			<section class="classic-box">
				<h2 class="classic-box-title">{t('All the :category rares', { category: category.name })}</h2>
				<div class="classic-box-body">
					{#if category.values.length}
						<ul class="classic-rare-grid">
							{#each category.values as value (value.id)}
								<li>
									<a href={`/values/${value.id}`} class="classic-rare-tile">
										<span class="classic-rare-icon"><img src={value.icon} alt="" /></span>
										<b>{value.name}</b>
										<span class="classic-rare-prices">
											{#if value.creditValue}<span><img src="/assets/images/icons/currency/credits.png" alt={t('Credits')} />{value.creditValue}</span>{/if}
											{#if value.currencyValue}<span><img src={`/assets/images/icons/currency/${value.currencyType}.png`} alt={value.currencyType} />{value.currencyValue}</span>{/if}
										</span>
									</a>
								</li>
							{/each}
						</ul>
					{:else}
						<p class="classic-empty">{t('We currently have no rares listed here')}</p>
					{/if}
				</div>
			</section>
		{/each}
	</div>
</div>
