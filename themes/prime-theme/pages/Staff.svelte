<script lang="ts">
	import TeamPage from '../components/community-2-TeamPage.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { StaffData } from '#lib/theme.ts';

	/** The Prime staff page (community/staff.blade.php): every visible staff rank with its members. */
	let { data }: { data: StaffData } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
</script>

<svelte:head><title>{t('Staff')} - {hotel}</title></svelte:head>

<TeamPage
	groups={data.groups}
	site={data.site}
	kicker={t('Our team')}
	lead={t('The people behind')}
	intro={t('Our team works every day to give you the best :hotel experience. Get to know the creative minds, helping hands and dedicated members.', { hotel })}
	heroImage="/themes/prime-theme/images/dusk/staff_hero_placeholder_v3857.jpg"
	heroLabel={t('The :hotel team', { hotel })}
	allLabel={t('All team members')}
/>
