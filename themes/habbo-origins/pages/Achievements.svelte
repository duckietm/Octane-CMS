<script lang="ts">
	import { imageError } from '#lib/imageError.ts';
	import Panel from '../components/Panel.svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import type { AchievementsData } from '#lib/theme.ts';

	/**
	 * habbo-origins' achievements: the player in a steel-blue box (avatar, score, levels reached, search), the
	 * categories as pills, every achievement as a paper card with its badge, level and progress, and the best
	 * achievers in an Origins box. Same data and filters as Atom-Theme's page.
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

<div class="ho-community ho-split">
	<div class="ho-split-main">
		<section class="ho-ach-hero ho-frame">
			{#if player}
				<img class="ho-ach-avatar" src={`${data.site.avatarImager}${player.look}&direction=2&head_direction=3&gesture=sml`} alt="" />
			{/if}
			<div class="ho-ach-hero-body">
				<p class="ho-ach-kicker">🏆 {t('Achievements')}</p>
				<h1>{player ? player.username : t('Achievements')}</h1>
				{#if player}
					{#if player.motto}<p class="ho-ach-motto">{player.motto}</p>{/if}
					<div class="ho-ach-stats">
						<span><b>{number(player.score)}</b><small>{t('Achievement score')}</small></span>
						<span><b>{started}/{achievements.length}</b><small>{t('Achievements started')}</small></span>
						<span><b>{completed}</b><small>{t('Completed')}</small></span>
						{#if player.rank}<span><b>#{number(player.rank)}</b><small>{t('On the leaderboard')}</small></span>{/if}
					</div>
					{#if maxLevels}
						<div class="ho-ach-bar ho-ach-bar-big" role="progressbar" aria-valuemin="0" aria-valuemax={maxLevels} aria-valuenow={levels} aria-label={t('Levels reached')}>
							<span style:width={`${Math.round((levels / maxLevels) * 100)}%`}></span>
						</div>
						<small class="ho-ach-bar-text">{t(':levels of :max levels reached', { levels: number(levels), max: number(maxLevels) })}</small>
					{/if}
				{:else}
					<p class="ho-ach-motto">{data.asked ? t('No player with this name.') : t('Look up a player to see their achievements and badges.')}</p>
				{/if}
				<form method="GET" class="ho-tag-add ho-ach-search" role="search">
					<input name="user" class="ho-input" value={data.asked} maxlength="50" placeholder={t('Username')} aria-label={t('Username')} />
					<button class="ho-button">{t('Search')}</button>
				</form>
			</div>
		</section>

		{#if player}
			{#if achievements.length === 0}
				<p class="ho-shop-empty">{t('This hotel has no achievements yet.')}</p>
			{:else}
				<nav class="ho-ach-tabs" aria-label={t('Categories')}>
					<button type="button" class={['ho-tag', chosen === 'all' && 'ho-tag-on']} aria-pressed={chosen === 'all'} onclick={() => (chosen = 'all')}>
						⭐ {t('All')} <small>{started}/{achievements.length}</small>
					</button>
					{#each categories as category (category.key)}
						<button type="button" class={['ho-tag', chosen === category.key && 'ho-tag-on']} aria-pressed={chosen === category.key} onclick={() => (chosen = category.key)}>
							{CATEGORIES[category.key].icon} {t(CATEGORIES[category.key].label)} <small>{category.started}/{category.total}</small>
						</button>
					{/each}
					<label class="ho-ach-toggle"><input type="checkbox" bind:checked={hideLocked} /> {t('Only started')}</label>
				</nav>

				{#if shown.length === 0}
					<p class="ho-shop-empty">{t('Nothing here yet.')}</p>
				{:else}
					<ul class="ho-ach-grid">
						{#each shown as entry (entry.name)}
							<li class={['ho-ach-card', entry.level === 0 && 'ho-ach-locked', entry.level === entry.maxLevel && 'ho-ach-done']}>
								<span class="ho-ach-badge">
									<span aria-hidden="true">🏆</span>
									<img src={entry.badge} alt="" loading="lazy" {@attach imageError(broken)} />
								</span>
								<span class="ho-ach-body">
									<b title={entry.title}>{entry.title}</b>
									<small class="ho-ach-level">
										{#if entry.level === 0}{t('Not started')}{:else}{t('Level :level of :max', { level: roman(entry.level), max: roman(entry.maxLevel) })}{/if}
										{#if entry.points}<span class="ho-ach-points">+{number(entry.points)}</span>{/if}
									</small>
									{#if entry.next !== null}
										<span class="ho-ach-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={percent(entry)} aria-label={entry.title}><span style:width={`${percent(entry)}%`}></span></span>
										<small>{number(entry.progress)}/{number(entry.next)}{entry.nextPoints ? ` · ${t('next level: +:points', { points: number(entry.nextPoints) })}` : ''}</small>
									{:else}
										<small class="ho-ach-complete">✔ {t('Completed')}</small>
									{/if}
									{#if entry.description}<span class="ho-ach-desc">{entry.description}</span>{/if}
								</span>
							</li>
						{/each}
					</ul>
				{/if}
			{/if}
		{/if}
	</div>

	<aside class="ho-split-side">
		<Panel title={t('Best achievers')}>
			{#if data.leaders.length === 0}
				<p class="ho-muted">{t('Nobody has an achievement score yet.')}</p>
			{:else}
				<ol class="ho-board">
					{#each data.leaders as leader, index (leader.username)}
						<li class={[index < 3 && `ho-place-${index + 1}`, player?.username === leader.username && 'ho-board-me']}>
							<span class="ho-place">{index + 1}</span>
							<span class="ho-rare-head"><img src={head(leader.look)} alt="" loading="lazy" /></span>
							<a href={`?user=${encodeURIComponent(leader.username)}`}>{leader.username}</a>
							<span class="ho-board-value">{number(leader.score)}</span>
						</li>
					{/each}
				</ol>
			{/if}
		</Panel>
		{#if player && !player.me && data.user}
			<a class="ho-button ho-button-green" href="/community/achievements">{t('Show my achievements')}</a>
		{/if}
	</aside>
</div>
