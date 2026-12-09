<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';
	import type { RareValueData } from '#lib/theme.ts';
	import { formatNumber } from '../components/prime';

	/**
	 * One rare (value.blade.php): its values and who owns it (the top 100 holders with how many they own), on the
	 * Prime design system cards.
	 */
	let { data }: { data: RareValueData } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	const value = $derived(data.value);
	const number = (amount: number) => formatNumber(data.locale, amount);
	const currencyName = (type: string) => t(type.charAt(0).toUpperCase() + type.slice(1));
</script>

<svelte:head><title>{value.name} - {hotel}</title></svelte:head>

<section class="hp-ui-page hp-rare-page hp-prime-page">
	<a href="/values" class="hp-rare-back">
		<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M19.5 12h-15m0 0l6.75 6.75M4.5 12l6.75-6.75" /></svg>
		{t('Go back to values')}
	</a>

	<header class="hp-page-header">
		<div class="hp-rare-hero">
			<span class="hp-rare-hero__icon"><img src={value.icon} alt="" /></span>
			<div>
				<span class="hp-page-header__kicker">◆ {t('Rare values')}</span>
				<h1 class="hp-page-header__title">{value.name}</h1>
				<p class="hp-page-header__text">{t('Here is a list of all the owned :value`s', { value: value.name })}</p>
			</div>
		</div>
		<div class="hp-page-header__actions hp-rare-values">
			<span class="hp-rare-value hp-rare-value--credits"><img src="/themes/prime-theme/images/icons/currency/credits.png" alt="" /> {value.creditValue ?? 0} {t('credits')}</span>
			<span class="hp-rare-value"><img src={`/themes/prime-theme/images/icons/currency/${value.currencyType}.png`} alt="" onerror={(event) => ((event.currentTarget as HTMLImageElement).src = '/themes/prime-theme/images/icons/navigation/shop.png')} /> {value.currencyValue ?? 0} {currencyName(value.currencyType)}</span>
		</div>
	</header>

	<section class="hp-ui-card hp-ui-card--flat">
		<div class="hp-ui-card__head">
			<div>
				<span class="hp-ui-card__eyebrow">{t('Who owns it')}</span>
				<h2 class="hp-ui-card__title">{value.name}</h2>
				<p class="hp-ui-card__subtitle">{t(':count players own this rare', { count: number(data.holders.length) })}</p>
			</div>
			<span class="hp-ui-card__icon" aria-hidden="true">♟</span>
		</div>

		{#if data.holders.length}
			<div class="hp-holder-grid">
				{#each data.holders as holder (holder.username)}
					<a class="hp-holder" href={`/home/${encodeURIComponent(holder.username)}`}>
						<span class="hp-holder__avatar"><img src={`${data.site.avatarImager}${holder.look}&headonly=1&direction=2&head_direction=2`} alt="" loading="lazy" /></span>
						<span class="hp-holder__body">
							<strong>{holder.username}</strong>
							<span class="hp-holder__count"><i><img src="/themes/prime-theme/images/icons/amount.png" alt="" /></i><em>{number(holder.count)} {t('owned')}</em></span>
						</span>
					</a>
				{/each}
			</div>
		{:else}
			<div class="hp-ui-empty hp-ui-empty--small">
				<div>
					<div class="hp-ui-empty__icon" aria-hidden="true">◆</div>
					<p>{t('Nobody owns this rare yet')}</p>
				</div>
			</div>
		{/if}
	</section>
</section>

<style>
	.hp-rare-back {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		margin-bottom: 16px;
		color: #dfe9dd;
		font-size: 14px;
		font-weight: 800;
		text-decoration: underline;
	}
	.hp-rare-back svg {
		width: 20px;
		height: 20px;
	}
	.hp-rare-back:hover {
		color: var(--hp-green-2);
	}
	.hp-rare-page :global(.hp-page-header) {
		align-items: center;
	}
	.hp-rare-hero {
		display: flex;
		align-items: center;
		gap: 22px;
	}
	.hp-rare-hero__icon {
		display: grid;
		place-items: center;
		flex: 0 0 auto;
		width: 96px;
		height: 96px;
		border-radius: 50%;
		background: rgba(var(--prime-accent-rgb), 0.1);
		border: 1px solid rgba(var(--prime-accent-rgb), 0.22);
		box-shadow: 0 0 40px rgba(var(--prime-accent-rgb), 0.12);
	}
	.hp-rare-hero__icon img {
		max-width: 64px;
		max-height: 64px;
		image-rendering: pixelated;
	}
	.hp-rare-values {
		flex-direction: column;
		align-items: stretch;
		min-width: 220px;
	}
	.hp-rare-value {
		display: flex;
		align-items: center;
		gap: 10px;
		height: 44px;
		padding: 0 14px;
		border-radius: 14px;
		background: rgba(255, 255, 255, 0.06);
		border: 1px solid rgba(255, 255, 255, 0.08);
		color: #dfe9dd;
		font-weight: 900;
	}
	.hp-rare-value--credits {
		background: rgba(255, 204, 89, 0.12);
		border-color: rgba(255, 204, 89, 0.24);
		color: #ffd06d;
	}
	.hp-rare-value img {
		max-height: 20px;
	}
	.hp-holder-grid {
		display: grid;
		grid-template-columns: repeat(5, minmax(0, 1fr));
		gap: 12px;
	}
	.hp-holder {
		display: flex;
		align-items: center;
		gap: 12px;
		min-width: 0;
		height: 100px;
		padding: 0 12px;
		border-radius: 18px;
		background: rgba(255, 255, 255, 0.045);
		border: 1px solid rgba(255, 255, 255, 0.075);
		transition: transform 0.18s ease, border-color 0.18s ease;
	}
	.hp-holder:hover {
		transform: translateY(-2px);
		border-color: rgba(var(--prime-accent-rgb), 0.25);
	}
	.hp-holder__avatar {
		display: grid;
		place-items: center;
		flex: 0 0 48px;
		height: 48px;
		overflow: hidden;
		border-radius: 50%;
		background: rgba(var(--prime-accent-rgb), 0.1);
	}
	/* The head sits low in a head-only picture: lift it so the whole head shows in the circle. */
	.hp-holder__avatar img {
		width: 100%;
		height: 100%;
		object-fit: none;
		object-position: center -16px;
		image-rendering: pixelated;
	}
	.hp-holder__body {
		display: grid;
		gap: 8px;
		min-width: 0;
		flex: 1;
	}
	.hp-holder__body strong {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: #fff;
	}
	.hp-holder__count {
		display: flex;
		align-items: center;
		height: 32px;
		overflow: hidden;
		border-radius: 10px;
		background: rgba(255, 204, 89, 0.13);
		color: #ffd06d;
		font-size: 12px;
		font-weight: 800;
	}
	.hp-holder__count i {
		display: grid;
		place-items: center;
		flex: 0 0 36px;
		height: 100%;
		background: rgba(0, 0, 0, 0.18);
	}
	.hp-holder__count img {
		width: 22px;
		height: 14px;
	}
	.hp-holder__count em {
		flex: 1;
		overflow: hidden;
		padding: 0 8px;
		font-style: normal;
		text-align: center;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	@media (max-width: 1200px) {
		.hp-holder-grid {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	@media (max-width: 760px) {
		.hp-holder-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.hp-rare-hero {
			flex-direction: column;
			align-items: flex-start;
		}
		.hp-rare-values {
			width: 100%;
		}
	}
	@media (max-width: 480px) {
		.hp-holder-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
