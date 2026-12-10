<script lang="ts">
	import ContentCard from '#theme/components/ContentCard.svelte';
	import Pagination from '#theme/components/Pagination.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { RoomsData } from '#lib/theme.ts';

	/** The Room Gallery: rooms anyone may visit, busiest first (habbo-template has its own version). */
	let { data }: { data: RoomsData } = $props();
	const t = useTranslator();
</script>

<svelte:head><title>{t()('Room Gallery')} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12">
	<ContentCard icon="camera-icon" title={t()('Room Gallery')} subtitle={t()('Rooms built by players, busiest first. Pick one and pay it a visit!')}>
		<ul class="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
			{#each data.rooms as room (room.id)}
				<li class="min-w-0 rounded bg-gray-50 p-3 [overflow-wrap:anywhere] shadow-sm dark:bg-gray-900 dark:text-gray-300">
					<a href={`/game/nitro?room=${room.id}`} class="font-semibold hover:underline">{room.name}</a>
					{#if room.description}<p class="text-sm text-gray-600 dark:text-gray-400">{room.description}</p>{/if}
					<p class="mt-1 text-sm">{t()('By :name', { name: room.owner?.username ?? '?' })} · {t()(':count in the room', { count: room.users })}</p>
				</li>
			{:else}
				<li class="dark:text-gray-400">{t()('There are no rooms yet.')}</li>
			{/each}
		</ul>
	</ContentCard>
</div>

<Pagination page={data.page} pages={data.pages} />
