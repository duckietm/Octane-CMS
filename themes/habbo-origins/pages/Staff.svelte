<script lang="ts">
	import GroupList from '../components/GroupList.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { StaffData } from '#lib/theme.ts';

	/** habbo-origins' staff page: a box per rank, coloured as set in the housekeeping, with its members. */
	let { data }: { data: StaffData } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
</script>

<svelte:head><title>{t('Staff')} - {data.site.hotelName}</title></svelte:head>

<div class="ho-community">
	<h1 class="ho-title ho-title-big">{t('Staff')}</h1>
	<p class="ho-lead">{t('Meet the staff team of :hotel', { hotel: data.site.hotelName })} · <a href="/community/vacancies">{t('Vacancies')} »</a></p>
	{#if data.groups.length === 0}<p class="ho-shop-empty">{t('There is currently nothing to show here')}</p>{/if}
	<GroupList groups={data.groups} imager={data.site.avatarImager} badges={data.site.badgesPath} />
</div>
