<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';
	import type { FansitesData } from '#lib/theme.ts';

	/** habbo-origins' official fansites (website setting "fansites"): a card per site that opens it in a new tab. */
	let { data }: { data: FansitesData } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const host = (url: string) => {
		try {
			return new URL(url).host;
		} catch {
			return url;
		}
	};
</script>

<svelte:head><title>{t('Official fansites')} - {data.site.hotelName}</title></svelte:head>

<div class="ho-community">
	<h1 class="ho-title ho-title-big">{t('Official fansites')}</h1>
	<p class="ho-lead">{t('Sites made by players, for players. Find news, guides, events and more about :hotel.', { hotel: data.site.hotelName })}</p>
	{#if data.fansites.length === 0}
		<p class="ho-shop-empty">{t('There are no official fansites yet.')}</p>
	{:else}
		<ul class="ho-cards">
			{#each data.fansites as site (site.url)}
				<li>
					<a href={site.url} target="_blank" rel="noopener noreferrer" class="ho-card ho-fansite">
						<b>{site.name}</b>
						<small>{host(site.url)} ↗</small>
						{#if site.description}<span>{site.description}</span>{/if}
					</a>
				</li>
			{/each}
		</ul>
	{/if}
</div>
