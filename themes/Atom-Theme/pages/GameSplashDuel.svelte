<script lang="ts">
	import '#lib/games/games.css';
	import SplashDuel from '#lib/games/SplashDuel.svelte';
	import { SPLASHDUEL_BADGES, splashDuelBadgeImage } from '#lib/games/splashDuel.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { SplashDuelData } from '#lib/theme.ts';

	/**
	 * Splash Duel: the game (an original duel on a plank over the pool), how it is played and its best players. embedded: shown in the window over the game
	 * client. Styled by /src/lib/games/games.css, so every theme can use this page as it is.
	 */
	let { data, embedded = false }: { data: SplashDuelData; embedded?: boolean } = $props();
	const translate = useTranslator();
	const t = $derived(translate());

	// In the game client's window the keyboard is here, not in the client: Escape asks the client to close the window.
	const escape = (event: KeyboardEvent) => {
		if (embedded && event.key === 'Escape' && window.parent !== window) window.parent.postMessage({ type: 'octane:games-close' }, window.location.origin);
	};
	const head = (look: string) => `${data.site.avatarImager}${look}&headonly=1&direction=2&head_direction=3&gesture=sml&size=s`;
</script>

<svelte:window onkeydown={escape} />

<svelte:head><title>Splash Duel - {data.site.hotelName}</title>{#if embedded}<meta name="robots" content="noindex" />{/if}</svelte:head>

<div class={['gm', embedded && 'is-embedded']}>
	<header class="gm-box gm-head">
		<h1>Splash Duel</h1>
		<a class="gm-link" href={embedded ? '/game/games' : '/games'}>← {t('Games')}</a>
	</header>

	<section class="gm-box">
		{#if data.user}
			<SplashDuel avatarImager={data.site.avatarImager} />
		{:else}
			<p>{t('Log in to play.')}</p>
			<p><a class="gm-link gm-link--go" href="/login">{t('Login')}</a></p>
		{/if}
	</section>

	<div class="gm-columns">
		<section class="gm-box">
			<h2>{t('How to play')}</h2>
			<ol class="gm-steps">
				<li>{t('Swing your pillow: it pushes the other player to that side. Push them to the side they already lean to!')}</li>
				<li>{t('Block: hold your pillow up when you see a swing coming (the red arrow). A blocked swing leaves the swinger dizzy.')}</li>
				<li>{t('Steady yourself: back to the middle, but you can not block while you do it.')}</li>
				<li>{t('Nobody stands still: a lean grows by itself, faster as the round goes on. Lean too far and you fall in the water.')}</li>
				<li>{t('Keys: ← → swing, ↓ block, ↑ steady. On a phone: the four buttons under the pool.')}</li>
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
		</section>
	</div>

	<section class="gm-box">
		<h2>🏅 {t('Badges')}</h2>
		<p>{t('Win matches to earn badges in the hotel.')}</p>
		<ul class="gm-badges">
			{#each SPLASHDUEL_BADGES as badge (badge.code)}
				{@const wins = data.score?.wins ?? 0}
				<li class={[wins >= badge.wins && 'is-won']}>
					<img src={splashDuelBadgeImage(badge.code)} alt="" width="40" height="40" loading="lazy" />
					<strong>{t(badge.name)}</strong>
					<small>{wins >= badge.wins ? t('Received') : t(':wins / :n wins', { wins, n: badge.wins })}</small>
				</li>
			{/each}
		</ul>
	</section>
</div>
