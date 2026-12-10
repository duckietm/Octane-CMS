<script lang="ts">
	import { imageError } from '#lib/imageError.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { AchievementsData } from '#lib/theme.ts';

	/**
	 * Achievements in the classic Habbo look (one page for every theme; it brings its own colours): a player's
	 * achievements per category with their badges, level and progress to the next level, and the best achievement
	 * scores. Anyone's achievements can be looked up by name.
	 */
	let { data }: { data: AchievementsData } = $props();
	const translate = useTranslator();
	const t = $derived(translate());

	type Achievement = import('#lib/server/achievements.ts').PlayerAchievement;
	type Category = import('#lib/server/achievements.ts').Category;

	const CATEGORIES: Record<Category, { icon: string; label: string }> = {
		identity: { icon: '👤', label: 'Identity' },
		explore: { icon: '🧭', label: 'Explore' },
		music: { icon: '🎵', label: 'Music' },
		social: { icon: '💬', label: 'Social' },
		games: { icon: '🎮', label: 'Games' },
		room_builder: { icon: '🏗️', label: 'Room builder' },
		pets: { icon: '🐾', label: 'Pets' },
		tools: { icon: '🛠️', label: 'Tools' },
		events: { icon: '🎉', label: 'Events' }
	};

	const achievements = $derived<Achievement[]>(data.achievements ?? []);
	const player = $derived(data.player);
	const number = (n: number) => n.toLocaleString(data.locale);
	const head = (look: string) => `${data.site.avatarImager}${look}&headonly=1&direction=2&head_direction=3&gesture=sml&size=s`;

	/** The categories that have achievements, with how many are started / complete. */
	const categories = $derived(
		(Object.keys(CATEGORIES) as Category[])
			.map((key) => {
				const list = achievements.filter((entry) => entry.category === key);
				return { key, total: list.length, started: list.filter((entry) => entry.level > 0).length };
			})
			.filter((category) => category.total > 0)
	);

	let chosen = $state<Category | 'all'>('all');
	let hideLocked = $state(false);
	const shown = $derived(achievements.filter((entry) => (chosen === 'all' || entry.category === chosen) && (!hideLocked || entry.level > 0)));

	const levels = $derived(achievements.reduce((sum, entry) => sum + entry.level, 0));
	const maxLevels = $derived(achievements.reduce((sum, entry) => sum + entry.maxLevel, 0));
	const completed = $derived(achievements.filter((entry) => entry.level === entry.maxLevel).length);
	const started = $derived(achievements.filter((entry) => entry.level > 0).length);

	const percent = (entry: Achievement) => (entry.next === null ? 100 : Math.max(0, Math.min(100, Math.round(((entry.progress - entry.from) / Math.max(1, entry.next - entry.from)) * 100))));
	const roman = (n: number) => {
		const map: [number, string][] = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
		let out = '';
		for (const [value, letters] of map) while (n >= value) (out += letters), (n -= value);
		return out;
	};
	const medal = (index: number) => ['🥇', '🥈', '🥉'][index] ?? `#${index + 1}`;
	/** A badge the CDN does not have is hidden (the trophy behind it shows). */
	const broken = (event: Event) => ((event.currentTarget as HTMLImageElement).style.visibility = 'hidden');
</script>

<svelte:head><title>{t('Achievements')} - {data.site.hotelName}</title></svelte:head>

<div class="ach col-span-12">
	<div class="ach-main">
		<section class="ach-box ach-hero">
			{#if player}
				<img class="ach-avatar" src={`${data.site.avatarImager}${player.look}&direction=2&head_direction=3&gesture=sml`} alt="" />
				<div class="ach-hero-body">
					<p class="ach-kicker">🏆 {t('Achievements')}</p>
					<h1>{player.username}</h1>
					{#if player.motto}<p class="ach-motto">{player.motto}</p>{/if}
					<div class="ach-stats">
						<span><b>{number(player.score)}</b><small>{t('Achievement score')}</small></span>
						<span><b>{started}/{achievements.length}</b><small>{t('Achievements started')}</small></span>
						<span><b>{completed}</b><small>{t('Completed')}</small></span>
						{#if player.rank}<span><b>#{number(player.rank)}</b><small>{t('On the leaderboard')}</small></span>{/if}
					</div>
					{#if maxLevels}
						<div class="ach-bar is-big" role="progressbar" aria-valuemin="0" aria-valuemax={maxLevels} aria-valuenow={levels} aria-label={t('Levels reached')}>
							<span style:width={`${Math.round((levels / maxLevels) * 100)}%`}></span>
						</div>
						<small class="ach-bar-text">{t(':levels of :max levels reached', { levels: number(levels), max: number(maxLevels) })}</small>
					{/if}
				</div>
			{:else}
				<div class="ach-hero-body">
					<p class="ach-kicker">🏆 {t('Achievements')}</p>
					<h1>{t('Achievements')}</h1>
					<p class="ach-motto">{data.asked ? t('No player with this name.') : t('Look up a player to see their achievements and badges.')}</p>
				</div>
			{/if}
			<form method="GET" class="ach-search">
				<input name="user" value={data.asked} maxlength="50" placeholder={t('Username')} aria-label={t('Username')} />
				<button>{t('Search')}</button>
			</form>
		</section>

		{#if player}
			{#if achievements.length === 0}
				<section class="ach-box"><p class="ach-empty">{t('This hotel has no achievements yet.')}</p></section>
			{:else}
				<nav class="ach-tabs" aria-label={t('Categories')}>
					<button class={['ach-tab', chosen === 'all' && 'is-active']} onclick={() => (chosen = 'all')}>
						⭐ {t('All')} <small>{started}/{achievements.length}</small>
					</button>
					{#each categories as category (category.key)}
						<button class={['ach-tab', chosen === category.key && 'is-active']} onclick={() => (chosen = category.key)}>
							{CATEGORIES[category.key].icon} {t(CATEGORIES[category.key].label)} <small>{category.started}/{category.total}</small>
						</button>
					{/each}
					<label class="ach-toggle"><input type="checkbox" bind:checked={hideLocked} /> {t('Only started')}</label>
				</nav>

				<section class="ach-grid">
					{#each shown as entry (entry.name)}
						<article class={['ach-card', entry.level === 0 && 'is-locked', entry.level === entry.maxLevel && 'is-done']}>
							<div class="ach-badge">
								<span aria-hidden="true">🏆</span>
								<img src={entry.badge} alt="" loading="lazy" {@attach imageError(broken)} />
							</div>
							<div class="ach-card-body">
								<h3 title={entry.title}>{entry.title}</h3>
								<p class="ach-level">
									{#if entry.level === 0}
										{t('Not started')}
									{:else}
										{t('Level :level of :max', { level: roman(entry.level), max: roman(entry.maxLevel) })}
									{/if}
									{#if entry.points}<span class="ach-points">+{number(entry.points)}</span>{/if}
								</p>
								{#if entry.next !== null}
									<div class="ach-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={percent(entry)} aria-label={entry.title}><span style:width={`${percent(entry)}%`}></span></div>
									<small class="ach-progress">{number(entry.progress)}/{number(entry.next)}{entry.nextPoints ? ` · ${t('next level: +:points', { points: number(entry.nextPoints) })}` : ''}</small>
								{:else}
									<small class="ach-progress is-done">✔ {t('Completed')}</small>
								{/if}
								{#if entry.description}<p class="ach-desc">{entry.description}</p>{/if}
							</div>
						</article>
					{:else}
						<p class="ach-empty">{t('Nothing here yet.')}</p>
					{/each}
				</section>
			{/if}
		{/if}
	</div>

	<aside class="ach-side">
		<section class="ach-box">
			<h2>{t('Best achievers')}</h2>
			{#if data.leaders.length === 0}
				<p class="ach-empty">{t('Nobody has an achievement score yet.')}</p>
			{:else}
				<ol class="ach-leaders">
					{#each data.leaders as leader, index (leader.username)}
						<li class={[player?.username === leader.username && 'is-me']}>
							<span class="ach-place">{medal(index)}</span>
							<img src={head(leader.look)} alt="" loading="lazy" />
							<a href={`?user=${encodeURIComponent(leader.username)}`}>{leader.username}</a>
							<b>{number(leader.score)}</b>
						</li>
					{/each}
				</ol>
			{/if}
		</section>
		{#if player && !player.me && data.user}
			<a class="ach-mine" href="/community/achievements">{t('Show my achievements')}</a>
		{/if}
	</aside>
</div>

<style>
	.ach {
		--ach-ink: #1d1d1d;
		--ach-paper: #f3f1ea;
		--ach-paper-dark: #d9d4c4;
		--ach-blue: #3c8ecb;
		--ach-blue-dark: #1f5f8f;
		--ach-gold: #ffcc2e;
		--ach-green: #57b947;
		display: grid;
		grid-template-columns: minmax(0, 1fr) 280px;
		gap: 16px;
		align-items: start;
		color: var(--ach-ink);
		font-size: 14px;
	}
	@media (max-width: 900px) {
		.ach {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	.ach-main,
	.ach-side {
		display: flex;
		flex-direction: column;
		gap: 14px;
		min-width: 0;
	}
	.ach-box {
		padding: 14px;
		border: 2px solid var(--ach-ink);
		border-radius: 10px;
		background: var(--ach-paper);
		box-shadow: 0 4px 0 rgba(0, 0, 0, 0.35);
		min-width: 0;
	}
	.ach h1,
	.ach h2,
	.ach h3 {
		margin: 0;
		padding: 0;
		background: none;
		border: 0;
		color: inherit;
		text-transform: none;
	}
	.ach h2 {
		margin-bottom: 10px;
		font-size: 16px;
		font-weight: 900;
	}
	.ach-hero {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 14px;
		color: #fff;
		border-color: #0d2a4a;
		background:
			radial-gradient(circle at 1px 1px, rgba(255, 255, 255, 0.12) 1px, transparent 0) 0 0 / 14px 14px,
			linear-gradient(180deg, #2f7fc0, #174a7c);
	}
	.ach-avatar {
		flex: 0 0 auto;
		width: 64px;
		height: 110px;
		object-fit: none;
		image-rendering: pixelated;
	}
	.ach-hero-body {
		flex: 1 1 200px;
		min-width: 0;
	}
	.ach-kicker {
		margin: 0;
		color: var(--ach-gold);
		font-size: 11px;
		font-weight: 900;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}
	.ach-hero h1 {
		font-size: 24px;
		font-weight: 900;
		line-height: 1.15;
		text-shadow: 0 2px 0 rgba(0, 0, 0, 0.3);
		overflow-wrap: anywhere;
	}
	.ach-motto {
		margin: 2px 0 0;
		opacity: 0.85;
		overflow-wrap: anywhere;
	}
	.ach-stats {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin: 10px 0 8px;
	}
	.ach-stats span {
		display: flex;
		flex-direction: column;
		padding: 5px 10px;
		border-radius: 8px;
		background: rgba(0, 0, 0, 0.22);
		line-height: 1.15;
	}
	.ach-stats b {
		font-size: 17px;
		font-weight: 900;
	}
	.ach-stats small {
		font-size: 11px;
		opacity: 0.85;
	}
	.ach-bar-text {
		font-size: 11px;
		opacity: 0.85;
	}
	.ach-search {
		display: flex;
		flex: 1 1 100%;
		min-width: 0;
		gap: 6px;
	}
	.ach-search input {
		flex: 1;
		min-width: 0;
		padding: 6px 10px;
		border: 2px solid #0d2a4a;
		border-radius: 8px;
		background: #fff;
		color: var(--ach-ink);
	}
	.ach-search button,
	.ach-mine {
		padding: 6px 14px;
		border: 2px solid #0d2a4a;
		border-radius: 8px;
		background: linear-gradient(180deg, #ffe07a, #f5b800);
		box-shadow: inset 0 -3px 0 rgba(0, 0, 0, 0.18);
		color: var(--ach-ink) !important;
		font-weight: 900;
		text-align: center;
		text-decoration: none;
		cursor: pointer;
	}
	.ach-bar {
		height: 10px;
		margin: 4px 0 2px;
		overflow: hidden;
		border: 2px solid var(--ach-ink);
		border-radius: 999px;
		background: var(--ach-paper-dark);
	}
	.ach-bar.is-big {
		height: 14px;
		border-color: #0d2a4a;
		background: #0d2a4a;
	}
	.ach-bar span {
		display: block;
		height: 100%;
		border-radius: 999px;
		background: repeating-linear-gradient(135deg, #7fd36d 0 8px, var(--ach-green) 8px 16px);
	}
	.ach-bar.is-big span {
		background: repeating-linear-gradient(135deg, #ffd84d 0 8px, #f5b800 8px 16px);
	}
	.ach-tabs {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
	}
	.ach-tab {
		padding: 5px 10px;
		border: 2px solid var(--ach-ink);
		border-radius: 8px;
		background: var(--ach-paper);
		box-shadow: 0 2px 0 rgba(0, 0, 0, 0.3);
		color: var(--ach-ink);
		font-weight: 800;
		cursor: pointer;
	}
	.ach-tab small {
		margin-left: 2px;
		font-weight: 700;
		opacity: 0.65;
	}
	.ach-tab.is-active {
		background: var(--ach-blue);
		color: #fff;
	}
	.ach-tab.is-active small {
		opacity: 0.9;
	}
	.ach-toggle {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		margin-left: auto;
		padding: 5px 10px;
		border: 2px solid var(--ach-ink);
		border-radius: 8px;
		background: var(--ach-paper);
		box-shadow: 0 2px 0 rgba(0, 0, 0, 0.3);
		color: var(--ach-ink);
		font-size: 13px;
		font-weight: 800;
		cursor: pointer;
	}
	.ach-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
		gap: 10px;
	}
	.ach-card {
		display: flex;
		gap: 10px;
		padding: 10px;
		border: 2px solid var(--ach-ink);
		border-radius: 10px;
		background: var(--ach-paper);
		box-shadow: 0 3px 0 rgba(0, 0, 0, 0.3);
		min-width: 0;
	}
	.ach-card.is-done {
		background: linear-gradient(180deg, #fff6cf, var(--ach-paper));
		border-color: #c89300;
	}
	.ach-badge {
		position: relative;
		display: grid;
		flex: 0 0 auto;
		place-items: center;
		width: 54px;
		height: 54px;
		border: 2px solid var(--ach-paper-dark);
		border-radius: 10px;
		background: #fff;
	}
	.ach-badge span {
		position: absolute;
		font-size: 22px;
		opacity: 0.35;
	}
	.ach-badge img {
		position: relative;
		max-width: 100%;
		max-height: 100%;
		image-rendering: pixelated;
	}
	.is-locked .ach-badge img {
		filter: grayscale(1);
		opacity: 0.4;
	}
	.ach-card-body {
		flex: 1;
		min-width: 0;
	}
	.ach-card h3 {
		overflow: hidden;
		font-size: 14px;
		font-weight: 900;
		line-height: 1.2;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.ach-level {
		display: flex;
		justify-content: space-between;
		gap: 6px;
		margin: 1px 0 0;
		font-size: 12px;
		font-weight: 700;
		color: var(--ach-blue-dark);
	}
	.is-locked .ach-level {
		color: #777;
	}
	.ach-points {
		color: #8a6400;
	}
	.ach-progress {
		font-size: 11px;
		color: #555;
	}
	.ach-progress.is-done {
		color: #3a8f2e;
		font-weight: 800;
	}
	.ach-desc {
		margin: 4px 0 0;
		font-size: 12px;
		line-height: 1.3;
		color: #444;
	}
	.ach-empty {
		margin: 0;
		color: #666;
	}
	.ach-leaders {
		display: flex;
		flex-direction: column;
		gap: 4px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.ach-leaders li {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 3px 6px;
		border-radius: 8px;
	}
	.ach-leaders li:nth-child(odd) {
		background: rgba(0, 0, 0, 0.05);
	}
	.ach-leaders li.is-me {
		background: color-mix(in srgb, var(--ach-gold) 40%, transparent);
	}
	.ach-place {
		width: 28px;
		font-weight: 900;
		text-align: center;
	}
	.ach-leaders img {
		width: 27px;
		height: 30px;
		object-fit: none;
	}
	.ach-leaders a {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		color: inherit !important;
		font-weight: 800;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.ach-leaders b {
		font-weight: 900;
	}
	.ach-mine {
		display: block;
	}
</style>
