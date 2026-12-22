<script lang="ts">
	import '#lib/games/games.css';
	import SnowStorm from '#lib/games/SnowStorm.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { SnowStormData } from '#lib/theme.ts';

	/**
	 * SnowStorm: the game (a snowball fight between two teams), how it is played and its best players. embedded: shown in the window over the game
	 * client. Styled by /src/lib/games/games.css, so every theme can use this page as it is.
	 */
	let { data, embedded = false }: { data: SnowStormData; embedded?: boolean } = $props();
	const translate = useTranslator();
	const t = $derived(translate());

	// In the game client's window the keyboard is here, not in the client: Escape asks the client to close the window.
	const escape = (event: KeyboardEvent) => {
		if (embedded && event.key === 'Escape' && window.parent !== window) window.parent.postMessage({ type: 'octane:games-close' }, window.location.origin);
	};
	const head = (look: string) => `${data.site.avatarImager}${look}&headonly=1&direction=2&head_direction=3&gesture=sml&size=s`;
</script>

<svelte:window onkeydown={escape} />

<svelte:head><title>SnowStorm - {data.site.hotelName}</title>{#if embedded}<meta name="robots" content="noindex" />{/if}</svelte:head>

<div class={['gm', embedded && 'is-embedded']}>
	<header class="gm-box gm-head">
		<h1>SnowStorm</h1>
		<a class="gm-link" href={embedded ? '/game/games' : '/games'}>← {t('Games')}</a>
	</header>

	<section class="gm-box">
		{#if data.user}
			<SnowStorm avatarImager={data.site.avatarImager} />
		{:else}
			<p>{t('Log in to play.')}</p>
			<p><a class="gm-link gm-link--go" href="/login">{t('Login')}</a></p>
		{/if}
	</section>

	<div class="gm-columns">
		<section class="gm-box">
			<h2>{t('How to play')}</h2>
			<ol class="gm-steps">
				<li>{t('Click or tap the snow to walk there. The arrow keys work too.')}</li>
				<li>{t('Click or tap an opponent to throw a snowball at them. Hold Shift to throw straight, or Alt to throw in a high curve over trees and blocks.')}</li>
				<li>{t('You carry up to 5 snowballs. Press Space or the big glove to make a new one: stand still for a second.')}</li>
				<li>{t('Stand at a snowball machine or a pile of snowballs to take them: that is quicker than making them.')}</li>
				<li>{t('A hit is 1 point for your team. After 5 hits a player lies in the snow for a moment: 5 points more!')}</li>
				<li>{t('Whoever gets up again can not be hit for 3 seconds. The team with the most points when the time is up wins.')}</li>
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
			<p><a class="gm-link" href={`${embedded ? '/game/games' : '/games'}/highscores?game=snowstorm`}>🏆 {t('All highscores')}</a></p>
		</section>
	</div>
</div>
