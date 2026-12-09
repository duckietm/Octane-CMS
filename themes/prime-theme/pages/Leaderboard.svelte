<script lang="ts">
	import '../components/community-2-leaderboard.css';
	import { useTranslator } from '#lib/i18n.ts';
	import type { LeaderboardData } from '#lib/theme.ts';
	import { formatNumber } from '../components/prime';

	/**
	 * The Prime leaderboards (leaderboard.blade.php): the hero with the tabs and numbers, the podium of the first board
	 * and a card per board. The boards are the ones Octane CMS keeps (credits, duckets, diamonds, online time,
	 * respects, achievement score), each with its top nine; players with the same value share a rank.
	 */
	let { data }: { data: LeaderboardData } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const hotel = $derived(data.site.hotelName);
	const number = (value: number) => formatNumber(data.locale, value);

	type Key = 'credits' | 'duckets' | 'diamonds' | 'mostOnline' | 'respectsReceived' | 'achievementScores';
	type Icon = 'coins' | 'ticket' | 'gem' | 'clock' | 'heart' | 'trophy';
	const definitions: { key: Key; title: string; kicker: string; description: string; icon: Icon; accent: string; unit: string }[] = [
		{ key: 'credits', title: 'Most credits', kicker: 'Currency', description: 'The residents with the most credits in their wallet.', icon: 'coins', accent: '#f4c542', unit: 'Credits' },
		{ key: 'duckets', title: 'Most duckets', kicker: 'Currency', description: 'The residents with the most duckets.', icon: 'ticket', accent: '#c084fc', unit: 'Duckets' },
		{ key: 'diamonds', title: 'Most diamonds', kicker: 'Currency', description: 'The residents with the most diamonds.', icon: 'gem', accent: '#38bdf8', unit: 'Diamonds' },
		{ key: 'mostOnline', title: 'Most online time', kicker: 'Activity', description: 'Who spent the most time in the hotel.', icon: 'clock', accent: '#8edb32', unit: 'hours' },
		{ key: 'respectsReceived', title: 'Most respects', kicker: 'Community', description: 'The residents who received the most respects.', icon: 'heart', accent: '#fb7185', unit: 'Respects' },
		{ key: 'achievementScores', title: 'Highest achievement score', kicker: 'Achievements', description: 'The highest achievement scores in the hotel.', icon: 'trophy', accent: '#fb923c', unit: 'Points' }
	];

	type Raw = LeaderboardData['boards'][string][number];
	const ranked = (entries: Raw[]) =>
		entries.map((entry) => ({
			...entry,
			rank: entries.findIndex((other) => other.value === entry.value) + 1,
			tied: entries.filter((other) => other.value === entry.value).length > 1
		}));

	const boards = $derived(
		definitions.map((board) => ({
			...board,
			entries: ranked(data.boards[board.key] ?? []).map((entry) => ({
				...entry,
				display: `${number(board.key === 'mostOnline' ? Math.floor(entry.value / 3600) : entry.value)} ${t(board.unit)}`
			}))
		}))
	);

	const podiumBoard = $derived(boards.find((board) => board.entries.length > 0) ?? null);
	const podiumOrder = [1, 0, 2];
	const podiumClasses = ['is-second', 'is-first', 'is-third'];

	const players = $derived(new Map(boards.flatMap((board) => board.entries.map((entry) => [entry.user.username, entry.user.online] as const))));
	const stats = $derived([
		{ label: t('Leaderboards'), value: number(boards.filter((board) => board.entries.length > 0).length) },
		{ label: t('Residents listed'), value: number(players.size) },
		{ label: t('Online right now'), value: number([...players.values()].filter(Boolean).length) },
		{ label: t('Players online'), value: number(data.online) }
	]);

	let selected = $state<Key | 'all'>('all');
	const choose = (key: Key | 'all') => {
		selected = key;
		document.getElementById('leaderboards')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	};

	const avatar = (look: string, gesture: string) => (look ? `${data.site.avatarImager}${look}&direction=2&head_direction=2&gesture=${gesture}&size=l` : '/themes/prime-theme/images/dusk/leaderboard_circle_image.png');
	const limit = (text: string, size: number) => (text.length > size ? `${text.slice(0, size).trimEnd()}...` : text);
</script>

{#snippet icon(name: Icon)}
	<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		{#if name === 'coins'}
			<ellipse cx="9" cy="7" rx="5" ry="2.5"></ellipse><path d="M4 7v4c0 1.4 2.2 2.5 5 2.5s5-1.1 5-2.5V7"></path><path d="M10 16c.8.6 2.3 1 4 1 2.8 0 5-1.1 5-2.5v-4"></path><ellipse cx="14" cy="10.5" rx="5" ry="2.5"></ellipse>
		{:else if name === 'ticket'}
			<path d="M4 7h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4V7Z"></path><path d="M12 9v8"></path>
		{:else if name === 'gem'}
			<path d="m12 3 7 6-7 12L5 9l7-6Z"></path><path d="m5 9 7 3 7-3M9 4l3 8 3-8"></path>
		{:else if name === 'clock'}
			<circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path>
		{:else if name === 'heart'}
			<path d="M20.8 8.6c0 5.1-8.8 10.4-8.8 10.4S3.2 13.7 3.2 8.6A4.6 4.6 0 0 1 12 6.8a4.6 4.6 0 0 1 8.8 1.8Z"></path>
		{:else}
			<path d="M8 4h8v4c0 3-1.8 5-4 5s-4-2-4-5V4Z"></path><path d="M8 6H5v2c0 2 1.3 3 3 3M16 6h3v2c0 2-1.3 3-3 3M12 13v4M8 20h8M10 17h4"></path>
		{/if}
	</svg>
{/snippet}

<svelte:head><title>{t('Leaderboards')} - {hotel}</title></svelte:head>

<section class="hp-legacy-page hp-prime-page">
	<div class="hp-legacy-bg" aria-hidden="true"></div>

	<div class="hp-legacy-shell">
		<header class="hp-legacy-hero">
			<div>
				<span class="hp-legacy-kicker"><i></i> {t(':hotel leaderboards', { hotel })}</span>
				<h1>{t('The best of the hotel.')} <strong>{t('At a glance.')}</strong></h1>
				<p>{t('The leaderboards show which residents of :hotel are ahead right now: credits, duckets, diamonds, online time, respects and achievements in one place.', { hotel })}</p>

				<div class="hp-legacy-actions">
					<a href="#leaderboards" class="hp-legacy-btn hp-legacy-btn--primary">{t('View leaderboards')}</a>
					<a href="/community" class="hp-legacy-btn">{t('Go to the community')}</a>
				</div>

				<div class="hp-legacy-tabs" aria-label={t('Filter leaderboards')}>
					<button class={['hp-legacy-tab', selected === 'all' && 'is-active']} type="button" aria-pressed={selected === 'all'} onclick={() => choose('all')}>{t('All')}</button>
					{#each boards as board (board.key)}
						<button class={['hp-legacy-tab', selected === board.key && 'is-active']} type="button" aria-pressed={selected === board.key} onclick={() => choose(board.key)}>{t(board.title)}</button>
					{/each}
				</div>
			</div>

			<aside class="hp-legacy-stats" aria-label={t('Leaderboard statistics')}>
				{#each stats as stat (stat.label)}
					<div class="hp-legacy-stat">
						<span>{stat.label}</span>
						<strong>{stat.value}</strong>
					</div>
				{/each}
			</aside>
		</header>

		{#if podiumBoard}
			<div class="hp-legacy-section-title">
				<div>
					<span>{t('Podium')}</span>
					<h2>{t('Top 3')} · {t(podiumBoard.title)}</h2>
				</div>
				<p>{t('Players with the same value share a rank. Staff accounts are hidden from the public leaderboards.')}</p>
			</div>

			<section class="hp-legacy-podium" aria-label={`${t('Top 3')} ${t(podiumBoard.title)}`} style:--podium-accent={podiumBoard.accent}>
				{#each podiumOrder as entryIndex, orderIndex (entryIndex)}
					{@const entry = podiumBoard.entries[entryIndex]}
					{#if entry}
						<article class={['hp-legacy-podium-card', podiumClasses[orderIndex]]}>
							<span class="hp-legacy-rank-badge" title={entry.tied ? t('Shared rank') : undefined}>
								<b>#{entry.rank}</b>
								{#if entry.tied}<small>{t('shared')}</small>{/if}
							</span>
							<div class="hp-legacy-avatar">
								<img src={avatar(entry.user.look, 'sml')} alt={entry.user.username} />
							</div>
							<h3><a href={`/home/${encodeURIComponent(entry.user.username)}`}>{entry.user.username}</a></h3>
							<p>{entry.display}</p>
							<small>{entry.user.motto ? limit(entry.user.motto, 64) : entry.user.online ? t('Online right now') : t('Resident')}</small>
						</article>
					{/if}
				{/each}
			</section>
		{/if}

		<div class="hp-legacy-section-title" id="leaderboards">
			<div>
				<span>{t('Leaderboards')}</span>
				<h2>{t('All leaderboards')}</h2>
			</div>
			<p>{t('Choose a category and discover which residents are ahead right now.')}</p>
		</div>

		<section class="hp-legacy-grid" aria-label={t('All leaderboards')}>
			{#each boards as board (board.key)}
				<article
					class={['hp-legacy-board', selected !== 'all' && selected !== board.key && 'is-hidden', selected === board.key && 'is-selected']}
					style:--legacy-accent={board.accent}
					style:--legacy-accent-soft={`${board.accent}22`}
				>
					<header class="hp-legacy-board__head">
						<span class="hp-legacy-board__icon">{@render icon(board.icon)}</span>
						<div class="hp-legacy-board__copy">
							<span>{t(board.kicker)}</span>
							<h3>{t(board.title)}</h3>
						</div>
					</header>

					<p class="hp-legacy-board__description">{t(board.description)}</p>

					<div class="hp-legacy-board__body">
						{#each board.entries as entry (entry.user.username)}
							<a class="hp-legacy-entry" href={`/home/${encodeURIComponent(entry.user.username)}`}>
								<span class="hp-legacy-entry__rank" title={entry.tied ? t('Shared rank') : undefined}>
									<b>#{entry.rank}</b>
									{#if entry.tied}<small>{t('shared')}</small>{/if}
								</span>
								<span class="hp-legacy-entry__avatar">
									<img src={avatar(entry.user.look, 'std')} alt={entry.user.username} width="56" height="92" loading="lazy" />
								</span>
								<span class="hp-legacy-entry__user">
									<strong>{entry.user.username}</strong>
									<span class={[entry.user.online && 'is-online']}><i></i>{entry.user.online ? t('Online') : t('Offline')}</span>
								</span>
								<span class="hp-legacy-entry__value">{entry.display}</span>
							</a>
						{:else}
							<div class="hp-legacy-empty">{t('There are no meaningful values for this leaderboard yet.')}</div>
						{/each}
					</div>
				</article>
			{/each}
		</section>
	</div>
</section>
