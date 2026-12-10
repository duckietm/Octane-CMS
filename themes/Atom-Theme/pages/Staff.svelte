<script lang="ts">
	import ContentCard from '#theme/components/ContentCard.svelte';
	import GroupList from '#theme/components/GroupList.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { StaffData } from '#lib/theme.ts';

	let { data }: { data: StaffData } = $props();
	const t = useTranslator();
</script>

<svelte:head><title>{t()('Staff')} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12">
	<ContentCard icon="friends-icon" title={t()('Staff')} subtitle={t()('Meet the staff team of :hotel', { hotel: data.site.hotelName })}>
		{#if data.groups.length === 0}<p class="text-gray-500">{t()('There is currently nothing to show here')}</p>{/if}
	</ContentCard>
</div>

<GroupList groups={data.groups} imager={data.site.avatarImager} badges={data.site.badgesPath} />
