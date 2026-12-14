<script lang="ts">
	import ContentCard from '#theme/components/ContentCard.svelte';
	import Pagination from '#theme/components/Pagination.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { GroupsData } from '#lib/theme.ts';

	/** The game's groups, biggest first, with a search by name. Groups are made and joined in the game. */
	let { data }: { data: GroupsData } = $props();
	const t = useTranslator();
</script>

<svelte:head><title>{t()('Groups')} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12">
	<ContentCard icon="camera-icon" title={t()('Groups')} subtitle={t()('The groups players made in the hotel. Groups are made and joined in the game.')}>
		<form method="GET" class="mb-4 flex gap-2" role="search">
			<input name="q" value={data.query} maxlength="50" placeholder={t()('Search a group')} aria-label={t()('Search a group')} class="min-w-0 flex-1 rounded border border-current/30 bg-transparent px-3 py-2" />
			<button class="rounded border border-current/30 px-4 py-2 font-semibold hover:bg-current/10">{t()('Search')}</button>
		</form>
		<ul class="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
			{#each data.groups as group (group.id)}
				<li class="flex min-w-0 gap-3 rounded bg-current/5 p-3 [overflow-wrap:anywhere] shadow-sm">
					<span class="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-current/10 font-semibold">
						{#if group.badge}<img src={group.badge} alt="" class="h-10 w-10 object-none" loading="lazy" />{:else}{group.name.charAt(0).toUpperCase()}{/if}
					</span>
					<div class="min-w-0">
						<a href={`/community/groups/${group.id}`} class="font-semibold hover:underline">{group.name}</a>
						{#if group.description}<p class="line-clamp-2 text-sm opacity-75">{group.description}</p>{/if}
						<p class="mt-1 text-sm">{t()('Members: :count', { count: group.members })}{#if group.owner}{' · '}{t()('By :name', { name: group.owner })}{/if}</p>
					</div>
				</li>
			{:else}
				<li>{data.query ? t()('No group has that name.') : t()('There are no groups yet.')}</li>
			{/each}
		</ul>
	</ContentCard>
</div>

<Pagination page={data.page} pages={data.pages} />
