<script lang="ts">
	import { page } from '$app/state';
	import { LOADED_WITH_ADS, showsAds, type Ads } from '#lib/ads.ts';
	import { getContext } from 'svelte';
	import type { Consent } from '#lib/consent.ts';
	import { useTranslator } from '#lib/i18n.ts';

	/**
	 * One of Google's ads over or under a page (website settings google_adsense_*). It takes no room until Google has an
	 * ad for it, and none at all with an ad blocker.
	 */
	let { data, place }: { data: { ads: Ads | null; consent: Consent | null }; place: 'top' | 'bottom' } = $props();
	const t = useTranslator();
	/** Just allowed on this page: the ads come with the next page, which is loaded with the rules they need. */
	const loaded = getContext<boolean>(LOADED_WITH_ADS);
	const ads = $derived(loaded && showsAds(data, page) ? data.ads : null);
	const unit = $derived(ads?.[place] ?? '');

	type Queue = unknown[] & { requestNonPersonalizedAds?: number };
	const SCRIPT = 'octane-adsense';

	const fill = ({ client, personalized }: Ads) => () => {
		const own = window as unknown as { adsbygoogle?: Queue };
		const queue = (own.adsbygoogle ??= [] as Queue);
		if (!document.getElementById(SCRIPT)) {
			if (!personalized) queue.requestNonPersonalizedAds = 1;
			const script = document.createElement('script');
			script.id = SCRIPT;
			script.async = true;
			script.crossOrigin = 'anonymous';
			script.nonce = document.querySelector<HTMLScriptElement>('script[nonce]')?.nonce ?? '';
			script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}`;
			document.head.append(script);
		}
		try {
			queue.push({});
		} catch (error) {
			console.warn('[octane-cms] ad not shown:', (error as Error).message);
		}
	};
</script>

{#if ads && unit}
	{#key page.url.pathname}
		<aside class="ad-spot col-span-12" aria-label={t()('Advertisements')}>
			<small>{t()('Advertisements')}</small>
			<ins
				class="adsbygoogle"
				style="display:block"
				data-ad-client={ads.client}
				data-ad-slot={unit}
				data-ad-format="auto"
				data-full-width-responsive="true"
				data-tag-for-age-treatment={ads.age}
				{@attach fill(ads)}
			></ins>
		</aside>
	{/key}
{/if}

<style>
	.ad-spot {
		min-width: 0;
		overflow: hidden;
		text-align: center;
	}

	.ad-spot small {
		display: none;
		width: fit-content;
		margin: 0 auto 6px;
		padding: 0 8px;
		border-radius: 8px;
		background: rgb(255 255 255 / 0.85);
		color: #333;
		font-size: 11px;
		line-height: 16px;
	}

	.ad-spot:has(:global(ins[data-ad-status='filled'])) {
		margin-block: 8px;
	}

	.ad-spot:has(:global(ins[data-ad-status='filled'])) small {
		display: block;
	}

	.ad-spot :global(ins[data-ad-status='unfilled']) {
		display: none !important;
	}
</style>
