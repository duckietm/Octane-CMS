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
				{#if game.key === 'plate-drop'}
					<svg class="gm-card__art" viewBox="0 0 320 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
						<defs><linearGradient id="gm-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6ec3ff" /><stop offset="1" stop-color="#e9f7ff" /></linearGradient></defs>
						<rect width="320" height="160" fill="url(#gm-sky)" />
						<g fill="#fff" opacity=".85"><ellipse cx="52" cy="40" rx="26" ry="9" /><ellipse cx="70" cy="33" rx="16" ry="9" /><ellipse cx="262" cy="70" rx="22" ry="8" /><ellipse cx="246" cy="64" rx="13" ry="8" /></g>
						<g transform="translate(96 14)"><path d="M2 22C2 9 15 2 30 2s28 7 28 20c-5-3-9-3-14 0-5-3-9-3-14 0-5-3-9-3-14 0-5-3-9-3-14 0z" fill="#f25f4c" stroke="#1b2a44" stroke-width="2" stroke-linejoin="round" /><path d="M2 22l24 30M58 22L34 52M30 22v30" stroke="#1b2a44" stroke-width="1" fill="none" /><ellipse cx="30" cy="62" rx="21" ry="10" fill="#e9b25c" stroke="#7b3b12" stroke-width="2" /><ellipse cx="30" cy="61" rx="15" ry="6" fill="#e5492d" /><ellipse cx="30" cy="61" rx="11" ry="4" fill="#ffd95c" /></g>
						<g transform="translate(188 48)"><path d="M2 22C2 9 15 2 30 2s28 7 28 20c-5-3-9-3-14 0-5-3-9-3-14 0-5-3-9-3-14 0-5-3-9-3-14 0z" fill="#3da5f4" stroke="#1b2a44" stroke-width="2" stroke-linejoin="round" /><path d="M2 22l24 30M58 22L34 52M30 22v30" stroke="#1b2a44" stroke-width="1" fill="none" /><rect x="14" y="50" width="32" height="21" rx="3" fill="#ffd9e6" stroke="#8b3a5c" stroke-width="2" /><path d="M14 56c4 5 6-1 10 3s6-2 10 2 6-2 12 0v-8a3 3 0 0 0-3-3H17a3 3 0 0 0-3 3z" fill="#ff7fa8" /><circle cx="30" cy="47" r="3" fill="#e5352d" stroke="#8b1712" stroke-width="1.4" /></g>
						<rect y="136" width="320" height="24" fill="#8a5a36" /><rect y="132" width="320" height="6" fill="#e5352d" /><path d="M0 132h320" stroke="#fff" stroke-width="6" stroke-dasharray="12 12" />
					</svg>
				{:else if game.key === 'fastfood'}
					<div class="gm-card__art" style="background: url('/assets/games/fastfood/ff-logo.png') center 40% / 70% no-repeat, url('/assets/games/fastfood/ff-bg-lobby.jpg') center / cover #0d344d" aria-hidden="true"></div>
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
