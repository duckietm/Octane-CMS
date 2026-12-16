<script lang="ts">
	import ContentCard from '#theme/components/ContentCard.svelte';
	import Pagination from '#theme/components/Pagination.svelte';
	import { imageError } from '#lib/imageError.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { HotelGroupsData } from '#lib/theme.ts';

	/** The hotel's groups, most members first (written once here; the other themes inherit it). */
	let { data }: { data: HotelGroupsData } = $props();
	const t = useTranslator();
	/** Badges the imager could not draw: their group's initial shows instead. */
	let broken = $state<Record<number, true>>({});
	/** ':count member|:count members' style texts: the first half for one, the second for any other number. */
	const counted = (text: string, count: number) => (t()(text).split('|')[count === 1 ? 0 : 1] ?? t()(text)).replace(':count', String(count));
</script>

<svelte:head><title>{t()('Groups')} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12">
	<ContentCard icon="camera-icon" title={t()('Groups')} subtitle={t()('Groups made by players. Find one and join it in the hotel!')}>
		<form method="GET" class="mb-4 flex gap-2" role="search">
			<input name="q" value={data.query} maxlength="50" placeholder={t()('Search groups')} aria-label={t()('Search groups')} class="grow rounded border-4 border-gray-200 dark:border-gray-700 dark:bg-gray-900" />
			<button class="rounded bg-[var(--atom-accent,#eeb425)] px-4 py-2 font-semibold text-white">{t()('Search')}</button>
		</form>
		<ul class="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
			{#each data.groups as group (group.id)}
				<li class="flex min-w-0 gap-3 rounded border-2 border-current/15 p-3 [overflow-wrap:anywhere]">
					<span class="flex size-12 shrink-0 items-center justify-center rounded bg-current/10 font-bold">
						{#if group.badge && !broken[group.id]}<img src={group.badge} alt="" width="39" height="39" loading="lazy" style="image-rendering: pixelated" {@attach imageError(() => (broken[group.id] = true))} />{:else}{group.name.slice(0, 1)}{/if}
					</span>
					<span class="min-w-0">
						<a href={`/community/groups/${group.id}`} class="font-semibold hover:underline">{group.name}</a>
						{#if group.description}<p class="line-clamp-2 text-sm opacity-75">{group.description}</p>{/if}
						<p class="mt-1 text-xs">{counted(':count member|:count members', group.members)}{group.owner ? ` · ${t()('By :name', { name: group.owner.username })}` : ''}</p>
					</span>
				</li>
			{:else}
				<li class="dark:text-gray-400">{data.query ? t()('No group matches your search.') : t()('There are no groups yet.')}</li>
			{/each}
		</ul>
	</ContentCard>
</div>

<Pagination page={data.page} pages={data.pages} />
