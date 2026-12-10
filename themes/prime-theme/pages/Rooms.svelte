<script lang="ts">
	import '../css/hubbo-rooms.css';
	import { page as current } from '$app/state';
	import { SvelteSet } from 'svelte/reactivity';
	import { useTranslator } from '#lib/i18n.ts';
	import type { RoomsData } from '#lib/theme.ts';
	import { formatNumber } from '../components/prime';
	import { limit, pageHref, ROOM_PLACEHOLDER } from '../components/community-1';

	/**
	 * Explore the rooms (room/explore.blade.php, "Frontier"): the hero, the busy rooms to discover and every public
	 * room, busiest first, page by page. A room opens in the hotel (the CMS has no room detail page).
	 */
	let { data }: { data: RoomsData } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	const number = (value: number) => formatNumber(data.locale, value);
	const href = (target: number) => pageHref(current.url, target);
	const roomHref = (id: number) => `/game/nitro?room=${id}`;
	const avatar = (look: string | undefined) => (look ? `${data.site.avatarImager}${look}&direction=2&head_direction=2&gesture=sml&size=l` : '/themes/prime-theme/images/dusk/me_circle_image.png');

	type Room = RoomsData['rooms'][number];
	// Rooms whose thumbnail did not load show the placeholder (Blade: onerror).
	const broken = new SvelteSet<number>();
	const hasPicture = (room: Room) => !!room.thumbnail && !broken.has(room.id);
	const picture = (room: Room) => (hasPicture(room) ? (room.thumbnail as string) : ROOM_PLACEHOLDER);

	const featured = $derived(data.page === 1 ? data.rooms.slice(0, 3).filter((room: Room) => room.users > 0) : []);
	const busiest = $derived(data.page === 1 ? (data.rooms[0] ?? null) : null);
</script>

<svelte:head><title>{t('Explore rooms')} - {hotel}</title></svelte:head>

<div class="hp-frontier-bg" aria-hidden="true"></div>

<div class="hp-frontier hp-prime-page">
	<section class="hp-frontier-hero">
		<div class="hp-frontier-hero__copy">
			<span class="hp-frontier-kicker"><i></i> {t(':hotel Frontier', { hotel })}</span>
			<h1>{t('Discover the rooms of')} <strong>{hotel}.</strong></h1>
			<p>{t('Find lively meeting places, creative builds and new favourite rooms. All details come straight from the hotel.')}</p>

			<div class="hp-frontier-hero__actions">
				<a class="hp-frontier-button hp-frontier-button--primary" href="/game/nitro">{t('Enter hotel')}</a>
				<a class="hp-frontier-button" href="/community">{t('Community')}</a>
			</div>
		</div>

		<div class="hp-frontier-hero__stats" aria-label={t('Room statistics')}>
			<article>
				<span>{t('Players online')}</span>
				<strong>{number(data.online)}</strong>
				<small>{t('in the hotel right now')}</small>
			</article>
			{#if busiest}
				<article>
					<span>{t('Busiest room')}</span>
					<strong>{number(busiest.users)}</strong>
					<small>{t('visitors in :room', { room: limit(busiest.name, 24) })}</small>
				</article>
			{/if}
		</div>
	</section>

	{#if featured.length}
		<section class="hp-frontier-section">
			<div class="hp-frontier-section__head">
				<div>
					<small>{t('FRONTIER SELECTION')}</small>
					<h2>{t('Rooms to discover')}</h2>
					<p>{t('Currently lively and especially popular rooms from the community.')}</p>
				</div>
			</div>

			<div class={`hp-frontier-featured hp-frontier-featured--${featured.length}`}>
				{#each featured as room (room.id)}
					<article class="hp-frontier-feature">
						<a class={['hp-frontier-feature__image', !hasPicture(room) && 'is-placeholder']} href={roomHref(room.id)} data-room-id={room.id} data-placeholder={t('No room photo yet')}>
							<img src={picture(room)} alt={room.name} loading="lazy" onerror={() => broken.add(room.id)} />
						</a>

						<div class="hp-frontier-feature__body">
							<div>
								<small>{t('Public room')}</small>
								<h3><a href={roomHref(room.id)}>{limit(room.name || t('Unnamed room'), 42)}</a></h3>
								<p>{limit(room.description, 100)}</p>
							</div>

							<div class="hp-frontier-owner">
								<span class="hp-frontier-owner__avatar"><img src={avatar(room.owner?.look)} alt="" loading="lazy" /></span>
								<span>
									<small>{t('Created by')}</small>
									<strong>{room.owner?.username ?? hotel}</strong>
								</span>
							</div>

							<div class="hp-frontier-feature__metrics">
								<span><b>{number(room.users)}</b> {t('Visitors')}</span>
							</div>

							<div class="hp-frontier-favorite-row">
								<a class="hp-frontier-favorite-button" href={roomHref(room.id)}><span aria-hidden="true">→</span> {t('Enter room')}</a>
							</div>
						</div>
					</article>
				{/each}
			</div>
		</section>
	{/if}

	<section class="hp-frontier-section hp-frontier-section--results">
		<div class="hp-frontier-section__head">
			<div>
				<small>{t('PUBLIC NAVIGATOR')}</small>
				<h2>{t('All rooms')}</h2>
				<p>{t('Page :page of :pages', { page: data.page, pages: data.pages })}</p>
			</div>
		</div>

		<div class="hp-frontier-room-grid">
			{#each data.rooms as room (room.id)}
				<article class="hp-frontier-room-card">
					<a class={['hp-frontier-room-card__image', !hasPicture(room) && 'is-placeholder']} href={roomHref(room.id)} data-room-id={room.id} data-placeholder={t('No room photo yet')}>
						<img src={picture(room)} alt={room.name} loading="lazy" onerror={() => broken.add(room.id)} />
						<b>{t(':count online', { count: number(room.users) })}</b>
					</a>

					<div class="hp-frontier-room-card__body">
						<small>{t('by :name', { name: room.owner?.username ?? hotel })}</small>
						<h3><a href={roomHref(room.id)}>{limit(room.name || t('Unnamed room'), 38)}</a></h3>
						<p>{limit(room.description, 90)}</p>

						<div class="hp-frontier-room-card__footer">
							<span class="hp-frontier-favorite-count"><b>{number(room.users)}</b> {t('Visitors')}</span>
							<div class="hp-frontier-room-card__actions">
								<a href={roomHref(room.id)}>{t('Enter room')} →</a>
							</div>
						</div>
					</div>
				</article>
			{:else}
				<div class="hp-frontier-empty">
					<span aria-hidden="true">⌂</span>
					<strong>{t('No rooms found')}</strong>
					<p>{t('As soon as players build public rooms, they appear here.')}</p>
					<a href="/game/nitro">{t('Enter hotel')}</a>
				</div>
			{/each}
		</div>

		{#if data.pages > 1}
			<nav class="hp-frontier-pagination" aria-label={t('Result pages')}>
				{#if data.page <= 1}
					<span aria-disabled="true">← {t('Back')}</span>
				{:else}
					<a href={href(data.page - 1)} rel="prev">← {t('Back')}</a>
				{/if}
				<strong>{t('Page :page of :pages', { page: data.page, pages: data.pages })}</strong>
				{#if data.page >= data.pages}
					<span aria-disabled="true">{t('Next')} →</span>
				{:else}
					<a href={href(data.page + 1)} rel="next">{t('Next')} →</a>
				{/if}
			</nav>
		{/if}
	</section>
</div>

<style>
	/* The stylesheet writes the placeholder label in German: the page gives it in the visitor's language. */
	.hp-frontier-feature__image.is-placeholder::after,
	.hp-frontier-room-card__image.is-placeholder::after {
		content: attr(data-placeholder);
	}

	/* Prime had four figures here (two rows); the CMS has one or two, so they keep their own height. */
	.hp-frontier-hero__stats {
		align-content: center;
	}
</style>
