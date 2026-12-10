<script lang="ts">
	import PlayingFrame from '../components/classic/PlayingFrame.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { PLAYING_PAGES, PLAYING_TABS } from '#lib/playing.ts';
	import type { PlayingData } from '#lib/theme.ts';

	/** A page of the Playing section in the 2010 frame. */
	let { data }: { data: PlayingData } = $props();
	const t = useTranslator();
</script>

<PlayingFrame page={PLAYING_PAGES[data.slug]} tabs={PLAYING_TABS} hotel={data.site.hotelName} label={t()('Playing :hotel', { hotel: data.site.hotelName })} />
