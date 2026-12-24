<script lang="ts">
	import { formatClock, formatDate } from '#lib/datetime.ts';
	import ArticleCard from '#theme/components/ArticleCard.svelte';
	import ContentCard from '#theme/components/ContentCard.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { CommunityData } from '#lib/theme.ts';

	/** The community front page: search, recommended news, friends online, busy rooms, the top five, tags, vacancies. */
	let { data }: { data: CommunityData } = $props();
	const t = useTranslator();
	const home = (username: string) => `/home/${encodeURIComponent(username)}`;
	const head = (look: string) => `${data.site.avatarImager}${look}&headonly=1&direction=2&head_direction=2`;
	const medal = ['bg-[var(--atom-accent,#eeb425)]', 'bg-gray-400', 'bg-amber-700', 'bg-gray-300', 'bg-gray-300'];
</script>

<svelte:head><title>{t()('Community')} - {data.site.hotelName}</title></svelte:head>

<div class="col-span-12 flex flex-col gap-4 lg:col-span-8">
	<ContentCard icon="duo-chat-icon" title={t()('Community')} subtitle={t()('Find new friends')}>
		<form method="GET" class="flex gap-2" role="search">
			<input name="q" value={data.query} minlength="2" maxlength="50" placeholder={t()('Search')} aria-label={t()('Search')} class="w-full rounded border-4 border-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200" />
			<button class="rounded bg-[var(--atom-accent,#eeb425)] px-4 font-semibold text-white">{t()('Search')}</button>
			{#if data.search}<a href="/community" class="self-center text-sm text-gray-500 hover:underline">{t()('Clear')}</a>{/if}
		</form>

		{#if data.search}
			{const found = $derived(data.search)}
			<p class="text-sm text-gray-500">{t()(':count results for ":search"', { count: found.users.length + found.articles.length, search: found.text })}</p>
			<div class="grid grid-cols-1 gap-4 md:grid-cols-2">
				<section>
					<h3 class="mb-2 font-semibold dark:text-gray-200">{t()('Players')}</h3>
					<ul class="flex flex-col gap-1">
						{#each found.users as user (user.username)}
							<li>
								<a href={home(user.username)} class="flex items-center gap-2 rounded p-1 hover:bg-gray-100 dark:hover:bg-gray-700">
									<img src={head(user.look)} alt="" class="h-10 w-10 object-none" loading="lazy" />
									<span class="min-w-0">
										<span class="flex items-center gap-1 font-semibold dark:text-gray-200"><span class={['h-2 w-2 rounded-full', user.online ? 'bg-green-500' : 'bg-gray-400']}></span>{user.username}</span>
										<span class="block truncate text-xs text-gray-500">{user.motto}</span>
									</span>
								</a>
							</li>
						{:else}
							<li class="text-sm text-gray-500">{t()('No users found.')}</li>
						{/each}
					</ul>
				</section>
				<section>
					<h3 class="mb-2 font-semibold dark:text-gray-200">{t()('News')}</h3>
					<ul class="flex flex-col gap-1">
						{#each found.articles as article (article.slug)}
							<li>
								<a href={`/community/article/${encodeURIComponent(article.slug)}`} class="block rounded p-1 hover:bg-gray-100 dark:hover:bg-gray-700">
									<span class="block truncate font-semibold dark:text-gray-200">{article.title}</span>
									<span class="block truncate text-xs text-gray-500">{article.shortStory}</span>
								</a>
							</li>
						{:else}
							<li class="text-sm text-gray-500">{t()('No news found for ":search".', { search: found.text })}</li>
						{/each}
					</ul>
				</section>
			</div>
		{/if}
	</ContentCard>

	<ContentCard icon="article-icon" title={t()('Recommended news')} subtitle={t()('Keep up to date with the latest hotel gossip.')}>
		<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
			{#each data.news as article (article.id)}
				<ArticleCard {article} imager={data.site.avatarImager} hotelName={data.site.hotelName} />
			{:else}
				<p class="dark:text-gray-400">{t()('There is currently no articles')}</p>
			{/each}
		</div>
		<a href="/community/articles" class="self-end text-sm font-semibold text-[var(--atom-accent-dark,#d49f1c)] hover:underline">{t()('More news')} &rarr;</a>
	</ContentCard>

	<ContentCard icon="hotel-icon" title={t()('Rooms')} subtitle={t()('Go to this room')}>
		<ul class="flex flex-col divide-y divide-gray-200 dark:divide-gray-700">
			{#each data.rooms as room (room.id)}
				<li class="flex items-center gap-3 py-2">
					<span class="flex h-10 w-14 shrink-0 items-center justify-center rounded bg-green-100 text-sm font-semibold text-green-700 dark:bg-green-900/40 dark:text-green-300">{room.users}/{room.max}</span>
					<span class="min-w-0 flex-1">
						<span class="block truncate font-semibold dark:text-gray-200">{room.name}</span>
						<span class="block truncate text-xs text-gray-500">{room.description || room.owner}</span>
					</span>
					{#if data.user}<a href={`/game/nitro?room=${room.id}`} class="shrink-0 rounded bg-[var(--atom-accent,#eeb425)] px-3 py-1 text-sm font-semibold text-white hover:bg-[var(--atom-accent-dark,#d49f1c)]">{t()('Go to this room')}</a>{/if}
				</li>
			{:else}
				<li class="py-2 text-sm text-gray-500">{t()('There are no rooms with visitors right now.')}</li>
			{/each}
		</ul>
	</ContentCard>
</div>

<div class="col-span-12 flex flex-col gap-4 lg:col-span-4">
	{#if data.events}
		<!-- The next events (housekeeping: Community → Events), while the event calendar is on. -->
		<ContentCard icon="chat-icon" title={t()('Coming up')} subtitle={t()('Event calendar')}>
			<ul class="flex flex-col gap-2">
				{#each data.events as event (event.id)}
					<li>
						<a href={`/community/events?month=${event.startsAt.slice(0, 7)}#event-${event.id}`} class="flex items-center gap-3 dark:text-gray-200">
							<span class="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded bg-[var(--atom-accent,#eeb425)] leading-none text-gray-900"><b>{formatDate(event.startsAt, data.locale, { day: 'numeric' })}</b><small class="text-[10px] uppercase">{formatDate(event.startsAt, data.locale, { month: 'short' })}</small></span>
							<span class="min-w-0"><strong class="block truncate">{event.title}</strong><small class="text-gray-500">{formatClock(event.startsAt, data.locale)}{#if event.host}{' · '}{event.host}{/if}</small></span>
						</a>
					</li>
				{:else}
					<li class="text-sm text-gray-500">{t()('No events planned yet.')}</li>
				{/each}
			</ul>
			<a href="/community/events" class="self-end text-sm font-semibold text-[var(--atom-accent-dark,#d49f1c)] hover:underline">{t()('Event calendar')} &rarr;</a>
		</ContentCard>
	{/if}

	{#if data.user}
		<ContentCard icon="friends-icon" title={t()('Online Friends')} subtitle={t()('Find new friends')}>
			<div class="flex flex-wrap gap-2">
				{#each data.friends as friend (friend.username)}
					<a href={home(friend.username)} title={friend.username} class="flex w-16 flex-col items-center text-xs dark:text-gray-300">
						<img src={head(friend.look)} alt="" class="h-12 w-12 object-none" loading="lazy" />
						<span class="w-full truncate text-center">{friend.username}</span>
					</a>
				{:else}
					<p class="text-sm text-gray-500">{t()('None of your friends are online right now.')}</p>
				{/each}
			</div>
		</ContentCard>
	{/if}

	<ContentCard icon="lighthouse-icon" title={t()('Top 5 :hotel', { hotel: data.site.hotelName })} subtitle={t()('Achievement points')}>
		<ol class="flex flex-col gap-2">
			{#each data.top as player, index (player.username)}
				<li class="flex items-center gap-2">
					<span class={['flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white', medal[index]]}>{index + 1}</span>
					<img src={head(player.look)} alt="" class="h-10 w-10 object-none" loading="lazy" />
					<a href={home(player.username)} class="flex-1 truncate font-semibold hover:underline dark:text-gray-200">{player.username}</a>
					<span class="text-sm text-gray-500">{player.score.toLocaleString(data.locale)}</span>
				</li>
			{/each}
		</ol>
		<a href="/leaderboard" class="self-end text-sm font-semibold text-[var(--atom-accent-dark,#d49f1c)] hover:underline">{t()('Leaderboards')} &rarr;</a>
	</ContentCard>

	<ContentCard icon="chat-icon" title={t()('Popular tags')} subtitle={t()('Search for a tag to find users with the same interests.')}>
		<div class="flex flex-wrap gap-2">
			{#each data.tags as tag (tag.tag)}
				<a href={`/community/tags?tag=${encodeURIComponent(tag.tag)}`} class="rounded-full bg-gray-100 px-3 py-1 text-sm hover:bg-[var(--atom-accent,#eeb425)] hover:text-white dark:bg-gray-700 dark:text-gray-200">{tag.tag} <span class="text-xs opacity-60">{tag.count}</span></a>
			{:else}
				<p class="text-sm text-gray-500">{t()('Nobody has added a tag yet.')}</p>
			{/each}
		</div>
		<a href="/community/tags" class="self-end text-sm font-semibold text-[var(--atom-accent-dark,#d49f1c)] hover:underline">{t()('View more tags')} &rarr;</a>
	</ContentCard>

	{#if data.user}
		<a href="/community/vacancies" class="flex items-center gap-3 rounded-lg bg-[#327fa8] p-4 text-white shadow-sm hover:brightness-110">
			<img src="/assets/images/vacancies/team-work.png" alt="" class="h-14" />
			<span>
				<span class="block font-semibold">{t()(':hotel vacancies', { hotel: data.site.hotelName })}</span>
				<span class="text-sm text-white/80">{t()('Available vacancies')}: {data.vacancies}</span>
			</span>
		</a>
	{/if}
</div>
