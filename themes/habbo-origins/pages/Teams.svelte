<script lang="ts">
	import GroupList from '../components/GroupList.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { TeamsData } from '#lib/theme.ts';

	/** habbo-origins' teams page: a box per team, coloured as set in the housekeeping, with its members. */
	let { data }: { data: TeamsData } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
</script>

<svelte:head><title>{t('Teams')} - {data.site.hotelName}</title></svelte:head>

<div class="ho-community">
	<h1 class="ho-title ho-title-big">{t('Teams')}</h1>
	<p class="ho-lead">{t('The teams of :hotel', { hotel: data.site.hotelName })} · <a href="/community/team-applications">{t('Team applications')} »</a></p>
	{#if data.groups.length === 0}<p class="ho-shop-empty">{t('There is currently nothing to show here')}</p>{/if}
	<GroupList groups={data.groups} imager={data.site.avatarImager} badges={data.site.badgesPath} />
</div>
