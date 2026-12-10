<script lang="ts">
	import ApplicationPortal from '../components/community-2-ApplicationPortal.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { VacanciesData } from '#lib/theme.ts';

	/** The Prime application portal (community/applications/index.blade.php) with every open staff and team position. */
	let { data }: { data: VacanciesData } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
</script>

<svelte:head><title>{t('Application portal')} - {data.site.hotelName}</title></svelte:head>

<ApplicationPortal positions={data.positions} site={data.site} locale={data.locale} filter="all" />
