<script lang="ts">
	import '#lib/games/games.css';
	import { replaceState } from '$app/navigation';
	import { GAME_ART, GAME_POINTS } from '#lib/games/art.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { GameHighscoresData } from '#lib/theme.ts';

	/**
	 * The highscores of every game: a tab for each, the three best on a podium, the rest up to 25 in a table, and your
	 * own place. embedded: shown in the window over the game client. Styled by /src/lib/games/games.css, so every theme
	 * can use this page as it is.
	 */
	let { data, embedded = false }: { data: GameHighscoresData; embedded?: boolean } = $props();
	const translate = useTranslator();
	const t = $derived(translate());

	let picked = $state<string | null>(null);
	const selected = $derived(picked ?? data.selected);
	const board = $derived(data.boards.find((each: { key: string }) => each.key === selected) ?? data.boards[0]);
	const base = $derived(embedded ? '/game/games' : '/games');
	/** The podium: second, first, third. */
	const podium = $derived([board.top[1], board.top[0], board.top[2]].map((player, index) => ({ player, place: [2, 1, 3][index] })));

	const escape = (event: KeyboardEvent) => {
		if (embedded && event.key === 'Escape' && window.parent !== window) window.parent.postMessage({ type: 'octane:games-close' }, window.location.origin);
	};

	const pick = (event: MouseEvent, key: string) => {
		if (event.metaKey || event.ctrlKey || event.shiftKey) return;
		event.preventDefault();
		picked = key;
		replaceState(`?game=${key}`, {});
	};

	const head = (look: string) => `${data.site.avatarImager}${look}&headonly=1&direction=2&head_direction=3&gesture=sml&size=s`;
	const figure = (look: string) => `${data.site.avatarImager}${look}&direction=2&head_direction=3&gesture=sml&size=m`;
	const rate = (wins: number, played: number) => (played > 0 ? `${Math.min(100, Math.round((wins / played) * 100))}%` : '–');
	const home = (username: string) => `/home/${encodeURIComponent(username)}`;
	const MEDALS = ['', '🥇', '🥈', '🥉'];
	/** An avatar the imager could not draw (before the page started too): no broken picture. */
	const avatar = (image: HTMLImageElement) => {
		const check = () => {
			if (image.complete && image.naturalWidth === 0) image.style.visibility = 'hidden';
		};
		check();
		image.addEventListener('error', check);
		return { destroy: () => image.removeEventListener('error', check) };
	};
</script>

<svelte:window onkeydown={escape} />

<svelte:head><title>{t('Highscores')} - {data.site.hotelName}</title>{#if embedded}<meta name="robots" content="noindex" />{/if}</svelte:head>

<div class={['gm', embedded && 'is-embedded']}>
	<header class="gm-box gm-head">
		<h1>🏆 {t('Highscores')}</h1>
		<a class="gm-link" href={base}>← {t('Games')}</a>
		<p>{t('The best players of every game: who wins the most?')}</p>
	</header>

	<nav class="gm-hs-tabs" aria-label={t('Games')}>
		{#each data.boards as each (each.key)}
			<a href={`?game=${each.key}`} class={['gm-hs-tab', each.key === board.key && 'is-on']} aria-current={each.key === board.key ? 'page' : undefined} onclick={(event) => pick(event, each.key)}>
				<span class="gm-hs-tab__art" style:background={GAME_ART[each.key]} aria-hidden="true"></span>
				<span>{each.name}</span>
			</a>
		{/each}
	</nav>

	<section class="gm-box gm-hs">
		<div class="gm-hs-banner" style:background={GAME_ART[board.key]}>
			<h2>{board.name}</h2>
			<span>{board.players === 1 ? t('1 player') : t(':amount players', { amount: board.players })}</span>
		</div>

		{#if board.top.length === 0}
			<p class="gm-hs-empty">{t('Nobody has played yet. Be the first!')}</p>
		{:else}
			<ol class="gm-hs-podium">
				{#each podium as { player, place } (place)}
					<li class={[`is-place${place}`, !player && 'is-empty']}>
						{#if player}
							<img class="gm-hs-podium__figure" src={figure(player.look)} alt="" loading="lazy" use:avatar />
							<a href={home(player.username)} target={embedded ? '_blank' : undefined} rel={embedded ? 'noopener' : undefined}>{player.username}</a>
							<small>{player.wins === 1 ? t('1 win') : t(':n wins', { n: player.wins })}</small>
						{/if}
						<span class="gm-hs-podium__block"><b>{MEDALS[place]}</b>{place}</span>
					</li>
				{/each}
			</ol>

			<div class="gm-hs-scroll">
				<table class="gm-top gm-hs-table">
					<thead>
						<tr>
							<th>#</th>
							<th>{t('Player')}</th>
							<th class="is-number">{t('Wins')}</th>
							<th class="is-number">{t(GAME_POINTS[board.key] ?? 'Points')}</th>
							<th class="is-number">{t('Played')}</th>
							<th class="is-number">{t('Win rate')}</th>
						</tr>
					</thead>
					<tbody>
						{#each board.top as player, index (player.username)}
							<tr class={[data.user?.username === player.username && 'is-you']}>
								<td>{index < 3 ? MEDALS[index + 1] : index + 1}</td>
								<td><img src={head(player.look)} alt="" loading="lazy" use:avatar /><a href={home(player.username)} target={embedded ? '_blank' : undefined} rel={embedded ? 'noopener' : undefined}>{player.username}</a></td>
								<td class="is-number">{player.wins}</td>
								<td class="is-number">{player.points}</td>
								<td class="is-number">{player.played}</td>
								<td class="is-number">{rate(player.wins, player.played)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}

		<div class="gm-hs-you">
			{#if !data.user}
				<span>{t('Log in to play.')}</span>
			{:else if board.you?.rank}
				<span>
					<strong>{t('Your place: #:rank of :total', { rank: board.you.rank, total: board.players })}</strong>
					<small>{t('Wins')} {board.you.wins} · {t(GAME_POINTS[board.key] ?? 'Points')} {board.you.points} · {t('Played')} {board.you.played} · {t('Win rate')} {rate(board.you.wins, board.you.played)}</small>
				</span>
			{:else}
				<span>{t('You have not played :game yet.', { game: board.name })}</span>
			{/if}
			<a class="gm-link gm-link--go" href={`${base}/${board.key}`}>{t('Play')}</a>
		</div>
	</section>
</div>
