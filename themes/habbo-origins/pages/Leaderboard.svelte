<script lang="ts">
	import Panel from '../components/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { LeaderboardData } from '#lib/theme.ts';

	/** habbo-origins' leaderboards: an Origins box per board, the top three with gold, silver and bronze places. */
	let { data }: { data: LeaderboardData } = $props();
	const translate = useTranslator();
	const t = $derived(translate());
	const boards = [
		['credits', 'Most credits', '/assets/images/icons/currency/credits.png'],
		['duckets', 'Most duckets', '/assets/images/icons/currency/duckets.png'],
		['diamonds', 'Most diamonds', '/assets/images/icons/currency/diamonds.png'],
		['mostOnline', 'Most online time', null],
		['respectsReceived', 'Most respects', null],
		['achievementScores', 'Highest achievement score', null]
	] as const;
	const value = (key: string, amount: number) => (key === 'mostOnline' ? `${Math.floor(amount / 3600).toLocaleString(data.locale)} ${t('hours')}` : amount.toLocaleString(data.locale));
</script>

<svelte:head><title>{t('Leaderboards')} - {data.site.hotelName}</title></svelte:head>

<div class="ho-community">
	<h1 class="ho-title ho-title-big">{t('Leaderboards')}</h1>
	<div class="ho-boards">
		{#each boards as [key, title, icon] (key)}
			<Panel title={t(title)}>
				<ol class="ho-board">
					{#each data.boards[key] ?? [] as entry, index (entry.user.username)}
						<li class={index < 3 ? `ho-place-${index + 1}` : undefined}>
							<span class="ho-place">{index + 1}</span>
							<span class="ho-rare-head"><img src={`${data.site.avatarImager}${entry.user.look}&headonly=1&size=s&direction=2&head_direction=3`} alt="" /></span>
							<a href={`/home/${encodeURIComponent(entry.user.username)}`}>{entry.user.username}</a>
							<span class="ho-board-value">{#if icon}<img src={icon} alt="" />{/if}{value(key, entry.value)}</span>
						</li>
					{:else}
						<li class="ho-muted">{t('There is currently nothing to show here')}</li>
					{/each}
				</ol>
			</Panel>
		{/each}
	</div>
</div>
