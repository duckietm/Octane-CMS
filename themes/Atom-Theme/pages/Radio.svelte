<script lang="ts">
	import RadioBooth from '#lib/components/RadioBooth.svelte';
	import RadioWeek from '#lib/components/RadioWeek.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { radio } from '#lib/radio.svelte.ts';
	import type { RadioData } from '#lib/theme.ts';

	/** The hotel radio: the DJ booth and the shows of the coming week (housekeeping: Community → Radio shows). */
	let { data }: { data: RadioData } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
</script>

<svelte:head><title>{t('Radio')} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12 flex flex-col gap-4">
	{#if data.siteRadio}
		<RadioBooth {data} link={false} />
	{:else}
		<p class="rounded-lg bg-white p-4 text-gray-900 shadow-sm dark:bg-gray-800 dark:text-gray-200">{t('The radio is off right now.')}</p>
	{/if}
	<RadioWeek shows={data.shows} live={radio.ready ? radio.now.live : (data.siteRadio?.now.live ?? null)} locale={data.locale} imager={data.site.avatarImager} dj={data.dj} />
</div>
