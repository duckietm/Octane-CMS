<script lang="ts">
	import { page } from '$app/state';
	import { useTranslator } from '#lib/i18n.ts';
	import type { RareValuesData } from '#lib/theme.ts';
	import { formatNumber } from '../components/prime';

	/**
	 * The rare values (rare-values.blade.php with components/rares/rare-card.blade.php): every category with its rares
	 * (credit value and currency value), the search and the category list on the side. Prime kept the old Atom cards
	 * here; they sit on the Prime design system (hp-ui) cards now.
	 */
	let { data }: { data: RareValuesData } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	const total = $derived(data.categories.reduce((sum: number, category: RareValuesData['categories'][number]) => sum + category.values.length, 0));
	const limit = (text: string, size: number) => (text.length > size ? `${text.slice(0, size)}…` : text);
	const currencyName = (type: string) => t(type.charAt(0).toUpperCase() + type.slice(1));
	const activeCategory = $derived(/^\/values\/category\/(\d+)/.exec(page.url.pathname)?.[1] ?? null);
</script>

<svelte:head><title>{data.title ?? t('Rare values')} - {hotel}</title></svelte:head>

<section class="hp-ui-page hp-rares-page hp-prime-page">
	<header class="hp-page-header">
		<div>
			<span class="hp-page-header__kicker">◆ {t('Rare values')}</span>
			<h1 class="hp-page-header__title">{data.title ?? t('Rare values')}</h1>
			<p class="hp-page-header__text">{t('Get an overview of all of the rares on :hotel', { hotel })}</p>
		</div>
		<div class="hp-page-header__actions">
			<span class="hp-ui-badge hp-ui-badge--green">{t(':count rares', { count: formatNumber(data.locale, total) })}</span>
		</div>
	</header>

	<div class="hp-ui-grid">
		<div class="hp-ui-col-9 hp-ui-stack">
			{#each data.categories as category (category.id)}
				<section class="hp-ui-card hp-ui-card--flat">
					<div class="hp-ui-card__head">
						<div>
							<span class="hp-ui-card__eyebrow">{t('Rare category')}</span>
							<h2 class="hp-ui-card__title">{category.name}</h2>
							<p class="hp-ui-card__subtitle">{t('All the :category rares', { category: category.name })}</p>
						</div>
						<span class="hp-ui-card__icon" aria-hidden="true">◆</span>
					</div>

					<div class="hp-rare-grid">
						{#each category.values as rare (rare.id)}
							<a class="hp-rare-card" href={`/values/${rare.id}`}>
								<span class="hp-rare-card__icon"><img src={rare.icon} alt="" loading="lazy" /></span>
								<span class="hp-rare-card__body">
									<strong title={rare.name}>{limit(rare.name, 20)}</strong>
									<span class="hp-rare-card__value hp-rare-card__value--credits">
										<i><img src="/themes/prime-theme/images/icons/currency/credits.png" alt="" /></i>
										<em>{rare.creditValue ?? 0} {t('credits')}</em>
									</span>
									<span class="hp-rare-card__value">
										<i><img src={`/themes/prime-theme/images/icons/currency/${rare.currencyType}.png`} alt="" onerror={(event) => ((event.currentTarget as HTMLImageElement).src = '/themes/prime-theme/images/icons/navigation/shop.png')} /></i>
										<em>{rare.currencyValue ?? 0} {currencyName(rare.currencyType)}</em>
									</span>
								</span>
							</a>
						{:else}
							<p class="hp-ui-muted">{t('We currently have no rares listed here')}</p>
						{/each}
					</div>
				</section>
			{:else}
				<div class="hp-ui-empty">
					<div>
						<div class="hp-ui-empty__icon" aria-hidden="true">◆</div>
						<h3>{t('Rare values')}</h3>
						<p>{data.search ? t('It seems like there were no rares matching your search input') : t('We currently have no rares listed here')}</p>
					</div>
				</div>
			{/each}
		</div>

		<aside class="hp-ui-col-3 hp-ui-stack hp-rares-side">
			<section class="hp-ui-card hp-ui-card--flat">
				<div class="hp-ui-card__head">
					<div>
						<span class="hp-ui-card__eyebrow">{t('Search')}</span>
						<h2 class="hp-ui-card__title">{t('Search for rares')}</h2>
					</div>
				</div>
				<form method="GET" action="/values" class="hp-ui-form">
					<div class="hp-ui-input-wrap">
						<span class="hp-ui-input-icon" aria-hidden="true">⌕</span>
						<input class="hp-ui-input" name="search" value={data.search} maxlength="100" placeholder={t('Search for a rare')} aria-label={t('Search for rares')} />
					</div>
					<button class="hp-ui-button hp-ui-button--primary hp-ui-button--full">{t('Search')}</button>
				</form>
			</section>

			<section class="hp-ui-card hp-ui-card--flat">
				<div class="hp-ui-card__head">
					<div>
						<span class="hp-ui-card__eyebrow">{t('Rare categories')}</span>
						<h2 class="hp-ui-card__title">{t('Select a category below')}</h2>
					</div>
				</div>
				<nav class="hp-rares-nav" aria-label={t('Rare categories')}>
					<a href="/values" class={[!activeCategory && !data.search && 'is-active']}>{t('All values')} <b>›</b></a>
					{#each data.nav as category (category.id)}
						<a href={`/values/category/${category.id}`} class={[activeCategory === String(category.id) && 'is-active']}>{category.name} <b>›</b></a>
					{/each}
				</nav>
			</section>
		</aside>
	</div>
</section>

<style>
	.hp-ui-empty > div {
		display: grid;
		justify-items: center;
	}
	.hp-rare-grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 12px;
	}
	.hp-rare-card {
		display: flex;
		align-items: center;
		gap: 14px;
		min-width: 0;
		padding: 14px;
		border-radius: 18px;
		background: rgba(255, 255, 255, 0.045);
		border: 1px solid rgba(255, 255, 255, 0.075);
		transition: transform 0.18s ease, border-color 0.18s ease, background 0.18s ease;
	}
	.hp-rare-card:hover {
		transform: translateY(-2px);
		border-color: rgba(var(--prime-accent-rgb), 0.25);
		background: rgba(var(--prime-accent-rgb), 0.06);
	}
	.hp-rare-card__icon {
		display: grid;
		place-items: center;
		flex: 0 0 52px;
		height: 52px;
		border-radius: 50%;
		background: rgba(var(--prime-accent-rgb), 0.09);
		border: 1px solid rgba(var(--prime-accent-rgb), 0.18);
	}
	.hp-rare-card__icon img {
		max-width: 40px;
		max-height: 40px;
		image-rendering: pixelated;
	}
	.hp-rare-card__body {
		display: grid;
		gap: 6px;
		min-width: 0;
		flex: 1;
	}
	.hp-rare-card__body strong {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: #fff;
		font-size: 14px;
		font-weight: 900;
	}
	.hp-rare-card__value {
		display: flex;
		align-items: center;
		height: 32px;
		overflow: hidden;
		border-radius: 10px;
		background: rgba(255, 255, 255, 0.06);
		color: #dfe9dd;
		font-size: 12px;
		font-weight: 800;
	}
	.hp-rare-card__value--credits {
		background: rgba(255, 204, 89, 0.13);
		color: #ffd06d;
	}
	.hp-rare-card__value i {
		display: grid;
		place-items: center;
		flex: 0 0 38px;
		height: 100%;
		background: rgba(0, 0, 0, 0.18);
	}
	.hp-rare-card__value i img {
		max-height: 18px;
	}
	.hp-rare-card__value em {
		flex: 1;
		overflow: hidden;
		padding: 0 10px;
		font-style: normal;
		text-align: center;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.hp-rares-nav {
		display: grid;
		gap: 8px;
	}
	.hp-rares-nav a {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 11px 14px;
		border-radius: 13px;
		background: rgba(255, 255, 255, 0.045);
		border: 1px solid rgba(255, 255, 255, 0.07);
		color: #dfe9dd;
		font-size: 14px;
		font-weight: 800;
		transition: background 0.18s ease, border-color 0.18s ease;
	}
	.hp-rares-nav a:hover,
	.hp-rares-nav a.is-active {
		background: rgba(var(--prime-accent-rgb), 0.12);
		border-color: rgba(var(--prime-accent-rgb), 0.24);
		color: var(--hp-green-2);
	}
	@media (max-width: 1100px) {
		.hp-rare-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media (max-width: 900px) {
		.hp-rares-side {
			grid-row: 1;
		}
	}
	@media (max-width: 560px) {
		.hp-rare-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
