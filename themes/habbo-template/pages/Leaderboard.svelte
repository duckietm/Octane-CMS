<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';
	import type { LeaderboardData } from '#lib/theme.ts';

	/**
	 * The leaderboards in the hotel look: a card per board with its icon, the top three on a podium (gold in the middle,
	 * waving and crowned; silver left; bronze right, each standing on a block of its colour), places 4 to 9 below.
	 */
	let { data }: { data: LeaderboardData } = $props();
	const t = useTranslator();
	const hotel = $derived(data.site.hotelName);

	type Icon = { src: string } | { svg: string };
	const ICONS = '/themes/habbo-template/icons';
	// The clock and the trophy are own drawings (24 x 24, currentColor); the rest come from the hotel's sprite sheet.
	const CLOCK = 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm0 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm-1 2h2v5.2l3.6 2.1-1 1.7-4.6-2.7Z';
	const TROPHY = 'M7 3h10v2h3v2a5 5 0 0 1-4.2 4.9A5 5 0 0 1 13 14.9V17h3v4H8v-4h3v-2.1a5 5 0 0 1-2.8-3A5 5 0 0 1 4 7V5h3Zm-1 4a3 3 0 0 0 1 2.2V7Zm12 0v2.2A3 3 0 0 0 18 7Z';
	const BOARDS: { key: string; title: string; icon: Icon; tone: string }[] = [
		{ key: 'credits', title: 'Most credits', icon: { src: `${ICONS}/credits.png` }, tone: '#f0b419' },
		{ key: 'duckets', title: 'Most duckets', icon: { src: `${ICONS}/duckets.png` }, tone: '#b25bd8' },
		{ key: 'diamonds', title: 'Most diamonds', icon: { src: `${ICONS}/diamonds.png` }, tone: '#43c6dd' },
		{ key: 'mostOnline', title: 'Most online time', icon: { svg: CLOCK }, tone: '#5fd36c' },
		{ key: 'respectsReceived', title: 'Most respects', icon: { src: `${ICONS}/respects.png` }, tone: '#e2416d' },
		{ key: 'achievementScores', title: 'Highest achievement score', icon: { svg: TROPHY }, tone: '#ffb020' }
	];
	type Entry = { user: { username: string; look: string; online: boolean }; value: number };
	const entries = (key: string) => ((data.boards as Record<string, Entry[]>)[key] ?? []) as Entry[];

	const number = (amount: number) => amount.toLocaleString(data.locale);
	const value = (key: string, amount: number) => (key === 'mostOnline' ? `${number(Math.floor(amount / 3600))} ${t()('hours')}` : number(amount));
	const body = (look: string, winner: boolean) => `${data.site.avatarImager}${look}&direction=${winner ? 3 : 2}&head_direction=${winner ? 3 : 2}&gesture=sml${winner ? '&action=wav' : ''}`;
	const head = (look: string) => `${data.site.avatarImager}${look}&headonly=1&direction=2&head_direction=2&gesture=sml`;
	const home = (name: string) => `/home/${encodeURIComponent(name)}`;
	/** Podium order: second, first, third. */
	const podium = (list: Entry[]) => [list[1], list[0], list[2]].map((entry, slot) => ({ entry, place: [2, 1, 3][slot] })).filter((each) => each.entry);
</script>

<svelte:head><title>{t()('Leaderboards')} - {hotel}</title></svelte:head>

{#snippet icon(item: Icon)}
	{#if 'src' in item}<img src={item.src} alt="" />{:else}<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d={item.svg} /></svg>{/if}
{/snippet}

<header class="hb-static hb-page-head">
	<h1 class="hb-condensed">{t()('Leaderboards')}</h1>
	<p>{t()('The best players of :hotel. Staff are not counted. Updated every minute.', { hotel })}</p>
</header>

<div class="hb-boards">
	{#each BOARDS as board (board.key)}
		{const list = $derived(entries(board.key))}
		<section class="hb-board" style:--hb-board-tone={board.tone}>
			<h2 class="hb-condensed"><span class="hb-board-icon">{@render icon(board.icon)}</span>{t()(board.title)}</h2>

			{#if list.length}
				<ol class="hb-podium" aria-label={t()('Top three')}>
					{#each podium(list) as { entry, place } (place)}
						<li class={`hb-podium-${place}`}>
							<a href={home(entry.user.username)} class="hb-podium-player" title={entry.user.username}>
								{#if place === 1}
									<svg class="hb-crown" viewBox="0 0 26 16" aria-hidden="true"><path fill="#ffd54a" stroke="#a8740a" stroke-width="1.5" d="M2 14 1 3l6.5 5L13 1l5.5 7L25 3l-1 11Z" /><circle cx="13" cy="10" r="1.8" fill="#e2416d" /></svg>
								{/if}
								<img src={body(entry.user.look, place === 1)} alt="" loading="lazy" />
								<span class="hb-podium-name">{entry.user.username}</span>
							</a>
							<div class="hb-podium-block">
								<b>{place}</b>
								<span class="hb-podium-value">{value(board.key, entry.value)}</span>
							</div>
						</li>
					{/each}
				</ol>

				{#if list.length > 3}
					<ol class="hb-board-rest" start="4">
						{#each list.slice(3) as entry, index (entry.user.username)}
							<li>
								<span class="hb-board-place">{index + 4}</span>
								<img src={head(entry.user.look)} alt="" loading="lazy" />
								<a href={home(entry.user.username)}>{entry.user.username}</a>
								<span class="hb-board-value">{value(board.key, entry.value)}</span>
							</li>
						{/each}
					</ol>
				{/if}
			{:else}
				<p class="hb-com-none">{t()('There is currently nothing to show here')}</p>
			{/if}
		</section>
	{/each}
</div>
