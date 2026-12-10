<script lang="ts">
	import ApplicationPortal from '../components/community-2-ApplicationPortal.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { ApplicationsData } from '#lib/theme.ts';

	/** The staff or the team applications (data.kind): the Prime application portal with that kind's open positions. */
	let { data }: { data: ApplicationsData } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const title = $derived(data.kind === 'team' ? t('Team applications') : t('Staff applications'));
</script>

<svelte:head><title>{title} - {data.site.hotelName}</title></svelte:head>

<ApplicationPortal positions={data.positions} site={data.site} locale={data.locale} filter={data.kind} />
