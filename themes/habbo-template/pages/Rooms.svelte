<script lang="ts">
	import { imageError } from '#lib/imageError.ts';
	import Pager from '#theme/components/Pager.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { RoomsData } from '#lib/theme.ts';

	/** The Room Gallery: rooms anyone may visit, busiest first, with their thumbnail, story and owner. */
	let { data }: { data: RoomsData } = $props();
	const t = useTranslator();
	const hotel = $derived(data.site.hotelName);
	/** Thumbnails that failed to load (a room nobody took a picture of yet) show the placeholder. */
	let broken = $state<Record<number, true>>({});
</script>

<svelte:head><title>{t()('Room Gallery')} - {hotel}</title></svelte:head>

<header class="hb-static hb-page-head">
	<h1 class="hb-condensed">{t()('Room Gallery')}</h1>
	<p>{t()('Rooms built by players, busiest first. Pick one and pay it a visit!')}</p>
</header>

<ul class="hb-rooms">
	{#each data.rooms as room (room.id)}
		<li class="hb-room">
			<a href={`/game/nitro?room=${room.id}`} class="hb-room-thumb" aria-label={t()('Go to :room', { room: room.name })}>
				{#if room.thumbnail && !broken[room.id]}
					<img src={room.thumbnail} alt="" loading="lazy" {@attach imageError(() => (broken[room.id] = true))} />
				{/if}
				{#if room.users > 0}<span class="hb-room-users">{t()(':count in the room', { count: room.users })}</span>{/if}
			</a>
			<div class="hb-room-text">
				<h3 class="hb-condensed"><a href={`/game/nitro?room=${room.id}`}>{room.name}</a></h3>
				{#if room.description}<p>{room.description}</p>{/if}
			</div>
			{#if room.owner}
				<a href={`/home/${encodeURIComponent(room.owner.username)}`} class="hb-room-owner">
					<img src={`${data.site.avatarImager}${room.owner.look}&headonly=1&size=s&direction=2&head_direction=2`} alt="" />
					<span>{room.owner.username}</span>
				</a>
			{/if}
		</li>
	{:else}
		<li class="hb-empty">{t()('There are no rooms yet.')}</li>
	{/each}
</ul>

<div class="col-span-12"><Pager page={data.page} pages={data.pages} /></div>
