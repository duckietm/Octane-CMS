<script lang="ts">
	import '@fontsource/poppins/400.css';
	import '@fontsource/poppins/500.css';
	import '@fontsource/poppins/600.css';
	import '@fontsource/poppins/700.css';
	import '#theme/theme.css';
	import { beforeNavigate } from '$app/navigation';
	import { browser } from '$app/env';
	import { page } from '$app/state';
	import { adsAllowed, isAdPage, LOADED_WITH_ADS, showsAds } from '#lib/ads.ts';
	import ClientPreload from '#lib/components/ClientPreload.svelte';
	import CookieConsent from '#lib/components/CookieConsent.svelte';
	import ChristmasLights from '#lib/components/ChristmasLights.svelte';
	import RadioDock from '#lib/components/RadioDock.svelte';
	import RestartNotice from '#lib/components/RestartNotice.svelte';
	import Presents from '#lib/components/Presents.svelte';
	import Snow from '#lib/components/Snow.svelte';
	import SocialPreview from '#lib/components/SocialPreview.svelte';
	import { setDateStyle } from '#lib/datetime.ts';
	import { provideTranslator, translator } from '#lib/i18n.ts';
	import { setContext, untrack, type Snippet } from 'svelte';
	import type { LayoutData } from './$types';

	let { data, children }: { data: LayoutData; children: Snippet } = $props();

	// How dates and times look (website settings date_format, time_format): set before any page formats one.
	const applyDateStyle = () => setDateStyle(data.site);
	applyDateStyle();
	$effect.pre(applyDateStyle);
	const t = $derived(translator(data.messages));
	provideTranslator(() => t);
	/**
	 * Whether this page was loaded with ads. Google's scripts need looser script rules (hooks.server.ts) and stay until
	 * the next full page load, so going from a page with ads to one without (settings, shop, login) is one, and back too.
	 */
	const loadedWithAds = browser && untrack(() => showsAds(data, page));
	setContext(LOADED_WITH_ADS, loadedWithAds || !browser);
	$effect(() => {
		// The back button, or a visitor who takes the permission back.
		if (loadedWithAds && !showsAds(data, page)) location.reload();
	});
	/**
	 * The game page loads the client with scripts in its head, so it must be a full page load: a redirect after a form
	 * (logging in with a theme whose players start in the hotel) or any other in-site step there becomes one.
	 */
	beforeNavigate(({ to, type, cancel }) => {
		if (type === 'leave' || type === 'popstate' || !to?.url || to.url.origin !== location.origin) return;
		const game = /^\/game(\/|$)/.test(to.url.pathname) && !/^\/game(\/|$)/.test(page.url.pathname);
		if (game || (adsAllowed(data.ads, data.consent) && isAdPage(to.url.pathname)) !== loadedWithAds) {
			cancel();
			location.assign(to.url.href);
		}
	});
	/** The game and the housekeeping have no cookie banner (the game is full screen, the housekeeping is staff only). */
	const banner = $derived(!/^\/(game|housekeeping)(\/|$)/.test(page.url.pathname));
	/** The X-Mas scene, lights and snow: never over the games (they would cover the game and its buttons). */
	const seasonal = $derived(banner && !/^\/games(\/|$)/.test(page.url.pathname));
</script>

<svelte:head>
	{#if data.adsAccount}<meta name="google-adsense-account" content={data.adsAccount} />{/if}
</svelte:head>

{@render children()}

<SocialPreview />

<!-- The games run on this server: players hear of a restart, on the website and in the window over the client. -->
{#if /^\/(game\/)?games(\/|$)/.test(page.url.pathname)}<RestartNotice />{/if}

<!-- Not on the game page itself (the client loads there) or in the housekeeping. -->
{#if banner}<ClientPreload preload={data.clientPreload} />{/if}

{#if banner}<CookieConsent consent={data.consent} hotel={data.site.hotelName} ads={data.ads} />{/if}

<!-- The hotel radio (housekeeping: Theme settings → Radio) plays on from page to page. -->
<RadioDock site={data.siteRadio} consented={data.consent !== null} guest={data.user === null} />

<!-- X-Mas (housekeeping: Theme settings → Seasons): here, so every theme has it, a new one too. -->
{#if seasonal && data.seasons.lights}<ChristmasLights />{/if}
{#if seasonal && data.seasons.presents}<Presents consented={data.consent !== null} />{/if}
{#if seasonal && data.seasons.snow}<Snow consented={data.consent !== null} />{/if}
