<script lang="ts">
	import GroupList from '../components/classic/GroupList.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { TeamsData } from '#lib/theme.ts';

	/** The teams in the 2010 frame: a box per team with its members. */
	let { data }: { data: TeamsData } = $props();
	const t = useTranslator();
</script>

<svelte:head><title>{t()('Teams')} - {data.site.hotelName}</title></svelte:head>

<GroupList title={t()('Teams')} subtitle={t()('The teams of :hotel', { hotel: data.site.hotelName })} groups={data.groups} imager={data.site.avatarImager} badges={data.site.badgesPath} />
