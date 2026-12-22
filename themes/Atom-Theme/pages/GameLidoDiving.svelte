<script lang="ts">
	import '#lib/games/games.css';
	import LidoDiving from '#lib/games/LidoDiving.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { LidoDivingData } from '#lib/theme.ts';

	/**
	 * Lido Diving: the game (the public pool with its high diving board), how it is played and its best players. embedded: shown in the window over the game
	 * client. Styled by /src/lib/games/games.css, so every theme can use this page as it is.
	 */
	let { data, embedded = false }: { data: LidoDivingData; embedded?: boolean } = $props();
	const translate = useTranslator();
	const t = $derived(translate());

	// In the game client's window the keyboard is here, not in the client: Escape asks the client to close the window.
	const escape = (event: KeyboardEvent) => {
		if (embedded && event.key === 'Escape' && window.parent !== window) window.parent.postMessage({ type: 'octane:games-close' }, window.location.origin);
	};
	const head = (look: string) => `${data.site.avatarImager}${look}&headonly=1&direction=2&head_direction=3&gesture=sml&size=s`;
</script>

<svelte:window onkeydown={escape} />

<svelte:head><title>Lido Diving - {data.site.hotelName}</title>{#if embedded}<meta name="robots" content="noindex" />{/if}</svelte:head>

<div class={['gm', embedded && 'is-embedded']}>
	<header class="gm-box gm-head">
		<h1>Lido Diving</h1>
		<a class="gm-link" href={embedded ? '/game/games' : '/games'}>← {t('Games')}</a>
	</header>

	<section class="gm-box">
		{#if data.user}
			<LidoDiving avatarImager={data.site.avatarImager} />
		{:else}
			<p>{t('Log in to play.')}</p>
			<p><a class="gm-link gm-link--go" href="/login">{t('Login')}</a></p>
		{/if}
	</section>

	<div class="gm-columns">
		<section class="gm-box">
			<h2>{t('How to play')}</h2>
			<ol class="gm-steps">
				<li>{t('Change into your swimwear in one of the stalls. Then walk to the diving pool and join the queue: the lift takes you up.')}</li>
				<li>{t('Hold A or D to sprint down the board and press Space at the very end: the later, the higher you jump.')}</li>
				<li>{t('In the air, show as many different tricks as you can. Hold each for a moment: a trick shown too short does not count.')}</li>
				<li>{t('Go into the water well: head first and stretched is the best (S, then X), a cannonball (D) makes a big splash. Still turning is a belly flop!')}</li>
				<li>{t('The jury on the benches gives up to 10 points: 3 for the jump, 4 for the tricks, 3 for the entry. The other visitors can rate you too.')}</li>
				<li>{t('A dive of 8 points or more counts as a win in the highscores.')}</li>
				<li>{t('On a phone or tablet there are big buttons under the pool: hold Run, tap Jump, then tap the tricks.')}</li>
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
			<p><a class="gm-link" href={`${embedded ? '/game/games' : '/games'}/highscores?game=lidodiving`}>🏆 {t('All highscores')}</a></p>
		</section>
	</div>
</div>
