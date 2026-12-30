<script lang="ts">
	import { page } from '$app/state';
	import { useTranslator } from '#lib/i18n.ts';
	import type { RareValuesData } from '#lib/theme.ts';

	/**
	 * The hotel's rare price list in the hotel look: the categories as a side menu, the search in a box, and every
	 * category as a box of tiles (furni picture, name, price in credits and the other currency).
	 */
	let { data }: { data: RareValuesData } = $props();
	const t = useTranslator();
	const hotel = $derived(data.site.hotelName);

	const ICONS = '/themes/habbo-template/icons';
	/** The theme's sprite icons for the three hotel currencies, the shared icons for anything else. */
	const currencyIcon = (type: string) => (['credits', 'duckets', 'diamonds'].includes(type) ? `${ICONS}/${type}.png` : `/assets/images/icons/currency/${type}.png`);
	const path = $derived(page.url.pathname);
</script>

<svelte:head><title>{t()('Rare values')} - {hotel}</title></svelte:head>

<header class="hb-static hb-page-head">
	<h1 class="hb-condensed">{data.title ?? t()('Rare values')}</h1>
	<p>{t()('Get an overview of all of the rares on :hotel', { hotel })}</p>
</header>

<div class="rv col-span-12">
	<aside class="hb-box rv-menu">
		<header class="hb-box-head">
			<div class="min-w-0">
				<h2 class="hb-condensed">{t()('Rare categories')}</h2>
				<p>{t()('Select a category below')}</p>
			</div>
		</header>
		<nav class="hb-side-menu">
			<a href="/values" aria-current={path === '/values' ? 'page' : undefined}>{t()('All values')}</a>
			{#each data.nav as category (category.id)}
				{const href = $derived(`/values/category/${category.id}`)}
				<a {href} aria-current={path === href ? 'page' : undefined}>{category.name}</a>
			{/each}
		</nav>
	</aside>

	<div class="rv-main">
		<section class="hb-box">
			<div class="hb-box-body hb-box-flow">
				<form method="GET" action="/values" class="rv-search">
					<input name="search" value={data.search} placeholder={t()('Search for a rare')} aria-label={t()('Search for rares')} class="hb-input hb-field" />
					<button class="hb-btn hb-btn-green">{t()('Search')}</button>
				</form>
				{#if data.search && data.categories.length === 0}<p class="rv-none">{t()('It seems like there were no rares matching your search input')}</p>{/if}
			</div>
		</section>

		{#each data.categories as category (category.id)}
			<section class="hb-box">
				<header class="hb-box-head">
					<h2 class="hb-condensed">{t()('All the :category rares', { category: category.name })}</h2>
				</header>
				<div class="hb-box-body">
					<div class="rv-grid">
						{#each category.values as value (value.id)}
							<a href={`/values/${value.id}`} class="rv-tile">
								<span class="rv-pic"><img src={value.icon} alt="" loading="lazy" /></span>
								<span class="rv-name">{value.name}</span>
								{#if value.creditValue}<span class="rv-price"><img src={currencyIcon('credits')} alt={t()('Credits')} />{value.creditValue}</span>{/if}
								{#if value.currencyValue}<span class="rv-price"><img src={currencyIcon(value.currencyType)} alt={value.currencyType} />{value.currencyValue}</span>{/if}
							</a>
						{:else}
							<p class="hb-empty rv-wide">{t()('We currently have no rares listed here')}</p>
						{/each}
					</div>
				</div>
			</section>
		{/each}
	</div>
</div>

<style>
	.rv {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 20px;
		align-items: start;
	}

	@media (min-width: 768px) {
		.rv {
			grid-template-columns: 260px minmax(0, 1fr);
		}
	}

	.rv-menu .hb-side-menu a {
		padding: 10px 20px;
		overflow-wrap: anywhere;
	}

	.rv-main {
		display: flex;
		flex-direction: column;
		gap: 20px;
		min-width: 0;
	}

	.rv-search {
		display: flex;
		gap: 10px;
	}

	.rv-search .hb-input {
		flex: 1;
		min-width: 0;
	}

	.rv-search .hb-btn {
		min-height: 40px;
		padding: 0 18px;
	}

	.rv-none {
		color: #cfe9ff;
	}

	.rv-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
		gap: 12px;
	}

	@media (max-width: 420px) {
		.rv-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 8px;
		}
	}

	.rv-wide {
		grid-column: 1 / -1;
	}

	.rv-tile {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
		min-width: 0;
		padding: 12px 8px;
		border: 2px solid rgb(255 255 255 / 0.1);
		border-radius: 4px;
		background: rgb(0 0 0 / 0.18);
		text-align: center;
		color: #e6f1fb;
		transition:
			border-color 0.15s,
			transform 0.1s;
	}

	.rv-tile:hover {
		border-color: var(--hb-link);
		transform: translateY(-2px);
		text-decoration: none;
	}

	.rv-pic {
		display: flex;
		align-items: center;
		justify-content: center;
		height: 64px;
	}

	.rv-pic img {
		max-height: 64px;
		max-width: 100%;
		image-rendering: pixelated;
	}

	.rv-name {
		width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-weight: 700;
		color: #fff;
	}

	.rv-price {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 14px;
		color: #e6f1fb;
	}

	.rv-price img {
		width: 20px;
		height: 20px;
		object-fit: contain;
	}
</style>
