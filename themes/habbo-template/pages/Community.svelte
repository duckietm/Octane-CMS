<script lang="ts">
	import { formatClock, formatDate } from '#lib/datetime.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { CommunityData } from '#lib/theme.ts';

	/** The community front page in the hotel look: search, news and busy rooms, with friends, the top five, tags and vacancies beside them. */
	let { data }: { data: CommunityData } = $props();
	const t = useTranslator();
	const hotel = $derived(data.site.hotelName);
	const home = (username: string) => `/home/${encodeURIComponent(username)}`;
	const head = (look: string) => `${data.site.avatarImager}${look}&headonly=1&direction=2&head_direction=2`;
	const href = (slug: string) => `/community/article/${encodeURIComponent(slug)}`;
	const image = (file: string) => (file ? `url(${JSON.stringify(`/storage/${file}`)})` : undefined);
	const day = (iso: string | null) => (iso ? formatDate(new Date(iso), data.locale, { year: 'numeric', month: 'short', day: 'numeric' }) : '');
</script>

<svelte:head><title>{t()('Community')} - {hotel}</title></svelte:head>

<div class="hb-home hb-home-flat">
	<div class="flex min-w-0 flex-col gap-8">
		<section>
			<h1 class="hb-title hb-condensed">{t()('Community')}</h1>
			<p class="hb-com-lead">{t()('Find new friends')}</p>
			<form method="GET" class="hb-com-search" role="search">
				<input name="q" value={data.query} minlength="2" maxlength="50" placeholder={t()('Search')} aria-label={t()('Search')} />
				<button class="hb-btn hb-btn-blue">{t()('Search')}</button>
				{#if data.search}<a href="/community" class="hb-com-clear">{t()('Clear')}</a>{/if}
			</form>

			{#if data.search}
				{const found = $derived(data.search)}
				<p class="hb-com-lead">{t()(':count results for ":search"', { count: found.users.length + found.articles.length, search: found.text })}</p>
				<div class="hb-com-results">
					<section class="hb-com-panel">
						<h3 class="hb-condensed">{t()('Players')}</h3>
						<ul>
							{#each found.users as user (user.username)}
								<li>
									<a href={home(user.username)} class="hb-com-person">
										<img src={head(user.look)} alt="" loading="lazy" />
										<span class="min-w-0">
											<b><i class={['hb-dot', user.online && 'hb-dot-on']}></i>{user.username}</b>
											<small>{user.motto}</small>
										</span>
									</a>
								</li>
							{:else}
								<li class="hb-com-none">{t()('No users found.')}</li>
							{/each}
						</ul>
					</section>
					<section class="hb-com-panel">
						<h3 class="hb-condensed">{t()('News')}</h3>
						<ul>
							{#each found.articles as article (article.slug)}
								<li>
									<a href={href(article.slug)} class="hb-com-person">
										<span class="min-w-0"><b>{article.title}</b><small>{article.shortStory}</small></span>
									</a>
								</li>
							{:else}
								<li class="hb-com-none">{t()('No news found for ":search".', { search: found.text })}</li>
							{/each}
						</ul>
					</section>
				</div>
			{/if}
		</section>

		<section>
			<h2 class="hb-title hb-condensed mb-5">{t()('Recommended news')}</h2>
			<ul class="hb-news-list">
				{#each data.news as article (article.id)}
					<li class="hb-card">
						<a href={href(article.slug)} class="hb-card-thumb" style:background-image={image(article.image)} aria-label={article.title}></a>
						<div class="min-w-0">
							<h3 class="hb-condensed"><a href={href(article.slug)}>{article.title}</a></h3>
							<p class="hb-meta">
								{day(article.createdAt)}{#if article.tags.length}<span>&nbsp;|&nbsp;</span>{#each article.tags as tag, index (tag.id)}<a href={`/community/articles?tag=${tag.id}`}><b>{tag.name}</b></a>{index < article.tags.length - 1 ? ', ' : ''}{/each}{/if}
							</p>
							{#if article.shortStory}<p class="hb-summary line-clamp-3">{article.shortStory}</p>{/if}
						</div>
					</li>
				{:else}
					<li class="hb-empty">{t()('There is currently no articles')}</li>
				{/each}
			</ul>
			<div class="hb-more hb-condensed"><a href="/community/articles">{t()('More news')}</a></div>
		</section>

		<section>
			<h2 class="hb-title hb-condensed mb-5">{t()('Rooms')}</h2>
			<ul class="hb-com-rooms">
				{#each data.rooms as room (room.id)}
					<li>
						<span class="hb-com-count">{room.users}/{room.max}</span>
						<span class="min-w-0 flex-1">
							<b>{room.name}</b>
							<small>{room.description || room.owner}</small>
						</span>
						{#if data.user}<a href={`/game/nitro?room=${room.id}`} class="hb-btn hb-btn-green">{t()('Go to this room')}</a>{/if}
					</li>
				{:else}
					<li class="hb-com-none">{t()('There are no rooms with visitors right now.')}</li>
				{/each}
			</ul>
			<div class="hb-more hb-condensed"><a href="/community/rooms">{t()('Room Gallery')}</a></div>
		</section>
	</div>

	<aside class="flex flex-col gap-6">
		{#if data.events}
			<!-- The next events (housekeeping: Community → Events), while the event calendar is on. -->
			<section class="hb-box">
				<h3 class="hb-condensed">{t()('Coming up')}</h3>
				<div class="hb-box-body hb-com-events">
					{#each data.events as event (event.id)}
						<a href={`/community/events?month=${event.startsAt.slice(0, 7)}#event-${event.id}`}>
							<span class="hb-com-event-date"><b>{formatDate(event.startsAt, data.locale, { day: 'numeric' })}</b><small>{formatDate(event.startsAt, data.locale, { month: 'short' })}</small></span>
							<span><strong>{event.title}</strong><small>{formatClock(event.startsAt, data.locale)}{#if event.host}{' · '}{event.host}{/if}</small></span>
						</a>
					{:else}
						<p>{t()('No events planned yet.')}</p>
					{/each}
					<p class="hb-com-link"><a href="/community/events">{t()('Event calendar')} &rsaquo;</a></p>
				</div>
			</section>
		{/if}

		{#if data.user}
			<section class="hb-box">
				<h3 class="hb-condensed">{t()('Online Friends')}</h3>
				<div class="hb-box-body hb-com-friends">
					{#each data.friends as friend (friend.username)}
						<a href={home(friend.username)} title={friend.username}>
							<img src={head(friend.look)} alt="" loading="lazy" />
							<span>{friend.username}</span>
						</a>
					{:else}
						<p>{t()('None of your friends are online right now.')}</p>
					{/each}
				</div>
			</section>
		{/if}

		<section class="hb-box">
			<h3 class="hb-condensed">{t()('Top 5 :hotel', { hotel })}</h3>
			<ol class="hb-box-body hb-com-top">
				{#each data.top as player, index (player.username)}
					<li>
						<span class={['hb-com-rank', `hb-com-rank-${index + 1}`]}>{index + 1}</span>
						<img src={head(player.look)} alt="" loading="lazy" />
						<a href={home(player.username)}>{player.username}</a>
						<span class="hb-com-score">{player.score.toLocaleString(data.locale)}</span>
					</li>
				{/each}
				<li class="hb-com-link"><a href="/leaderboard">{t()('Leaderboards')} &rsaquo;</a></li>
			</ol>
		</section>

		<section class="hb-box">
			<h3 class="hb-condensed">{t()('Popular tags')}</h3>
			<div class="hb-box-body">
				<p class="mb-3">{t()('Search for a tag to find users with the same interests.')}</p>
				<div class="hb-com-tags">
					{#each data.tags as tag (tag.tag)}
						<a href={`/community/tags?tag=${encodeURIComponent(tag.tag)}`}>{tag.tag} <small>{tag.count}</small></a>
					{:else}
						<p>{t()('Nobody has added a tag yet.')}</p>
					{/each}
				</div>
				<p class="hb-com-link"><a href="/community/tags">{t()('View more tags')} &rsaquo;</a></p>
			</div>
		</section>

		{#if data.user}
			<a href="/community/vacancies" class="hb-box hb-com-vacancies">
				<img src="/assets/images/vacancies/team-work.png" alt="" />
				<span>
					<b class="hb-condensed">{t()(':hotel vacancies', { hotel })}</b>
					<small>{t()('Available vacancies')}: {data.vacancies}</small>
				</span>
			</a>
		{/if}
	</aside>
</div>

<style>
	.hb-com-events {
		display: grid;
		gap: 10px;
	}

	.hb-com-events > a {
		display: grid;
		grid-template-columns: 46px minmax(0, 1fr);
		gap: 10px;
		align-items: center;
		color: inherit;
		text-decoration: none;
	}

	.hb-com-events strong,
	.hb-com-events small {
		display: block;
	}

	.hb-com-events small {
		opacity: 0.8;
	}

	.hb-com-event-date {
		display: grid;
		place-items: center;
		height: 46px;
		border-radius: 6px;
		background: rgba(255, 255, 255, 0.12);
		line-height: 1;
		text-transform: uppercase;
	}

	.hb-com-event-date b {
		font-size: 18px;
	}
</style>
