<script lang="ts">
	import '@fontsource/poppins/400.css';
	import '@fontsource/poppins/500.css';
	import '@fontsource/poppins/600.css';
	import '@fontsource/poppins/700.css';
	import '#theme/theme.css';
	import { beforeNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import ClientPreload from '#lib/components/ClientPreload.svelte';
	import CookieConsent from '#lib/components/CookieConsent.svelte';
	import ChristmasLights from '#lib/components/ChristmasLights.svelte';
	import Presents from '#lib/components/Presents.svelte';
	import SantaHat from '#lib/components/SantaHat.svelte';
	import Snow from '#lib/components/Snow.svelte';
	import { setDateStyle } from '#lib/datetime.ts';
	import { provideTranslator, translator } from '#lib/i18n.ts';
	import type { Snippet } from 'svelte';
	import type { LayoutData } from './$types';

	let { data, children }: { data: LayoutData; children: Snippet } = $props();

	// How dates and times look (website settings date_format, time_format): set before any page formats one.
	const applyDateStyle = () => setDateStyle(data.site);
	applyDateStyle();
	$effect.pre(applyDateStyle);
	const t = $derived(translator(data.messages));
	provideTranslator(() => t);
	/** The game and the housekeeping have no cookie banner (the game is full screen, the housekeeping is staff only). */
	/**
	 * The game page loads the client with scripts in its head, so it must be a full page load: a redirect after a form
	 * (logging in with a theme whose players start in the hotel) or any other in-site step there becomes one.
	 */
	beforeNavigate(({ to, type, cancel }) => {
		if (type === 'leave' || type === 'popstate' || !to?.url || to.url.origin !== location.origin) return;
		if (/^\/game(\/|$)/.test(to.url.pathname) && !/^\/game(\/|$)/.test(page.url.pathname)) {
			cancel();
			location.assign(to.url.href);
		}
	});
	const banner = $derived(!/^\/(game|housekeeping)(\/|$)/.test(page.url.pathname));
	/** Every address the logo can have: a site design's, a theme's own (its "logo" setting), the site's. */
	const logos = $derived([data.design?.logo ?? '', ...Object.values(data.themeSettings ?? {}).map((values) => values.logo ?? ''), data.site.logo].filter(Boolean));
</script>

{@render children()}

<!-- Not on the game page itself (the client loads there) or in the housekeeping. -->
{#if banner}<ClientPreload preload={data.clientPreload} />{/if}

{#if banner}<CookieConsent consent={data.consent} hotel={data.site.hotelName} />{/if}

<!-- X-Mas (housekeeping: Theme settings → Seasons): here, so every theme has it, a new one too. -->
{#if banner && data.seasons.lights}<ChristmasLights />{/if}
{#if banner && data.seasons.hat}<SantaHat {logos} />{/if}
{#if banner && data.seasons.presents}<Presents consented={data.consent !== null} />{/if}
{#if banner && data.seasons.snow}<Snow consented={data.consent !== null} />{/if}
