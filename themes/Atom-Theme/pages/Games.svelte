<script lang="ts">
	import '#lib/games/games.css';
	import { useTranslator } from '#lib/i18n.ts';
	import type { GamesData } from '#lib/theme.ts';

	/**
	 * The games (Theme settings → Games): one card for every game. embedded: shown in the window over the game
	 * client (no website around it). Styled by /src/lib/games/games.css, so every theme can use this page as it is.
	 */
	let { data, embedded = false }: { data: GamesData; embedded?: boolean } = $props();
	const translate = useTranslator();
	const t = $derived(translate());

	// In the game client's window the keyboard is here, not in the client: Escape asks the client to close the window.
	const escape = (event: KeyboardEvent) => {
		if (embedded && event.key === 'Escape' && window.parent !== window) window.parent.postMessage({ type: 'octane:games-close' }, window.location.origin);
	};
	const base = $derived(embedded ? '/game/games' : '/games');
</script>

<svelte:window onkeydown={escape} />

<svelte:head><title>{t('Games')} - {data.site.hotelName}</title>{#if embedded}<meta name="robots" content="noindex" />{/if}</svelte:head>

<div class={['gm', embedded && 'is-embedded']}>
	<header class="gm-box gm-head">
		<h1>🎮 {t('Games')}</h1>
		<p>{t('Play a quick game against other players, or against robots.')}</p>
	</header>

	<div class="gm-grid">
		{#each data.games as game (game.key)}
			<article class="gm-card">
				{#if game.key === 'fastfood'}
					<div class="gm-card__art" style="background: url('/assets/games/fastfood/ff-logo.png') center 40% / 70% no-repeat, url('/assets/games/fastfood/ff-bg-lobby.jpg') center / cover #0d344d" aria-hidden="true"></div>
				{:else if game.key === 'lostmonkey'}
					<div class="gm-card__art" style="background: url('/assets/games/lostmonkey/lm-logo.png') center 45% / 55% no-repeat, url('/assets/games/lostmonkey/lm-story-a21.jpg') center / cover #0b3d1e" aria-hidden="true"></div>
				{/if}
				<div class="gm-card__body">
					<h2>{game.name}</h2>
					<p>{t(game.text)}</p>
					<ul class="gm-facts">
						<li>{t(':amount players', { amount: game.players })}</li>
						{#if game.open > 0}<li>{t(':amount games open', { amount: game.open })}</li>{/if}
						{#if game.best}<li>🏆 {game.best.username}</li>{/if}
					</ul>
					<a class="gm-link gm-link--go" href={`${base}/${game.key}`}>{t('Play')}</a>
				</div>
			</article>
		{/each}
	</div>
</div>
