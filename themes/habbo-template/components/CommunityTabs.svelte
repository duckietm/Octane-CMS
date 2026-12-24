<script lang="ts">
	import { page } from '$app/state';
	import { useTranslator } from '#lib/i18n.ts';

	/** The tabs of the Community section, drawn by the layout above each of its pages. */
	let { changelog = false, events = false, achievements = false, livecam = false, radio = false }: { changelog?: boolean; events?: boolean; achievements?: boolean; livecam?: boolean; radio?: boolean } = $props();

	const COMMUNITY_TABS = [
		{ href: '/community', label: 'Community' },
		{ href: '/community/photos', label: 'Photos' },
		{ href: '/community/polls', label: 'Polls' },
		{ href: '/community/rooms', label: 'Rooms' },
		{ href: '/community/groups', label: 'Groups' },
		{ href: '/community/fansites', label: 'Fansites' },
		{ href: '/community/articles', label: 'News' }
	] as const;
	/** The changelog tab only while it is switched on (housekeeping: Theme settings). */
	const tabs = $derived([
		...COMMUNITY_TABS,
		...(events ? [{ href: '/community/events', label: 'Events' } as const] : []),
		...(achievements ? [{ href: '/community/achievements', label: 'Achievements' } as const] : []),
		...(livecam ? [{ href: '/community/livecam', label: 'Livecam' } as const] : []),
		...(radio ? [{ href: '/community/radio', label: 'Radio' } as const] : []),
		...(changelog ? [{ href: '/changelog', label: 'Changelog' } as const] : [])
	]);

	const t = useTranslator();
</script>

<nav class="hb-tabs hb-condensed col-span-12" aria-label={t()('Community')}>
	{#each tabs as tab (tab.href)}
		<a href={tab.href} aria-current={page.url.pathname === tab.href || (tab.href === '/community/groups' && page.url.pathname.startsWith('/community/groups/')) ? 'page' : undefined}>{t()(tab.label)}</a>
	{/each}
</nav>
