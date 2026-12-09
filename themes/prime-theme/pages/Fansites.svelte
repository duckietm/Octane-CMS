<script lang="ts">
	import '../css/hubbo-news.css';
	import { useTranslator } from '#lib/i18n.ts';
	import type { FansitesData } from '#lib/theme.ts';
	import { backgroundImage } from '../components/prime';
	import { NEWS_ARTWORK } from '../components/community-1';

	/** The official fansites (website setting "fansites"; no Prime original: drawn with the Prime newsroom cards). */
	let { data }: { data: FansitesData } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	const host = (url: string) => {
		try {
			return new URL(url).host.replace(/^www\./, '');
		} catch {
			return url;
		}
	};
</script>

<svelte:head><title>{t('Official fansites')} - {hotel}</title></svelte:head>

<div class="hp-news-bg"></div>
<div class="hp-news-wrap hp-news-stack hp-prime-page">
	<section class="hp-news-hero hp-news-card-shell">
		<div class="hp-news-hero__image" style:background-image={backgroundImage(NEWS_ARTWORK)}></div>
		<div class="hp-news-hero__content">
			<div class="hp-kicker">{t(':hotel Community', { hotel })}</div>
			<h1>{t('Official fansites')}</h1>
			<p>{t('Sites made by players, for players. Find news, guides, events and more about :hotel.', { hotel })}</p>
		</div>
	</section>

	<div class="hp-panel hp-news-list">
		<h3>{t('Made by the community')}</h3>
		<h2>{t('All fansites')}</h2>
		<div class="hp-list-sub">{t(':count fansites', { count: data.fansites.length })}</div>
		<div class="hp-card-list">
			{#each data.fansites as site, index (site.url)}
				<a class="hp-news-item hp-fansite" href={site.url} target="_blank" rel="noopener noreferrer">
					<div class="hp-fansite__mark" aria-hidden="true">
						<strong>{site.name.slice(0, 1).toUpperCase()}</strong>
						<span class="hp-label">#{index + 1}</span>
					</div>
					<div>
						<h3>{site.name}</h3>
						{#if site.description}<p>{site.description}</p>{/if}
						<div class="hp-item-meta"><span>↗ {host(site.url)}</span></div>
					</div>
					<span class="hp-news-feature__cta">{t('Visit')}</span>
				</a>
			{:else}
				<div class="hp-empty">{t('There are no official fansites yet.')}</div>
			{/each}
		</div>
	</div>
</div>

<style>
	.hp-fansite {
		grid-template-columns: 120px minmax(0, 1fr) auto;
		min-height: 136px;
	}

	.hp-fansite__mark {
		position: relative;
		height: 100px;
		border-radius: 18px;
		display: grid;
		place-items: center;
		background: radial-gradient(circle at 30% 25%, rgba(var(--prime-accent-rgb), 0.28), transparent 60%), rgba(var(--prime-accent-rgb), 0.08);
		border: 1px solid rgba(var(--prime-accent-rgb), 0.18);
	}

	.hp-fansite__mark strong {
		font-size: 42px;
		font-weight: 950;
		color: var(--hp-prime);
		letter-spacing: -0.05em;
	}

	.hp-fansite__mark .hp-label {
		position: absolute;
		left: 8px;
		bottom: 8px;
	}

	.hp-fansite .hp-news-feature__cta {
		margin: 0;
	}

	@media (max-width: 980px) {
		.hp-fansite {
			grid-template-columns: 1fr;
		}

		.hp-fansite__mark {
			height: 90px;
		}
	}
</style>
