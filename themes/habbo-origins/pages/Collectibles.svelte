<script lang="ts">
	import PlayingFrame from '../components/playing/PlayingFrame.svelte';
	import { COLLECTIBLES_PAGES, COLLECTIBLES_TABS } from '#lib/collectibles.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { CollectiblesData } from '#lib/theme.ts';

	/** The Collectibles section in habbo-origins' style, with the way into the hotel beside it. */
	let { data }: { data: CollectiblesData } = $props();
	const t = useTranslator();
	const hotel = $derived(data.site.hotelName);
</script>

<PlayingFrame page={COLLECTIBLES_PAGES[data.slug]} tabs={COLLECTIBLES_TABS} {hotel} label={t()('Collectibles')}>
	{#snippet side()}
		<section class="ho-panel">
			<h2 class="ho-panel-title">{t()('Start collecting')}</h2>
			<div class="ho-panel-body ho-playing-start">
				<p>{t()('Open the Collectors Guild from the menu in the hotel.')}</p>
				{#if data.user}
					<a href="/game/nitro" target="hotel-client" data-sveltekit-reload class="ho-button ho-button-green">{t()('Enter :hotel', { hotel })}</a>
				{:else}
					<a href="/register" class="ho-button ho-button-green">{t()('Join for free!')}</a>
				{/if}
			</div>
		</section>
	{/snippet}
</PlayingFrame>
