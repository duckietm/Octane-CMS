<script lang="ts">
	import { imageError } from '#lib/imageError.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { AchievementsData } from '#lib/theme.ts';

	/**
	 * The achievements in the 2010 frame: the player in a blue box (avatar, score, levels reached, search), the
	 * categories as small pills, every achievement as a card with its badge, level and progress, and the best achievers
	 * in an orange box. Same data and filters as Atom-Theme's page.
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
	/** A badge the CDN does not have is hidden (the trophy behind it shows). */
	const broken = (event: Event) => ((event.currentTarget as HTMLImageElement).style.visibility = 'hidden');
</script>

<svelte:head><title>{t('Achievements')} - {data.site.hotelName}</title></svelte:head>

<div class="classic-columns classic-ach">
	<div class="classic-column-main">
		<section class="classic-box classic-ach-hero">
			<h1 class="classic-box-title">🏆 {player ? player.username : t('Achievements')}</h1>
			<div class="classic-box-body classic-ach-player">
				{#if player}
					<span class="classic-ach-avatar"><img src={`${data.site.avatarImager}${player.look}&direction=2&head_direction=3&gesture=sml`} alt="" /></span>
				{/if}
				<div class="classic-ach-player-body">
					{#if player}
						{#if player.motto}<p class="classic-ach-motto">{player.motto}</p>{/if}
						<div class="classic-ach-stats">
							<span><b>{number(player.score)}</b><small>{t('Achievement score')}</small></span>
							<span><b>{started}/{achievements.length}</b><small>{t('Achievements started')}</small></span>
							<span><b>{completed}</b><small>{t('Completed')}</small></span>
							{#if player.rank}<span><b>#{number(player.rank)}</b><small>{t('On the leaderboard')}</small></span>{/if}
						</div>
						{#if maxLevels}
							<div class="classic-ach-bar classic-ach-bar-big" role="progressbar" aria-valuemin="0" aria-valuemax={maxLevels} aria-valuenow={levels} aria-label={t('Levels reached')}>
								<span style:width={`${Math.round((levels / maxLevels) * 100)}%`}></span>
							</div>
							<small class="classic-ach-bar-text">{t(':levels of :max levels reached', { levels: number(levels), max: number(maxLevels) })}</small>
						{/if}
					{:else}
						<p class="classic-ach-motto">{data.asked ? t('No player with this name.') : t('Look up a player to see their achievements and badges.')}</p>
					{/if}
					<form method="GET" class="classic-ach-search" role="search">
						<input name="user" class="classic-ach-input" value={data.asked} maxlength="50" placeholder={t('Username')} aria-label={t('Username')} />
						<button class="classic-button classic-button-orange">{t('Search')}</button>
					</form>
				</div>
			</div>
		</section>

		{#if player}
			{#if achievements.length === 0}
				<p class="classic-ach-empty">{t('This hotel has no achievements yet.')}</p>
			{:else}
				<nav class="classic-ach-tabs" aria-label={t('Categories')}>
					<button type="button" class={['classic-ach-tab', chosen === 'all' && 'is-on']} aria-pressed={chosen === 'all'} onclick={() => (chosen = 'all')}>
						⭐ {t('All')} <small>{started}/{achievements.length}</small>
					</button>
					{#each categories as category (category.key)}
						<button type="button" class={['classic-ach-tab', chosen === category.key && 'is-on']} aria-pressed={chosen === category.key} onclick={() => (chosen = category.key)}>
							{CATEGORIES[category.key].icon} {t(CATEGORIES[category.key].label)} <small>{category.started}/{category.total}</small>
						</button>
					{/each}
					<label class="classic-ach-toggle"><input type="checkbox" bind:checked={hideLocked} /> {t('Only started')}</label>
				</nav>

				{#if shown.length === 0}
					<p class="classic-ach-empty">{t('Nothing here yet.')}</p>
				{:else}
					<ul class="classic-ach-grid">
						{#each shown as entry (entry.name)}
							<li class={['classic-ach-card', entry.level === 0 && 'is-locked', entry.level === entry.maxLevel && 'is-done']}>
								<span class="classic-ach-badge">
									<span aria-hidden="true">🏆</span>
									<img src={entry.badge} alt="" loading="lazy" {@attach imageError(broken)} />
								</span>
								<span class="classic-ach-card-body">
									<b title={entry.title}>{entry.title}</b>
									<small class="classic-ach-level">
										{#if entry.level === 0}{t('Not started')}{:else}{t('Level :level of :max', { level: roman(entry.level), max: roman(entry.maxLevel) })}{/if}
										{#if entry.points}<span class="classic-ach-points">+{number(entry.points)}</span>{/if}
									</small>
									{#if entry.next !== null}
										<span class="classic-ach-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={percent(entry)} aria-label={entry.title}><span style:width={`${percent(entry)}%`}></span></span>
										<small>{number(entry.progress)}/{number(entry.next)}{entry.nextPoints ? ` · ${t('next level: +:points', { points: number(entry.nextPoints) })}` : ''}</small>
									{:else}
										<small class="classic-ach-complete">✔ {t('Completed')}</small>
									{/if}
									{#if entry.description}<span class="classic-ach-desc">{entry.description}</span>{/if}
								</span>
							</li>
						{/each}
					</ul>
				{/if}
			{/if}
		{/if}
	</div>

	<aside class="classic-column-side">
		<section class="classic-box classic-box-orange">
			<h2 class="classic-box-title">{t('Best achievers')}</h2>
			<div class="classic-box-body">
				{#if data.leaders.length === 0}
					<p class="classic-ach-muted">{t('Nobody has an achievement score yet.')}</p>
				{:else}
					<ol class="classic-ach-leaders">
						{#each data.leaders as leader, index (leader.username)}
							<li class={[player?.username === leader.username && 'is-me']}>
								<span class={['classic-ach-place', index < 3 && `is-${index + 1}`]}>{index + 1}</span>
								<img src={head(leader.look)} alt="" loading="lazy" class="classic-ach-head" />
								<a href={`?user=${encodeURIComponent(leader.username)}`}>{leader.username}</a>
								<b>{number(leader.score)}</b>
							</li>
						{/each}
					</ol>
				{/if}
			</div>
		</section>
		{#if player && !player.me && data.user}
			<a class="classic-button classic-button-green classic-ach-mine" href="/community/achievements">{t('Show my achievements')}</a>
		{/if}
	</aside>
</div>
