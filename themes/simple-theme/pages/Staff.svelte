<script lang="ts">
	import GroupList from '../components/classic/GroupList.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { StaffData } from '#lib/theme.ts';

	/** The staff in the 2010 frame: a box per rank with its members. */
	let { data }: { data: StaffData } = $props();
	const t = useTranslator();
</script>

<svelte:head><title>{t()('Staff')} - {data.site.hotelName}</title></svelte:head>

<GroupList title={t()('Staff')} subtitle={t()('Meet the staff team of :hotel', { hotel: data.site.hotelName })} groups={data.groups} imager={data.site.avatarImager} badges={data.site.badgesPath} />
