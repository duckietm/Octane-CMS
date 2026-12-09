<script lang="ts">
	import Pagination from '../components/Pagination.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { RoomsData } from '#lib/theme.ts';

	/** habbo-origins' room gallery: rooms anyone may visit, busiest first, each a card with a green "Enter room". */
	let { data }: { data: RoomsData } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
</script>

<svelte:head><title>{t('Room Gallery')} - {data.site.hotelName}</title></svelte:head>

<div class="ho-community">
	<h1 class="ho-title ho-title-big">{t('Room Gallery')}</h1>
	<p class="ho-lead">{t('Rooms built by players, busiest first. Pick one and pay it a visit!')}</p>
	{#if data.rooms.length === 0}
		<p class="ho-shop-empty">{t('There are no rooms yet.')}</p>
	{:else}
		<ul class="ho-cards">
			{#each data.rooms as room (room.id)}
				<li class="ho-card ho-room">
					<span class={['ho-room-count', room.users > 0 && 'ho-room-busy']}>{room.users} 👤</span>
					<b>{room.name}</b>
					{#if room.description}<span class="ho-room-text">{room.description}</span>{/if}
					<small>{t('By :name', { name: room.owner?.username ?? '?' })}</small>
					<a href={`/game/nitro?room=${room.id}`} target="hotel-client" data-sveltekit-reload class="ho-button ho-button-green">{t('Enter room')}</a>
				</li>
			{/each}
		</ul>
	{/if}
	<Pagination page={data.page} pages={data.pages} />
</div>
