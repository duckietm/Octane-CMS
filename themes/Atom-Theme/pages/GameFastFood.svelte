<script lang="ts">
	import '#lib/games/games.css';
	import FastFood from '#lib/games/FastFood.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { FastFoodData } from '#lib/theme.ts';

	/**
	 * Fast Food: the game (ported from the hotel client), how it is played and its best players. embedded: shown in the window over the game
	 * client. Styled by /src/lib/games/games.css, so every theme can use this page as it is.
	 */
	let { data, embedded = false }: { data: FastFoodData; embedded?: boolean } = $props();
	const translate = useTranslator();
	const t = $derived(translate());

	// In the game client's window the keyboard is here, not in the client: Escape asks the client to close the window.
	const escape = (event: KeyboardEvent) => {
		if (embedded && event.key === 'Escape' && window.parent !== window) window.parent.postMessage({ type: 'octane:games-close' }, window.location.origin);
	};
	const head = (look: string) => `${data.site.avatarImager}${look}&headonly=1&direction=2&head_direction=3&gesture=sml&size=s`;
</script>

<svelte:window onkeydown={escape} />

<svelte:head><title>Fast Food - {data.site.hotelName}</title>{#if embedded}<meta name="robots" content="noindex" />{/if}</svelte:head>

<div class={['gm', embedded && 'is-embedded']}>
	<header class="gm-box gm-head">
		<h1>Fast Food</h1>
		<a class="gm-link" href={embedded ? '/game/games' : '/games'}>← {t('Games')}</a>
	</header>

	<section class="gm-box">
		{#if data.user}
			<FastFood avatarImager={data.site.avatarImager} />
		{:else}
			<p>{t('Log in to play.')}</p>
			<p><a class="gm-link gm-link--go" href="/login">{t('Login')}</a></p>
		{/if}
	</section>

	<div class="gm-columns">
		<section class="gm-box">
			<h2>{t('How to play')}</h2>
			<ol class="gm-steps">
				<li>{t('Wait for the plate to be ready, then press the space bar (or the big button) to drop it.')}</li>
				<li>{t('Press again to open the parachute: too late and the plate hits the table too hard.')}</li>
				<li>{t('The later you open it, the faster the plate is served. The diners show you how close it is!')}</li>
				<li>{t('A plate served may bring a power-up: press E (or the small button) to use it.')}</li>
				<li>{t('The first to fill their stars wins; after five minutes, whoever has the most.')}</li>
			</ol>
		</section>

		<section class="gm-box">
			<h2>🏆 {t('Best players')}</h2>
			{#if data.top.length === 0}
				<p>{t('Nobody has played yet. Be the first!')}</p>
			{:else}
				<table class="gm-top">
					<thead><tr><th>#</th><th>{t('Player')}</th><th class="is-number">{t('Wins')}</th><th class="is-number">{t('Played')}</th></tr></thead>
					<tbody>
						{#each data.top as player, index (player.username)}
							<tr>
								<td>{index + 1}</td>
								<td><img src={head(player.look)} alt="" loading="lazy" /><a href={`/home/${encodeURIComponent(player.username)}`} target={embedded ? '_blank' : undefined} rel={embedded ? 'noopener' : undefined}>{player.username}</a></td>
								<td class="is-number">{player.wins}</td>
								<td class="is-number">{player.played}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			{/if}
			{#if data.score && data.score.played > 0}<p>{data.user?.username}: {t('Wins')} {data.score.wins} · {t('Played')} {data.score.played}</p>{/if}
			<p><a class="gm-link" href={`${embedded ? '/game/games' : '/games'}/highscores?game=fastfood`}>🏆 {t('All highscores')}</a></p>
		</section>
	</div>
</div>
