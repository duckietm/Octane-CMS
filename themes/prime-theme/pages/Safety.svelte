<script lang="ts">
	import '../components/help-prime.css';
	import { page } from '$app/state';
	import { useTranslator } from '#lib/i18n.ts';
	import { PLAYING_TABS } from '#lib/playing.ts';
	import { SAFETY_TIPS } from '#lib/safety.ts';
	import type { LayoutData } from '#lib/theme.ts';

	/**
	 * The safety tips in the Prime text-page look (privacy.blade.php): the hero with the Playing tabs, the contents on
	 * the side and one card per tip. The Prime theme came with pictures for tips 1, 2, 5, 6 and 7.
	 */
	let { data }: { data: LayoutData } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	const PICTURES: Record<number, string> = { 1: 'safety_tips_1.png', 2: 'safety_tips_2.png', 5: 'safety_tips_5.png', 6: 'safety_tips_6.png', 7: 'safety_tips_7.png' };
</script>

<svelte:head><title>{t('Safety tips')} - {hotel}</title></svelte:head>

<section class="hubbo-legal-page hp-prime-page">
	<div class="hubbo-legal-page__bg" aria-hidden="true"></div>
	<div class="hubbo-legal-shell">
		<header class="hubbo-legal-hero">
			<span class="hubbo-legal-eyebrow"><span></span> {t('Safety')}</span>
			<h1>{t('Safety tips')}</h1>
			<p>{t('These are our top 7 tips for staying safe and secure on the internet!')}</p>
			<nav class="hubbo-legal-meta" aria-label={t('Playing')}>
				{#each PLAYING_TABS as tab (tab.href)}
					<a href={tab.href} class={[page.url.pathname === tab.href && 'is-active']} aria-current={page.url.pathname === tab.href ? 'page' : undefined}>{t(tab.label, { hotel })}</a>
				{/each}
			</nav>
		</header>

		<div class="hubbo-legal-layout">
			<aside class="hubbo-legal-nav">
				<strong>{t('Contents')}</strong>
				{#each SAFETY_TIPS as tip, index (tip.title)}
					<a href={`#tip-${index + 1}`}>{index + 1}. {t(tip.title, { hotel })}</a>
				{/each}
			</aside>

			<div class="hubbo-legal-stack">
				{#each SAFETY_TIPS as tip, index (tip.title)}
					<article id={`tip-${index + 1}`} class="hubbo-legal-card">
						{#if PICTURES[index + 1]}<img class="is-right" src={`/themes/prime-theme/images/help-center/${PICTURES[index + 1]}`} alt="" loading="lazy" />{/if}
						<div class="hubbo-legal-tip">
							<span class="hubbo-legal-tip__number">{index + 1}</span>
							<div>
								<h2>{t(tip.title, { hotel })}</h2>
								<p>{t(tip.text, { hotel })}</p>
							</div>
						</div>
					</article>
				{/each}
			</div>
		</div>
	</div>
</section>
