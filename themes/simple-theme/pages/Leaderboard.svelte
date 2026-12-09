<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';
	import type { LeaderboardData } from '#lib/theme.ts';

	/**
	 * The leaderboards in the 2010 frame: six boxes with the glossy title bar, every place a row with its number (gold,
	 * silver and bronze for the first three), the player's head, name and score.
	 */
	let { data }: { data: LeaderboardData } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const boards = [
		['credits', 'Most credits', '/assets/images/icons/currency/credits.png', ''],
		['duckets', 'Most duckets', '/assets/images/icons/currency/duckets.png', ''],
		['diamonds', 'Most diamonds', '/assets/images/icons/currency/diamonds.png', ''],
		['mostOnline', 'Most online time', null, 'classic-box-green'],
		['respectsReceived', 'Most respects', null, 'classic-box-green'],
		['achievementScores', 'Highest achievement score', null, 'classic-box-orange']
	] as const;
	const medal = ['is-gold', 'is-silver', 'is-bronze'];
	const value = (key: string, amount: number) => (key === 'mostOnline' ? `${Math.floor(amount / 3600).toLocaleString(data.locale)} ${t('hours')}` : amount.toLocaleString(data.locale));
</script>

<svelte:head><title>{t('Leaderboards')} - {data.site.hotelName}</title></svelte:head>

<div class="classic-leaderboards">
	{#each boards as [key, title, icon, colour] (key)}
		<section class={['classic-box', colour]}>
			<h2 class="classic-box-title">{#if icon}<img src={icon} alt="" class="classic-leader-icon" />{/if}{t(title)}</h2>
			<div class="classic-box-body">
				<ol class="classic-leader-list">
					{#each data.boards[key] ?? [] as entry, index (entry.user.username)}
						<li>
							<span class={['classic-leader-place', medal[index]]}>{index + 1}</span>
							<img src={`${data.site.avatarImager}${entry.user.look}&headonly=1&size=s`} alt="" class="classic-leader-head" />
							<a href={`/home/${encodeURIComponent(entry.user.username)}`}>{entry.user.username}</a>
							<b>{value(key, entry.value)}</b>
						</li>
					{:else}
						<li class="classic-empty">{t('There is currently nothing to show here')}</li>
					{/each}
				</ol>
			</div>
		</section>
	{/each}
</div>
