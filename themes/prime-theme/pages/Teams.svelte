<script lang="ts">
	import TeamPage from '../components/community-2-TeamPage.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { TeamsData } from '#lib/theme.ts';

	/** The teams (community/teams.blade.php), in the Prime team page design of the staff page. */
	let { data }: { data: TeamsData } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
</script>

<svelte:head><title>{t('Teams')} - {hotel}</title></svelte:head>

<TeamPage
	groups={data.groups}
	site={data.site}
	kicker={t('Teams')}
	lead={t('The teams of')}
	intro={t('Our teams organise events, build rooms and help wherever they can. Get to know the members who bring life into :hotel.', { hotel })}
	heroImage="/themes/prime-theme/images/dusk/team_hero_prime_v3854.jpg"
	heroLabel={t('The teams of :hotel', { hotel })}
	allLabel={t('All team members')}
/>
