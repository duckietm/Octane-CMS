<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';
	import type { CommunityData } from '#lib/theme.ts';
	import { formatDate, formatNumber } from '../components/prime';
	import { articleHref, displayTitle, limit, newsImage, profileHref } from '../components/community-1';

	/**
	 * The community overview (community/index.blade.php, "Unity"): the hero with the community around its core, the
	 * shortcuts, what is happening (new residents, news, photos), the freshest camera photos, and beside them who is
	 * online, the busy rooms, the news, the player and news search, friends online, popular tags and vacancies.
	 */
	let { data }: { data: CommunityData } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	const number = (value: number) => formatNumber(data.locale, value);
	const avatar = (look: string) => `${data.site.avatarImager}${look}&direction=2&head_direction=2&size=m&gesture=sml`;
	const head = (look: string) => `${data.site.avatarImager}${look}&headonly=1&direction=2&head_direction=2&gesture=sml`;
	const circle = $derived(data.top.slice(0, 4));
	const found = $derived(data.search);
	const month = (iso: string | null) => formatDate(data.locale, iso, { month: 'short' });
	const dayOfMonth = (iso: string | null) => formatDate(data.locale, iso, { day: '2-digit' });

	// "What is happening": new residents this week, the latest news and the latest photos.
	type Activity = { key: string; kind: 'user' | 'news' | 'photo'; who: string; text: string };
	const activity = $derived<Activity[]>([
		...(data.overview.newThisWeek > 0
			? [{ key: 'residents', kind: 'user' as const, who: t('New residents'), text: data.overview.newThisWeek === 1 ? t('1 new resident arrived at :hotel this week.', { hotel }) : t(':count new residents arrived at :hotel this week.', { count: number(data.overview.newThisWeek), hotel }) }]
			: []),
		...data.news.slice(0, 2).map((article: CommunityData['news'][number]) => ({ key: `news-${article.id}`, kind: 'news' as const, who: article.author?.username ?? hotel, text: t('published a news article: :title', { title: limit(displayTitle(article.title), 60) }) })),
		...data.photos.slice(0, 2).map((photo: CommunityData['photos'][number]) => ({ key: `photo-${photo.id}`, kind: 'photo' as const, who: photo.author?.username ?? hotel, text: t('shared a new screenshot from the hotel.') }))
	]);

	// A photo opens large on the page (Prime: Fancybox).
	type Photo = (typeof data.photos)[number];
	let open = $state<Photo | null>(null);
</script>

<svelte:window onkeydown={(event) => event.key === 'Escape' && (open = null)} />

<svelte:head><title>{t('Community')} - {hotel}</title></svelte:head>

<div class="hp-unity-community-bg" aria-hidden="true"></div>

<div class="hp-unity-community hp-prime-page">
	<section class="hp-unity-hero">
		<div class="hp-unity-hero__content">
			<span class="hp-unity-kicker"><i></i> {t(':hotel Community', { hotel })}</span>
			<h1>{t('Together, a hotel becomes a')} <strong>{t('community.')}</strong></h1>
			<p>{t('Discover new screenshots, get to know the team and stay informed about everything that moves the residents of :hotel right now.', { hotel })}</p>

			<div class="hp-unity-hero__actions">
				<a class="hp-unity-button hp-unity-button--primary" href="/community/photos">
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h3l1.4-2h7.2L17 7h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Zm8 3.2A3.8 3.8 0 1 0 12 17.8a3.8 3.8 0 0 0 0-7.6Zm0 2A1.8 1.8 0 1 1 12 15.8a1.8 1.8 0 0 1 0-3.6Z" /></svg>
					{t('Community photos')}
				</a>
				<a class="hp-unity-button hp-unity-button--ghost" href="/community/staff">
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm-8 9a8 8 0 0 1 16 0H4Z" /></svg>
					{t('Our team')}
				</a>
			</div>

			<div class="hp-unity-stats" aria-label={t('Community statistics')}>
				<div><strong>{number(data.online)}</strong><span>{t('online right now')}</span></div>
				<div><strong>{number(data.overview.players)}</strong><span>{t('Residents')}</span></div>
				<div><strong>{number(data.overview.rooms)}</strong><span>{t('rooms built')}</span></div>
			</div>
		</div>

		<div class="hp-unity-hero__visual" aria-label={t('Active :hotel community', { hotel })}>
			<div class="hp-unity-orbit hp-unity-orbit--outer"></div>
			<div class="hp-unity-orbit hp-unity-orbit--inner"></div>
			<div class="hp-unity-community-core">
				<span>UNITY</span>
				<strong>{t('Community')}</strong>
				<small>{t('Active together')}</small>
			</div>

			{#each circle as player, index (player.username)}
				<a class={`hp-unity-avatar hp-unity-avatar--${index + 1}`} href={profileHref(player.username)} title={player.username}>
					<span class="hp-unity-avatar__portrait">
						{#if player.look}<img src={avatar(player.look)} alt={player.username} />{:else}<b>{player.username.slice(0, 1).toUpperCase()}</b>{/if}
					</span>
					<small>{player.username}</small>
				</a>
			{:else}
				<div class="hp-unity-avatar hp-unity-avatar--1"><span class="hp-unity-avatar__portrait"><b>{hotel.slice(0, 1).toUpperCase()}</b></span><small>{hotel}</small></div>
				<div class="hp-unity-avatar hp-unity-avatar--2"><span class="hp-unity-avatar__portrait"><b>P</b></span><small>Prime</small></div>
				<div class="hp-unity-avatar hp-unity-avatar--3"><span class="hp-unity-avatar__portrait"><b>U</b></span><small>Unity</small></div>
			{/each}
		</div>
	</section>

	<section class="hp-unity-shortcuts" aria-label={t('Community areas')}>
		<a href="/community/photos">
			<span class="hp-unity-shortcut__icon">
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h3l1.4-2h7.2L17 6h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Zm8 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z" /></svg>
			</span>
			<span><strong>{t('Photos')}</strong><small>{t('Moments from the hotel')}</small></span>
			<i>→</i>
		</a>
		<a href="/community/staff">
			<span class="hp-unity-shortcut__icon">
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 11A3.5 3.5 0 1 0 8.5 4a3.5 3.5 0 0 0 0 7Zm7-1a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2 20a6.5 6.5 0 0 1 13 0H2Zm12.8 0a7.8 7.8 0 0 0-2.1-5.4A5.5 5.5 0 0 1 22 18.5V20h-7.2Z" /></svg>
			</span>
			<span><strong>{t('Team')}</strong><small>{t('The people behind :hotel', { hotel })}</small></span>
			<i>→</i>
		</a>
		<a href="/leaderboard">
			<span class="hp-unity-shortcut__icon">
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3h8v3h4v3c0 3-2 5-5 5.7V17h3v3H6v-3h3v-2.3C6 14 4 12 4 9V6h4V3Zm-2 5v1c0 1.4.8 2.6 2 3V8H6Zm10 4c1.2-.4 2-1.6 2-3V8h-2v4Z" /></svg>
			</span>
			<span><strong>{t('Leaderboards')}</strong><small>{t('The best at a glance')}</small></span>
			<i>→</i>
		</a>
		<a href="/community/rooms">
			<span class="hp-unity-shortcut__icon">
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10 9-7 9 7v10h-6v-6H9v6H3V10Zm4 0h10l-5-4-5 4Z" /></svg>
			</span>
			<span><strong>{t('Rooms')}</strong><small>{t('Lively meeting places')}</small></span>
			<i>→</i>
		</a>
	</section>

	{#if found}
		<section class="hp-unity-activity" aria-label={t('Search')}>
			<div class="hp-unity-section-heading">
				<div><span>{t('Find new friends')}</span><h2>{t(':count results for ":search"', { count: found.users.length + found.articles.length, search: found.text })}</h2></div>
				<a href="/community">{t('Clear')} →</a>
			</div>
			<div class="hp-unity-activity__grid">
				{#each found.users as user (user.username)}
					<article class="hp-unity-activity__item hp-unity-activity__item--user">
						<span class="hp-unity-activity__symbol hp-community-head"><img src={head(user.look)} alt="" loading="lazy" /></span>
						<div>
							<strong><i class={['hp-community-dot', user.online && 'is-online']}></i><a class="hp-community-link" href={profileHref(user.username)}>{user.username}</a></strong>
							<p>{user.motto}</p>
						</div>
					</article>
				{/each}
				{#each found.articles as article (article.slug)}
					<article class="hp-unity-activity__item hp-unity-activity__item--news">
						<span class="hp-unity-activity__symbol">
							<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3h13a2 2 0 0 1 2 2v12h1a1 1 0 0 0 1-1V7h2v9a3 3 0 0 1-3 3H6a4 4 0 0 1-4-4V5a2 2 0 0 1 2-2Zm2 4v2h9V7H6Zm0 5v2h9v-2H6Z" /></svg>
						</span>
						<div>
							<strong><a class="hp-community-link" href={articleHref(article.slug)}>{displayTitle(article.title)}</a></strong>
							<p>{limit(article.shortStory, 90)}</p>
						</div>
					</article>
				{/each}
				{#if !found.users.length && !found.articles.length}
					<div class="hp-unity-panel-empty"><strong>{t('No results found.')}</strong></div>
				{/if}
			</div>
		</section>
	{:else if activity.length}
		<section class="hp-unity-activity">
			<div class="hp-unity-section-heading">
				<div><span>{t('Live from the community')}</span><h2>{t("What's happening")}</h2></div>
				<a href="/community/photos">{t('Discover more')} →</a>
			</div>
			<div class="hp-unity-activity__grid">
				{#each activity as item (item.key)}
					<article class={`hp-unity-activity__item hp-unity-activity__item--${item.kind}`}>
						<span class="hp-unity-activity__symbol">
							{#if item.kind === 'user'}
								<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm-8 9a8 8 0 0 1 16 0H4Z" /></svg>
							{:else if item.kind === 'news'}
								<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3h13a2 2 0 0 1 2 2v12h1a1 1 0 0 0 1-1V7h2v9a3 3 0 0 1-3 3H6a4 4 0 0 1-4-4V5a2 2 0 0 1 2-2Zm2 4v2h9V7H6Zm0 5v2h9v-2H6Z" /></svg>
							{:else}
								<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h3l1.4-2h7.2L17 6h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Zm8 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z" /></svg>
							{/if}
						</span>
						<div>
							<strong>{item.who}</strong>
							<p>{item.text}</p>
						</div>
					</article>
				{/each}
			</div>
		</section>
	{/if}

	<section class="hp-unity-discover">
		<div class="hp-unity-photos-panel">
			<div class="hp-unity-section-heading">
				<div><span>{t('Straight from the hotel')}</span><h2>{t('Fresh community photos')}</h2></div>
				<a href="/community/photos">{t('All photos')} →</a>
			</div>

			<div class="hp-unity-photo-grid">
				{#each data.photos as photo, index (photo.id)}
					{@const name = photo.author?.username ?? hotel}
					<button type="button" class={['hp-unity-photo-card', index === 0 && 'hp-unity-photo-card--featured']} onclick={() => (open = photo)} aria-label={t('Open the photo by :name', { name })}>
						<img src={photo.url} alt={t('Community photo by :name', { name })} loading="lazy" />
						<span class="hp-unity-photo-card__shade"></span>
						<span class="hp-unity-photo-card__meta">
							<strong>{name}</strong>
							<small>{t('A new moment from the hotel')}</small>
						</span>
					</button>
				{:else}
					<div class="hp-unity-empty hp-unity-empty--news">
						<span>📷</span>
						<strong>{t('No photos yet')}</strong>
						<p>{t('Photos taken with the camera in the hotel show up here.')}</p>
						<a href="/game/nitro">{t('Enter hotel')}</a>
					</div>
				{/each}
			</div>
		</div>

		<aside class="hp-unity-news-panel">
			<div class="hp-unity-section-heading hp-unity-section-heading--stacked">
				<div><span>{t('Hotel & community')}</span><h2>{t('Today and coming up')}</h2></div>
				<a href="/community/rooms">{t('All rooms')} →</a>
			</div>

			<div class="hp-unity-live-card">
				<span class="hp-unity-live-card__pulse"></span>
				<div>
					<small>{t('In the hotel now')}</small>
					<strong>{t(':count players online', { count: number(data.online) })}</strong>
				</div>
				<a href="/game/nitro">{t('Join')}</a>
			</div>

			<div class="hp-unity-panel-block">
				<div class="hp-unity-panel-block__head">
					<span>{t('Popular rooms')}</span>
					<a href="/community/rooms">{t('All rooms')}</a>
				</div>
				<div class="hp-unity-room-list">
					{#each data.rooms as room (room.id)}
						<a class="hp-unity-room-item" href={`/game/nitro?room=${room.id}`}>
							<span class="hp-unity-room-item__icon">⌂</span>
							<span>
								<strong>{limit(room.name || t('Community room'), 34)}</strong>
								<small>{t('by :name', { name: room.owner || hotel })}</small>
							</span>
							<b>{t(':count online', { count: number(room.users) })}</b>
						</a>
					{:else}
						<div class="hp-unity-panel-empty hp-unity-panel-empty--compact"><strong>{t('There are no rooms with visitors right now.')}</strong></div>
					{/each}
				</div>
			</div>

			{#if data.news.length}
				<div class="hp-unity-panel-block hp-unity-panel-block--news">
					<div class="hp-unity-panel-block__head">
						<span>{t('News')}</span>
						<a href="/community/articles">{t('All news')}</a>
					</div>
					<div class="hp-unity-news-list hp-unity-news-list--compact">
						{#each data.news.slice(0, 2) as article (article.id)}
							<a href={articleHref(article.slug)} class="hp-unity-news-item">
								<span class="hp-unity-news-item__date">
									<strong>{dayOfMonth(article.createdAt) || '—'}</strong>
									<small>{month(article.createdAt) || t('New')}</small>
								</span>
								<span>
									<small>{t('Community news')}</small>
									<strong>{limit(displayTitle(article.title), 46)}</strong>
								</span>
								<i>→</i>
							</a>
						{/each}
					</div>
				</div>
			{/if}
			<div class="hp-unity-panel-block">
				<div class="hp-unity-panel-block__head"><span>{t('Find new friends')}</span></div>
				<form method="GET" action="/community" class="hp-community-search" role="search">
					<label>
						<span aria-hidden="true">⌕</span>
						<input type="search" name="q" value={data.query} minlength="2" maxlength="50" placeholder={t('Search players and news')} aria-label={t('Search players and news')} autocomplete="off" />
					</label>
				</form>
			</div>

			{#if data.user}
				<div class="hp-unity-panel-block">
					<div class="hp-unity-panel-block__head">
						<span>{t('Online Friends')}</span>
						<a href={profileHref(data.user.username)}>{t('My profile')}</a>
					</div>
					{#if data.friends.length}
						<div class="hp-community-friends">
							{#each data.friends as friend (friend.username)}
								<a href={profileHref(friend.username)} title={friend.username}>
									<img src={head(friend.look)} alt="" loading="lazy" />
									<small>{friend.username}</small>
								</a>
							{/each}
						</div>
					{:else}
						<div class="hp-unity-panel-empty hp-unity-panel-empty--compact"><strong>{t('None of your friends are online right now.')}</strong></div>
					{/if}
				</div>
			{/if}

			<div class="hp-unity-panel-block">
				<div class="hp-unity-panel-block__head">
					<span>{t('Popular tags')}</span>
					<a href="/community/tags">{t('View more tags')}</a>
				</div>
				{#if data.tags.length}
					<div class="hp-community-tags">
						{#each data.tags as tag (tag.tag)}
							<a href={`/community/tags?tag=${encodeURIComponent(tag.tag)}`}>{tag.tag} <span>{tag.count}</span></a>
						{/each}
					</div>
				{:else}
					<div class="hp-unity-panel-empty hp-unity-panel-empty--compact"><strong>{t('Nobody has added a tag yet.')}</strong></div>
				{/if}
			</div>

			{#if data.user}
				<div class="hp-unity-panel-block hp-unity-panel-block--news">
					<div class="hp-unity-panel-block__head">
						<span>{t(':hotel vacancies', { hotel })}</span>
						<a href="/community/vacancies">{t('Apply')}</a>
					</div>
					<div class="hp-unity-news-list hp-unity-news-list--compact">
						<a href="/community/vacancies" class="hp-unity-news-item">
							<span class="hp-unity-news-item__date"><strong>{data.vacancies}</strong><small>{t('open')}</small></span>
							<span><small>{t('Join the team')}</small><strong>{t('Available vacancies')}</strong></span>
							<i>→</i>
						</a>
					</div>
				</div>
			{/if}

		</aside>
	</section>
</div>

{#if open}
	{@const name = open.author?.username ?? hotel}
	<div class="hp-community-lightbox" role="dialog" aria-modal="true" aria-label={t('Photo')}>
		<button type="button" class="hp-community-lightbox__shade" onclick={() => (open = null)} aria-label={t('Close')}></button>
		<figure>
			<img src={open.url} alt={t('Community photo by :name', { name })} />
			<figcaption>{t('Photo by :name', { name })}</figcaption>
		</figure>
		<button type="button" class="hp-community-lightbox__close" onclick={() => (open = null)} aria-label={t('Close')}>×</button>
	</div>
{/if}

<style>
	/* The photos keep their own size: the panel is as tall as the sidebar beside it, and the rows would grow with it
	   (one big photo stretched over the whole height). Three rows of 124px: the first photo spans them. */
	.hp-unity-photos-panel {
		align-self: start;
	}

	.hp-unity-photo-grid {
		min-height: 0;
		grid-template-rows: repeat(3, 124px);
		align-content: start;
	}

	.hp-unity-photo-card--featured {
		min-height: 0;
	}

	/* Phones: one photo under the other, as the Prime stylesheet has it. */
	@media (max-width: 700px) {
		.hp-unity-photo-grid {
			grid-template-rows: none;
		}

		.hp-unity-photo-card,
		.hp-unity-photo-card--featured {
			min-height: 210px;
		}
	}

	/* Photo cards are buttons here (they open the picture on the page). */
	.hp-unity-photo-card {
		padding: 0;
		border: 0;
		cursor: zoom-in;
		font: inherit;
		text-align: left;
	}

	.hp-community-lightbox {
		position: fixed;
		inset: 0;
		z-index: 2000;
		display: grid;
		place-items: center;
		padding: 24px;
	}

	.hp-community-lightbox__shade {
		position: absolute;
		inset: 0;
		border: 0;
		background: rgba(2, 5, 3, 0.88);
		cursor: zoom-out;
	}

	.hp-community-lightbox figure {
		position: relative;
		margin: 0;
		max-width: min(100%, 960px);
		text-align: center;
	}

	.hp-community-lightbox img {
		max-width: 100%;
		max-height: calc(100vh - 120px);
		border-radius: 14px;
		image-rendering: pixelated;
		box-shadow: 0 30px 90px rgba(0, 0, 0, 0.6);
	}

	.hp-community-lightbox figcaption {
		margin-top: 12px;
		color: #f7fbf3;
		font-weight: 850;
	}

	.hp-community-lightbox__close {
		position: absolute;
		top: 18px;
		right: 18px;
		width: 42px;
		height: 42px;
		border: 1px solid rgba(255, 255, 255, 0.12);
		border-radius: 14px;
		background: rgba(255, 255, 255, 0.08);
		color: #fff;
		font-size: 22px;
		font-weight: 950;
		cursor: pointer;
	}

	/* The search, friends and tags are CMS features Prime's overview did not have: drawn in the Unity look. */
	.hp-community-search {
		display: flex;
		gap: 10px;
		margin-bottom: 14px;
	}

	.hp-community-search label {
		flex: 1;
		display: flex;
		align-items: center;
		gap: 10px;
		min-width: 0;
		height: 48px;
		padding: 0 14px;
		border-radius: 14px;
		border: 1px solid rgba(255, 255, 255, 0.085);
		background: rgba(0, 0, 0, 0.22);
		color: #9eaa9b;
	}

	.hp-community-search input {
		flex: 1;
		min-width: 0;
		height: 100%;
		border: 0;
		outline: none;
		background: transparent;
		color: #f7fbf3;
		font: inherit;
		font-weight: 800;
	}

	.hp-community-search input::placeholder {
		color: rgba(247, 251, 243, 0.42);
	}

	.hp-community-search label:focus-within {
		border-color: rgba(var(--prime-accent-rgb), 0.38);
	}

	.hp-community-search__count {
		margin: 0 0 12px;
		color: #9eaa9b;
		font-size: 13px;
		font-weight: 800;
	}

	/* A search result is one link over the whole card (the Unity cards are articles). */
	.hp-unity-activity__item {
		position: relative;
	}

	.hp-community-link {
		color: inherit;
		text-decoration: none;
	}

	.hp-community-link::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
	}

	.hp-unity-activity__item:hover {
		border-color: rgba(var(--prime-accent-rgb), 0.28);
	}

	.hp-community-head {
		overflow: hidden;
	}

	/* A head-only picture has its head low in the frame: lift it so the whole head shows. */
	.hp-community-head img {
		width: 100%;
		height: 100%;
		object-fit: none;
		object-position: center -20px;
		image-rendering: pixelated;
	}

	.hp-community-dot {
		display: inline-block;
		width: 8px;
		height: 8px;
		margin-right: 6px;
		border-radius: 50%;
		background: #6b756c;
		vertical-align: middle;
	}

	.hp-community-dot.is-online {
		background: var(--prime-accent);
		box-shadow: 0 0 10px rgba(var(--prime-accent-rgb), 0.8);
	}

	.hp-community-friends {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.hp-community-friends a {
		width: 62px;
		display: flex;
		flex-direction: column;
		align-items: center;
		color: #dfe8dd;
		text-decoration: none;
		font-size: 11px;
		font-weight: 850;
	}

	.hp-community-friends img {
		width: 54px;
		height: 54px;
		object-fit: none;
		object-position: center -13px;
		border-radius: 14px;
		background: rgba(255, 255, 255, 0.04);
		image-rendering: pixelated;
	}

	.hp-community-friends small {
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.hp-community-tags {
		display: flex;
		flex-wrap: wrap;
		gap: 7px;
	}

	.hp-community-tags a {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		height: 30px;
		padding: 0 11px;
		border-radius: 999px;
		border: 1px solid rgba(255, 255, 255, 0.075);
		background: rgba(255, 255, 255, 0.045);
		color: #edf5e8;
		text-decoration: none;
		font-size: 12px;
		font-weight: 900;
		transition: 0.18s ease;
	}

	.hp-community-tags a:hover {
		border-color: rgba(var(--prime-accent-rgb), 0.3);
		color: var(--prime-accent-hover);
	}

	.hp-community-tags span {
		opacity: 0.55;
		font-size: 11px;
	}

	@media (max-width: 640px) {
		.hp-community-search {
			flex-direction: column;
		}
	}
</style>
