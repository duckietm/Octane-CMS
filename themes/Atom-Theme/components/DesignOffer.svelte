<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';

	type Offer = { name: string; title: string; text: string; logo: string | null; background: string | null; accent: string; offerKey: string };

	/**
	 * The live site design (housekeeping: Themes → Designs) offered to a player who decides per design: its picture,
	 * logo and message, with "Use this design" / "No thanks". Self-styled, so it fits every theme.
	 */
	let { offer }: { offer: Offer } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const COLOR = /^#[0-9a-fA-F]{6}$/;
	const accent = $derived(COLOR.test(offer.accent) ? offer.accent : '#f5b800');
</script>

<section class="dso" style:--dso-accent={accent} style:background-image={offer.background ? `linear-gradient(90deg, rgb(0 0 0 / 0.78), rgb(0 0 0 / 0.35)), url(${JSON.stringify(offer.background)})` : undefined} aria-label={offer.title || offer.name}>
	{#if offer.logo}<img class="dso-logo" src={offer.logo} alt="" />{/if}
	<div class="dso-body">
		<span class="dso-kicker">🎨 {t('New design')} · {offer.name}</span>
		{#if offer.title}<strong class="dso-title">{offer.title}</strong>{/if}
		{#if offer.text}<p class="dso-text">{offer.text}</p>{/if}
		<form method="POST" action="/user/design?/answer" class="dso-actions">
			<input type="hidden" name="offer" value={offer.offerKey} />
			<input type="hidden" name="back" value="/user/me" />
			<button name="answer" value="accept" class="dso-btn dso-yes">{t('Use this design')}</button>
			<button name="answer" value="decline" class="dso-btn dso-no">{t('No thanks')}</button>
		</form>
	</div>
</section>

<style>
	.dso {
		display: flex;
		align-items: center;
		gap: 14px;
		padding: 14px;
		border: 2px solid #0d2a4a;
		border-radius: 10px;
		background: linear-gradient(90deg, #174a7c, #2f7fc0) center / cover no-repeat;
		box-shadow: 0 3px 0 rgb(0 0 0 / 0.25);
		color: #fff;
	}
	.dso-logo {
		flex: 0 0 auto;
		max-width: 120px;
		max-height: 70px;
		object-fit: contain;
	}
	.dso-body {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.dso-kicker {
		display: block;
		color: var(--dso-accent) !important;
		font-size: 11px;
		font-weight: 900;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}
	.dso-title {
		display: block;
		margin-top: 2px;
		font-size: 17px;
		font-weight: 900;
		line-height: 1.2;
		text-shadow: 0 2px 0 rgb(0 0 0 / 0.35);
	}
	.dso-text {
		margin: 4px 0 0;
		font-size: 13px;
		line-height: 1.35;
		opacity: 0.92;
	}
	.dso-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-top: 10px;
	}
	.dso-btn {
		padding: 6px 14px;
		border: 2px solid #0d2a4a;
		border-radius: 8px;
		box-shadow: inset 0 -3px 0 rgb(0 0 0 / 0.18);
		font-weight: 900;
		cursor: pointer;
	}
	.dso-yes {
		background: linear-gradient(180deg, #7fd36d, #3a8f2e);
		color: #fff;
		text-shadow: 0 1px 0 rgb(0 0 0 / 0.3);
	}
	.dso-no {
		background: #f3f1ea;
		color: #1d1d1d;
	}
	.dso-btn:hover {
		filter: brightness(1.06);
	}
	@media (max-width: 480px) {
		.dso {
			flex-direction: column;
			align-items: flex-start;
		}
	}
</style>
