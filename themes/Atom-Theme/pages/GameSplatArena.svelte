<script lang="ts">
	import '#lib/games/games.css';
	import SplatArena from '#lib/games/SplatArena.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { SplatArenaData } from '#lib/theme.ts';

	/**
	 * Splat Arena: the game (painting tiles on an arena, two to four teams), how it is played and its best players. embedded: shown in the window over the game
	 * client. Styled by /src/lib/games/games.css, so every theme can use this page as it is.
	 */
	let { data, embedded = false }: { data: SplatArenaData; embedded?: boolean } = $props();
	const translate = useTranslator();
	const t = $derived(translate());

	// In the game client's window the keyboard is here, not in the client: Escape asks the client to close the window.
	const escape = (event: KeyboardEvent) => {
		if (embedded && event.key === 'Escape' && window.parent !== window) window.parent.postMessage({ type: 'octane:games-close' }, window.location.origin);
	};
	const head = (look: string) => `${data.site.avatarImager}${look}&headonly=1&direction=2&head_direction=3&gesture=sml&size=s`;
</script>

<svelte:window onkeydown={escape} />

<svelte:head><title>Battle Ball - {data.site.hotelName}</title>{#if embedded}<meta name="robots" content="noindex" />{/if}</svelte:head>

<div class={['gm', embedded && 'is-embedded']}>
	<header class="gm-box gm-head">
		<h1>Battle Ball</h1>
		<a class="gm-link" href={embedded ? '/game/games' : '/games'}>← {t('Games')}</a>
	</header>

	<section class="gm-box">
		{#if data.user}
			<SplatArena avatarImager={data.site.avatarImager} />
		{:else}
			<p>{t('Log in to play.')}</p>
			<p><a class="gm-link gm-link--go" href="/login">{t('Login')}</a></p>
		{/if}
	</section>

	<div class="gm-columns">
		<section class="gm-box">
			<h2>{t('How to play')}</h2>
			<ol class="gm-steps">
				<li>{t('Every tile you land on turns your colour. Land on your own tile again to paint it deeper: the third time locks it for good.')}</li>
				<li>{t("A tile that is not locked can be painted over by anyone. Steal the others' tiles before they lock them!")}</li>
				<li>{t('Power-ups pop up on the arena: bounce onto one to take it and use it when you like.')}</li>
				<li>{t('When the time is up, a tile of yours is worth 1 point and a locked one 3. The most points wins.')}</li>
				<li>{t('Keys: the arrow keys (or WASD) to bounce that way, Space to use your power-up. Or click or tap the tile to bounce to.')}</li>
				<li>{t('On a phone or tablet: push the round pad to bounce that way, let go to bounce on the spot. Or tap the tile to bounce to. The big pink button uses your power-up.')}</li>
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
			<p><a class="gm-link" href={`${embedded ? '/game/games' : '/games'}/highscores?game=splatarena`}>🏆 {t('All highscores')}</a></p>
		</section>
	</div>
</div>
