<script lang="ts">
	import BanAppeal from '#lib/components/BanAppeal.svelte';
	import '../css/hubbo-two-factor.css';
	import { useTranslator } from '#lib/i18n.ts';
	import type { BannedData } from '#lib/theme.ts';
	import { formatDate, timeAgo } from '../components/prime';

	/**
	 * The ban notice. Prime had no page of its own for it: this one uses the Prime login-security layout (the
	 * two-factor page) with the ban details the CMS knows: the type, the reason and when it ends.
	 */
	let { data }: { data: BannedData } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	const ban = $derived(data.ban);
	const TYPES: Record<string, string> = { account: 'Account', ip: 'IP address', super: 'Account and IP address' };
	const type = $derived(ban ? (TYPES[ban.type] ? t(TYPES[ban.type]) : ban.type) : '');
	const expires = $derived(ban ? formatDate(data.locale, ban.expires, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
	const remaining = $derived(ban ? timeAgo(data.locale, ban.expires) : '');
</script>

<svelte:head><title>{t('Banned')} - {hotel}</title></svelte:head>

<section class="hp-two-factor hp-prime-page" aria-labelledby="hp-banned-title">
	<div class="hp-two-factor__backdrop" aria-hidden="true">
		<span class="hp-two-factor__glow hp-two-factor__glow--left"></span>
		<span class="hp-two-factor__glow hp-two-factor__glow--right"></span>
		<span class="hp-two-factor__grid"></span>
	</div>

	<div class="hp-container hp-two-factor__layout">
		<aside class="hp-two-factor__intro">
			<span class="hp-two-factor__kicker hp-banned__kicker"><i></i> {t('Access restricted')}</span>
			<h1>{t('Access blocked.')}<br /><strong>{t('For the time being.')}</strong></h1>
			<p>{t('It seems like you are banned off :hotel', { hotel })}</p>

			<div class="hp-two-factor__privacy">
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-1 5h2v7h-2V7Zm0 9h2v2h-2v-2Z" /></svg>
				<span><strong>{t('A mistake?')}</strong><small>{t('If you believe this is a mistake, please reach out to one of our staff members through our Discord server!')}</small></span>
			</div>
		</aside>

		<div class="hp-two-factor__card">
			<span class="hp-two-factor__card-glow" aria-hidden="true"></span>

			<header class="hp-two-factor__card-head">
				<span class="hp-two-factor__shield hp-banned__shield" aria-hidden="true">
					<svg viewBox="0 0 24 24"><path d="M12 2 20 5v6c0 5.2-3.2 9.2-8 11-4.8-1.8-8-5.8-8-11V5l8-3Zm-3.5 6.1L7.1 9.5 9.6 12l-2.5 2.5 1.4 1.4L11 13.4l2.5 2.5 1.4-1.4-2.5-2.5 2.5-2.5-1.4-1.4L11 10.6 8.5 8.1Z" /></svg>
				</span>
				<div><small>{hotel}</small><h2 id="hp-banned-title">{t('Banned')}</h2></div>
			</header>

			{#if ban}
				<dl class="hp-banned__details">
					<div><dt>{t('Ban type:')}</dt><dd>{type}</dd></div>
					<div><dt>{t('Ban reason:')}</dt><dd>{ban.reason}</dd></div>
					<div>
						<dt>{t('Ban expiration:')}</dt>
						<dd>{expires}{#if remaining}<small>{remaining}</small>{/if}</dd>
					</div>
				</dl>
			{/if}

			<!-- On phones the Prime stylesheet hides the note beside the card: it is repeated here. -->
			<p class="hp-banned__note">{t('If you believe this is a mistake, please reach out to one of our staff members through our Discord server!')}</p>

			<BanAppeal {data} class="hp-banned__appeal" buttonClass="hp-two-factor__submit" />

			<div class="hp-banned__actions">
				{#if data.site.discord}
					<a href={data.site.discord} target="_blank" rel="noopener" class="hp-two-factor__submit">
						<span>{t('Join discord')}</span>
						<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m13.5 5 7 7-7 7-1.4-1.4 4.6-4.6H4v-2h12.7l-4.6-4.6L13.5 5Z" /></svg>
					</a>
				{/if}
				<div class="hp-two-factor__form-footer">
					<a href="/help-center">{t('Help center')}</a>
					<img src="/themes/prime-theme/images/angry_frank.png" alt="" class="hp-banned__frank" />
				</div>
			</div>
		</div>
	</div>
</section>

<style>
	.hp-banned__kicker i {
		background: #f57880;
		box-shadow: 0 0 14px rgba(245, 120, 128, 0.6);
	}

	.hp-banned__shield {
		background: rgba(197, 47, 58, 0.14) !important;
		border-color: rgba(232, 78, 87, 0.3) !important;
	}

	.hp-banned__shield svg {
		fill: #f57880 !important;
	}

	.hp-banned__details {
		display: grid;
		gap: 9px;
		margin: 20px 0 0;
	}

	.hp-banned__details > div {
		display: grid;
		grid-template-columns: 130px minmax(0, 1fr);
		gap: 12px;
		align-items: baseline;
		padding: 13px 15px;
		border: 1px solid rgba(255, 255, 255, 0.085);
		border-radius: 14px;
		background: rgba(2, 6, 4, 0.36);
	}

	.hp-banned__details dt {
		color: #8d998e;
		font-size: 10px;
		font-weight: 900;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.hp-banned__details dd {
		margin: 0;
		color: #f3f8f1;
		font-size: 13px;
		font-weight: 750;
		overflow-wrap: anywhere;
	}

	.hp-banned__details dd small {
		display: block;
		margin-top: 3px;
		color: #8d998e;
		font-size: 10px;
		font-weight: 650;
	}

	.hp-banned__actions {
		margin-top: 20px;
	}

	.hp-banned__actions > a {
		text-decoration: none;
	}

	.hp-banned__frank {
		max-height: 54px;
		opacity: 0.85;
	}

	.hp-banned__note {
		display: none;
		margin: 16px 2px 0;
		color: #a7b2a6;
		font-size: 11px;
		line-height: 1.5;
	}

	@media (max-width: 620px) {
		.hp-banned__note {
			display: block;
		}

		.hp-banned__details > div {
			grid-template-columns: 1fr;
			gap: 4px;
		}
	}
</style>
