<script lang="ts">
	import { imageError } from '#lib/imageError.ts';
	import { onMount, tick } from 'svelte';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import type { SubmitFunction } from '$app/forms';
	import { CURRENCY_ICONS, MISSION_METRICS, MISSION_PERIODS, REWARD_TYPES, type MissionPeriod } from '#lib/battlePass.ts';
	import { formatDay } from '#lib/datetime.ts';
	import { useTranslator } from '#lib/i18n.ts';
	import type { BattlePassData } from '#lib/theme.ts';

	/**
	 * The battle pass in the classic Habbo look (one page for every theme; it brings its own colours): the season with
	 * its tier and XP, the Gold pass, the tiers as two lanes (Gold above, free below) around the progress line, the
	 * missions that give XP, and the season's top players. Rewards are claimed here and go straight into the game.
	 */
	/** embedded: shown in the window over the game client (no website around it; links open in a new tab). */
	let { data, embedded = false }: { data: BattlePassData; embedded?: boolean } = $props();
	const translate = useTranslator();
	const t = $derived(translate());

	type Reward = import('#lib/server/battlePass.ts').Reward;
	type Mission = import('#lib/server/battlePass.ts').MissionView;
	type Leader = import('#lib/server/battlePass.ts').Leader;
	type Prize = import('#lib/server/battlePass.ts').Prize;
	const prizes = $derived<Prize[]>(data.prizes ?? []);
	/** The prize groups: one line per rank range ("1st", "2nd - 3rd") with its prizes. */
	const prizeGroups = $derived.by(() => {
		const groups = new Map<string, { from: number; to: number; items: Prize[] }>();
		for (const prize of prizes) {
			const key = `${prize.rankFrom}-${prize.rankTo}`;
			const group = groups.get(key) ?? { from: prize.rankFrom, to: prize.rankTo, items: [] };
			group.items.push(prize);
			groups.set(key, group);
		}
		return [...groups.values()].sort((a, b) => a.from - b.from);
	});
	const prizeOfRank = (rank: number) => prizes.filter((prize) => rank >= prize.rankFrom && rank <= prize.rankTo);
	const medal = (rank: number) => (rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : '🏅');
	const rewards = $derived<Reward[]>(data.rewards ?? []);
	const missions = $derived<Mission[]>(data.missions ?? []);
	const leaders = $derived<Leader[]>(data.leaders ?? []);

	let now = $state(Date.now());
	onMount(() => {
		const timer = setInterval(() => (now = Date.now()), 30_000);
		return () => clearInterval(timer);
	});

	/** "29 d 12 h" / "3 h 20 m" / "12 m". */
	const left = (iso: string) => {
		const ms = Math.max(0, new Date(iso).getTime() - now);
		const d = Math.floor(ms / 86_400_000);
		const h = Math.floor((ms % 86_400_000) / 3_600_000);
		const m = Math.floor((ms % 3_600_000) / 60_000);
		return d > 0 ? `${d} ${t('d')} ${h} ${t('h')}` : h > 0 ? `${h} ${t('h')} ${m} ${t('m')}` : `${m} ${t('m')}`;
	};
	const number = (n: number) => n.toLocaleString(data.locale);

	const season = $derived(data.season);
	const pass = $derived(data.pass ?? { xp: 0, gold: false, claimed: [] as number[] });
	const level = $derived(data.level ?? { tier: 0, into: 0, needed: 1, max: false });
	const claimed = $derived(new Set(pass.claimed));
	const loggedIn = $derived(!!data.user);

	/** Every tier with its free and Gold rewards. */
	const tiers = $derived.by(() => {
		if (!season) return [];
		return Array.from({ length: season.curve.maxTier }, (_, index) => {
			const tier = index + 1;
			const of = (track: 'free' | 'gold') => rewards.filter((reward) => reward.tier === tier && reward.track === track);
			return { tier, free: of('free'), gold: of('gold') };
		});
	});

	const canClaim = (rewards: Reward[], track: 'free' | 'gold', tier: number) => loggedIn && level.tier >= tier && (track === 'free' || pass.gold) && rewards.some((reward) => !claimed.has(reward.id));
	const allClaimed = (rewards: Reward[]) => rewards.length > 0 && rewards.every((reward) => claimed.has(reward.id));
	const openRewards = $derived(tiers.flatMap((each) => [...(canClaim(each.free, 'free', each.tier) ? each.free : []), ...(canClaim(each.gold, 'gold', each.tier) ? each.gold : [])]).filter((reward) => !claimed.has(reward.id)));
	const goldCount = $derived(rewards.filter((reward) => reward.track === 'gold').length);

	const amountText = (reward: Pick<Reward, 'type' | 'amount'>) => {
		if (reward.type === 'hc_days') return t(':days days', { days: reward.amount });
		if (reward.type in CURRENCY_ICONS) return number(reward.amount);
		return reward.amount > 1 ? `${reward.amount}×` : '';
	};
	const nameOf = (reward: Pick<Reward, 'type' | 'label'>) => reward.label || t(REWARD_TYPES[reward.type]?.label ?? reward.type);
	const fallbackIcon: Record<string, string> = { furni: '🎁', clothing: '👕', hc_days: '👑', badge: '🏅' };
	/** Rewards whose picture did not load (a wrong badge code, a furni without icon): shown with their emoji. */
	let broken = $state(new Set<number>());
	let brokenPrizes = $state(new Set<number>());

	// ---------------------------------------------------------------- the track: scrolled to the player's tier
	let track: HTMLDivElement | undefined = $state();
	const scrollBy = (direction: number) => track?.scrollBy({ left: direction * track.clientWidth * 0.7, behavior: 'smooth' });
	onMount(async () => {
		await tick();
		const target = track?.querySelector<HTMLElement>(`[data-tier="${Math.max(1, level.tier)}"]`);
		if (track && target) track.scrollLeft = Math.max(0, target.offsetLeft - track.clientWidth / 2 + target.clientWidth / 2);
	});
	/** How far the line between this tier and the next is filled (0..1). */
	const progressOf = $derived(level.max ? 1 : level.needed > 0 ? level.into / level.needed : 0);
	const segment = (tier: number, half: 'left' | 'right') => {
		// The left half of a tier leads into it from the one before; the right half leads out of it to the next.
		const from = half === 'left' ? tier - 1 : tier;
		if (from < level.tier) return 1;
		if (from > level.tier) return 0;
		const part = half === 'left' ? Math.max(0, progressOf * 2 - 1) : Math.min(1, progressOf * 2);
		return part;
	};

	// ---------------------------------------------------------------- missions
	let tab = $state<MissionPeriod>('daily');
	const missionsOf = (period: MissionPeriod) => missions.filter((mission) => mission.period === period);
	const readyCount = (period: MissionPeriod) => missionsOf(period).filter((mission) => mission.done && !mission.claimed && (!mission.goldOnly || pass.gold)).length;
	const periods = $derived((Object.keys(MISSION_PERIODS) as MissionPeriod[]).filter((period) => missionsOf(period).length > 0));
	$effect(() => {
		if (periods.length && !periods.includes(tab)) tab = periods[0];
	});

	// ---------------------------------------------------------------- forms, toasts and confetti
	let toast = $state<{ kind: 'ok' | 'error'; title: string; lines: string[] } | null>(null);
	let party = $state(0);
	let busy = $state(false);
	let confirmGold = $state(false);
	let toastTimer: ReturnType<typeof setTimeout> | undefined;
	const show = (next: NonNullable<typeof toast>) => {
		toast = next;
		clearTimeout(toastTimer);
		toastTimer = setTimeout(() => (toast = null), 5000);
	};

	const submit: SubmitFunction = () => {
		busy = true;
		return async ({ result }) => {
			busy = false;
			confirmGold = false;
			if (result.type === 'failure') show({ kind: 'error', title: t('Oops!'), lines: [String(result.data?.error ?? t('Something went wrong.'))] });
			else if (result.type === 'success') {
				const body = (result.data ?? {}) as { claimed?: string[]; warning?: string | null; xp?: number; gold?: boolean };
				if (body.claimed?.length) {
					party++;
					show({ kind: 'ok', title: t('Rewards received!'), lines: [...body.claimed, ...(body.warning ? [body.warning] : [])] });
				} else if (body.xp) {
					party++;
					show({ kind: 'ok', title: t('+:xp XP', { xp: body.xp }), lines: [t('Mission complete!')] });
				} else if (body.gold) {
					party++;
					show({ kind: 'ok', title: t('Gold pass active'), lines: [t('All Gold rewards are unlocked for this season.')] });
				}
			} else if (result.type === 'error') show({ kind: 'error', title: t('Oops!'), lines: [t('Something went wrong.')] });
			await invalidateAll();
		};
	};

	// In the game client's window: tell the client how much waits to be claimed (the red dot on its button).
	$effect(() => {
		if (!embedded || window.parent === window) return;
		const ready = openRewards.length + missions.filter((mission) => mission.done && !mission.claimed && (!mission.goldOnly || pass.gold)).length;
		window.parent.postMessage({ type: 'octane:battle-pass', ready }, window.location.origin);
	});

	const head = (look: string) => `${data.site.avatarImager}${look}&headonly=1&direction=2&head_direction=3&gesture=sml&size=s`;
	const wallet = $derived((data.wallet ?? {}) as Record<string, number>);
	const goldPriceLabel = $derived(season ? `${number(season.goldPrice)}` : '');
</script>

<svelte:head><title>{t('Battle pass')} - {data.site.hotelName}</title>{#if embedded}<meta name="robots" content="noindex" />{/if}</svelte:head>

<div class={['bp col-span-12', embedded && 'is-embedded']} style:--bp-accent={season?.accent ?? '#f5b800'}>
	{#if !season}
		<section class="bp-box bp-empty">
			<div class="bp-empty-ticket">🎟️</div>
			<h1>{t('Battle pass')}</h1>
			{#if data.next}
				<p>{t('The next season, :name, starts on :date.', { name: data.next.name, date: formatDay(data.next.startsAt, data.locale) })}</p>
				<p class="bp-chip">⏳ {t('Starts in :time', { time: left(data.next.startsAt) })}</p>
			{:else}
				<p>{t('There is no season right now. Come back soon!')}</p>
			{/if}
		</section>
	{:else}
		<!-- The season: name, time left, tier and XP, the Gold pass -->
		<section class={['bp-box bp-hero', season.banner && 'has-banner']} style:background-image={season.banner ? `linear-gradient(90deg, rgba(10,30,60,.92) 0%, rgba(10,30,60,.65) 55%, rgba(10,30,60,.35) 100%), url("${season.banner}")` : undefined}>
			<div class="bp-hero-season">
				<span class="bp-kicker">🎟️ {t('Battle pass')}</span>
				<h1>{season.name}</h1>
				{#if season.description}<p class="bp-hero-text">{season.description}</p>{/if}
				<span class="bp-chip">{season.ended ? `🏁 ${t('Season ended: claim your rewards before :date', { date: formatDay(new Date(new Date(season.endsAt).getTime() + 3 * 86_400_000), data.locale) })}` : `⏳ ${t('Season ends in :time', { time: left(season.endsAt) })}`}</span>
			</div>

			<div class="bp-hero-level">
				<div class={['bp-medal', pass.gold && 'is-gold']}>
					<small>{t('Tier')}</small>
					<b>{level.tier}</b>
				</div>
				<div class="bp-xp">
					<div class="bp-xp-top">
						<span>{level.max ? t('Max tier reached!') : t('Next: tier :tier', { tier: level.tier + 1 })}</span>
						<b>{level.max ? `${number(pass.xp)} XP` : `${number(level.into)} / ${number(level.needed)} XP`}</b>
					</div>
					<div class="bp-xp-bar" role="progressbar" aria-valuemin="0" aria-valuemax={level.needed} aria-valuenow={level.into} aria-label={t('XP to the next tier')}>
						<span style:width={`${level.max ? 100 : Math.round(progressOf * 100)}%`}></span>
					</div>
					<small class="bp-xp-total">{t(':xp XP this season', { xp: number(pass.xp) })}</small>
				</div>
			</div>

			<div class="bp-hero-gold">
				{#if !loggedIn}
					<a class="bp-btn bp-btn-green" href="/login">{t('Log in to play')}</a>
				{:else if pass.gold}
					<div class="bp-gold-active"><span class="bp-gold-ticket">★</span>{t('Gold pass active')}</div>
				{:else if !season.ended}
					<div class="bp-gold-offer">
						<strong>{t('Gold pass')}</strong>
						<small>{t('Unlock :count extra rewards and Gold missions', { count: goldCount })}</small>
						{#if confirmGold}
							<form method="POST" action="?/gold" {@attach enhance(submit)} class="bp-gold-confirm">
								<button class="bp-btn bp-btn-gold" disabled={busy}><span>{t('Yes, buy it')}</span><span class="bp-price"><img src={CURRENCY_ICONS[season.goldCurrency]} alt="" />{goldPriceLabel}</span></button>
								<button type="button" class="bp-btn bp-btn-plain" onclick={() => (confirmGold = false)}>{t('Cancel')}</button>
							</form>
						{:else}
							<button type="button" class="bp-btn bp-btn-gold" onclick={() => (confirmGold = true)}><span>{t('Get Gold pass')}</span><span class="bp-price"><img src={CURRENCY_ICONS[season.goldCurrency]} alt="" />{goldPriceLabel}</span></button>
						{/if}
						<small class="bp-wallet">{t('You have :amount', { amount: number(wallet[season.goldCurrency] ?? 0) })} <img src={CURRENCY_ICONS[season.goldCurrency]} alt={season.goldCurrency} /></small>
					</div>
				{/if}
				{#if openRewards.length}
					<form method="POST" action="?/claimAll" {@attach enhance(submit)}>
						<button class="bp-btn bp-btn-green bp-pulse" disabled={busy}>🎁 {t('Claim all (:count)', { count: openRewards.length })}</button>
					</form>
				{/if}
			</div>
		</section>

		<!-- The tiers: Gold lane, the line with the tier numbers, free lane -->
		<section class="bp-box bp-track-box" aria-label={t('Rewards')}>
			<div class="bp-track-head">
				<h2>{t('Rewards')}</h2>
				<div class="bp-arrows">
					<button type="button" class="bp-arrow" aria-label={t('Previous')} onclick={() => scrollBy(-1)}>◀</button>
					<button type="button" class="bp-arrow" aria-label={t('Next')} onclick={() => scrollBy(1)}>▶</button>
				</div>
			</div>
			<div class="bp-track-wrap">
				<div class="bp-lanes" aria-hidden="true">
					<div class={['bp-lane-label is-gold', !pass.gold && 'is-locked']}><span class="bp-ticket">★</span>{t('Gold pass')}{#if !pass.gold}<small>🔒</small>{/if}</div>
					<div class="bp-lane-gap"></div>
					<div class="bp-lane-label"><span class="bp-ticket is-free">★</span>{t('Free pass')}</div>
				</div>
				<div class="bp-track" bind:this={track}>
					{#each tiers as column (column.tier)}
						{const reached = $derived(level.tier >= column.tier)}
						<div class={['bp-col', column.tier === level.tier + 1 && 'is-next']} data-tier={column.tier}>
							{#each [{ track: 'gold' as const, rewards: column.gold }, { track: 'free' as const, rewards: column.free }] as lane, laneIndex (lane.track)}
								{#if laneIndex === 1}
									<div class="bp-node-row">
										<span class="bp-line left"><i style:width={`${segment(column.tier, 'left') * 100}%`}></i></span>
										<span class={['bp-node', reached && 'is-reached', column.tier === level.tier && 'is-current', column.tier === season.curve.maxTier && 'is-last']}>{column.tier === season.curve.maxTier ? '👑' : column.tier}</span>
										<span class="bp-line right"><i style:width={`${segment(column.tier, 'right') * 100}%`}></i></span>
									</div>
								{/if}
								{const open = $derived(canClaim(lane.rewards, lane.track, column.tier))}
								{const done = $derived(allClaimed(lane.rewards))}
								{const locked = $derived(lane.track === 'gold' && !pass.gold)}
								<div
									class={['bp-card', `is-${lane.track}`, !lane.rewards.length && 'is-empty', reached && 'is-reached', open && 'is-open', done && 'is-done', locked && 'is-locked', lane.rewards.some((reward) => reward.featured) && 'is-featured']}
									title={lane.rewards.map(nameOf).join(', ')}
								>
									{#if lane.rewards.length}
										<div class={['bp-items', lane.rewards.length > 1 && 'is-pair']}>
											{#each lane.rewards.slice(0, 2) as reward (reward.id)}
												<div class="bp-item">
													<span class="bp-icon">
														{#if reward.image && !broken.has(reward.id)}<img src={reward.image} alt="" loading="lazy" {@attach imageError(() => (broken = new Set(broken).add(reward.id)))} />{:else}<span>{fallbackIcon[reward.type] ?? '🎁'}</span>{/if}
													</span>
													{#if amountText(reward)}<b>{amountText(reward)}</b>{/if}
												</div>
											{/each}
										</div>
										<span class="bp-name">{lane.rewards.length === 1 ? nameOf(lane.rewards[0]) : lane.rewards.map(nameOf).slice(0, 2).join(' + ')}{lane.rewards.length > 2 ? ` +${lane.rewards.length - 2}` : ''}</span>
										<div class="bp-foot">
											{#if done}
												<span class="bp-claimed">✔ {t('Claimed')}</span>
											{:else if open}
												<form method="POST" action="?/claim" {@attach enhance(submit)}>
													{#each lane.rewards as reward (reward.id)}{#if !claimed.has(reward.id)}<input type="hidden" name="reward" value={reward.id} />{/if}{/each}
													<button class="bp-claim" disabled={busy}>{t('Claim')}</button>
												</form>
											{:else if locked}
												<span class="bp-lock">🔒 {t('Gold')}</span>
											{:else}
												<span class="bp-need">{t('Tier :tier', { tier: column.tier })}</span>
											{/if}
										</div>
									{/if}
								</div>
							{/each}
						</div>
					{/each}
				</div>
			</div>
		</section>

		<div class="bp-grid">
			<!-- Missions -->
			<section class="bp-box bp-missions" aria-label={t('Missions')}>
				<div class="bp-box-head">
					<h2>{t('Missions')}</h2>
					{#if periods.length}
						<div class="bp-tabs" role="tablist">
							{#each periods as period (period)}
								<button type="button" role="tab" aria-selected={tab === period} class={['bp-tab', tab === period && 'is-active']} onclick={() => (tab = period)}>
									{t(MISSION_PERIODS[period])}{#if readyCount(period)}<i>{readyCount(period)}</i>{/if}
								</button>
							{/each}
						</div>
					{/if}
				</div>
				{#if !loggedIn}
					<p class="bp-note">{t('Log in to see your missions and earn XP.')}</p>
				{:else if season.ended}
					<p class="bp-note">{t('The season has ended. Missions come back with the next season.')}</p>
				{:else if !periods.length}
					<p class="bp-note">{t('No missions right now.')}</p>
				{:else}
					{const list = $derived(missionsOf(tab))}
					{#if list[0]}<p class="bp-reset">🔄 {t('New missions in :time', { time: left(list[0].resetsAt) })}</p>{/if}
					<ul class="bp-mission-list">
						{#each list as mission (mission.id)}
							{const info = $derived(MISSION_METRICS[mission.metric])}
							{const locked = $derived(mission.goldOnly && !pass.gold)}
							<li class={['bp-mission', mission.claimed && 'is-claimed', mission.done && !mission.claimed && !locked && 'is-ready', locked && 'is-locked', mission.goldOnly && 'is-gold']}>
								<span class="bp-mission-icon">{info?.icon ?? '⭐'}</span>
								<div class="bp-mission-body">
									<strong>{mission.title}{#if mission.goldOnly}<em>★ {t('Gold')}</em>{/if}</strong>
									{#if mission.description}<small>{mission.description}</small>{/if}
									<div class="bp-mission-bar"><span style:width={`${Math.round((mission.progress / mission.target) * 100)}%`}></span><b>{number(mission.progress)} / {number(mission.target)}{info?.unit ? ` ${t(info.unit)}` : ''}</b></div>
								</div>
								<div class="bp-mission-side">
									<span class="bp-xp-chip">+{number(mission.xp)} XP</span>
									{#if mission.claimed}
										<span class="bp-claimed">✔</span>
									{:else if locked}
										<span class="bp-lock">🔒</span>
									{:else if mission.done}
										<form method="POST" action="?/mission" {@attach enhance(submit)}>
											<input type="hidden" name="mission" value={mission.id} />
											<button class="bp-claim" disabled={busy}>{t('Claim')}</button>
										</form>
									{/if}
								</div>
							</li>
						{/each}
					</ul>
				{/if}
			</section>

			<!-- Season prizes, top players and how it works -->
			<aside class="bp-side">
				{#if prizeGroups.length}
					<section class="bp-box bp-prizes">
						<div class="bp-box-head"><h2>🎖️ {t('Season prizes')}</h2></div>
						{#if data.won}
							<p class="bp-won">{medal(data.won.rank)} {t('You finished #:rank this season!', { rank: data.won.rank })} {data.won.delivered ? t('Your prizes are in the hotel.') : t('Your prizes are on their way.')}</p>
						{:else if !season.ended}
							<p class="bp-note">{t('The best players get these prizes when the season ends.')}</p>
						{/if}
						<ul>
							{#each prizeGroups as group (`${group.from}-${group.to}`)}
								<li class={[group.from <= 3 && `is-${group.from}`, data.won && data.won.rank >= group.from && data.won.rank <= group.to && 'is-mine']}>
									<span class="bp-prize-rank">{medal(group.from)} {group.from === group.to ? `#${group.from}` : `#${group.from} - ${group.to}`}</span>
									<span class="bp-prize-items">
										{#each group.items as prize (prize.id)}
											<span class="bp-prize" title={nameOf(prize)}>
												{#if prize.image && !brokenPrizes.has(prize.id)}<img src={prize.image} alt="" loading="lazy" {@attach imageError(() => (brokenPrizes = new Set(brokenPrizes).add(prize.id)))} />{:else}<i>{fallbackIcon[prize.type] ?? '🎁'}</i>{/if}
												<small>{amountText(prize) ? `${amountText(prize)} ` : ''}{nameOf(prize)}</small>
											</span>
										{/each}
									</span>
								</li>
							{/each}
						</ul>
					</section>
				{/if}
				<section class="bp-box">
					<div class="bp-box-head"><h2>🏆 {t('Top players')}</h2></div>
					<ol class="bp-leaders">
						{#each leaders as leader, index (leader.username)}
							<li class={[index < 3 && `is-top is-${index + 1}`]}>
								<span class="bp-rank">{index + 1}</span>
								<img src={head(leader.look)} alt="" loading="lazy" />
								<a href={`/home/${encodeURIComponent(leader.username)}`} target={embedded ? '_blank' : undefined}>{leader.username}</a>
								{#if leader.gold}<span class="bp-ticket small" title={t('Gold pass')}>★</span>{/if}
								{#if prizeOfRank(index + 1).length}<span class="bp-leader-prize" title={prizeOfRank(index + 1).map(nameOf).join(', ')}>🎖️</span>{/if}
								<b>{number(leader.xp)} XP</b>
							</li>
						{:else}
							<li class="bp-note">{t('Be the first to earn XP this season!')}</li>
						{/each}
					</ol>
				</section>
				<section class="bp-box bp-how">
					<div class="bp-box-head"><h2>❓ {t('How it works')}</h2></div>
					<ol>
						<li>{t('Finish missions in the hotel to earn XP.')}</li>
						<li>{t('Every tier unlocks a free reward, and a Gold reward with the Gold pass.')}</li>
						<li>{t('Claim your rewards here: they go straight to your account in the hotel.')}</li>
					</ol>
				</section>
			</aside>
		</div>
	{/if}

	{#if toast}
		<div class={['bp-toast', `is-${toast.kind}`]} role="status">
			<strong>{toast.title}</strong>
			{#each toast.lines as line, index (index)}<span>{line}</span>{/each}
			<button type="button" aria-label={t('Close')} onclick={() => (toast = null)}>✕</button>
		</div>
	{/if}
	{#key party}
		{#if party > 0}
			<div class="bp-confetti" aria-hidden="true">
				{#each Array.from({ length: 36 }, (_, index) => index) as piece (piece)}
					<i style:--x={`${(piece * 37) % 100}%`} style:--d={`${(piece % 7) * 0.08}s`} style:--c={['#ffcc2e', '#57b947', '#3c8ecb', '#ff5c8a', '#b07cff', '#ffffff'][piece % 6]} style:--r={`${(piece * 53) % 360}deg`}></i>
				{/each}
			</div>
		{/if}
	{/key}
</div>

<style>
	.bp {
		--bp-ink: #1d1d1d;
		--bp-paper: #f3f1ea;
		--bp-paper-dark: #d9d4c4;
		--bp-blue: #3c8ecb;
		--bp-blue-dark: #1f5f8f;
		--bp-gold: #ffcc2e;
		--bp-gold-dark: #c89300;
		--bp-green: #57b947;
		--bp-green-dark: #3a8f2e;
		display: flex;
		flex-direction: column;
		gap: 16px;
		color: var(--bp-ink);
		font-family: inherit;
		position: relative;
	}
	.bp.is-embedded {
		min-height: 100vh;
		padding: 12px;
		background:
			radial-gradient(circle at 1px 1px, rgba(255, 255, 255, 0.08) 1px, transparent 0) 0 0 / 16px 16px,
			linear-gradient(180deg, #1b4d7e, #0f2f52);
	}
	.bp-box {
		background: var(--bp-paper);
		border: 2px solid var(--bp-ink);
		border-radius: 10px;
		box-shadow: 0 4px 0 rgba(0, 0, 0, 0.35);
		padding: 14px;
		min-width: 0;
	}
	.bp h1,
	.bp h2 {
		margin: 0;
		padding: 0;
		background: none;
		border: 0;
		box-shadow: none;
		font-weight: 800;
		letter-spacing: 0;
		text-transform: none;
	}
	.bp h2 {
		font-size: 17px;
		color: var(--bp-ink);
	}
	.bp-box-head,
	.bp-track-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		flex-wrap: wrap;
		margin-bottom: 10px;
	}
	.bp-chip {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 4px 10px;
		font-size: 13px;
		font-weight: 700;
		color: #fff;
		background: rgba(0, 0, 0, 0.35);
		border: 2px solid rgba(255, 255, 255, 0.35);
		border-radius: 999px;
	}
	.bp-note {
		margin: 6px 0;
		font-size: 14px;
		color: #5d594c;
	}

	/* ---------------------------------------------------------------- buttons */
	.bp-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		min-height: 40px;
		padding: 0 16px;
		font: inherit;
		font-size: 15px;
		font-weight: 800;
		color: #fff !important;
		text-decoration: none;
		text-shadow: 0 1px 0 rgba(0, 0, 0, 0.45);
		border: 2px solid var(--bp-ink);
		border-radius: 8px;
		cursor: pointer;
		box-shadow:
			inset 0 2px 0 rgba(255, 255, 255, 0.4),
			0 3px 0 rgba(0, 0, 0, 0.4);
		transition: filter 0.15s;
	}
	.bp-btn:hover {
		filter: brightness(1.08);
	}
	.bp-btn:active {
		transform: translateY(2px);
		box-shadow: inset 0 2px 0 rgba(255, 255, 255, 0.4);
	}
	.bp-btn:disabled {
		opacity: 0.6;
		cursor: wait;
	}
	/* A label and a price: they may go on two lines, but neither breaks inside. */
	.bp-btn-gold {
		flex-wrap: wrap;
		column-gap: 8px;
		row-gap: 0;
		padding-block: 4px;
		text-align: center;
	}
	.bp-btn-gold > span {
		white-space: nowrap;
	}
	.bp-price {
		display: inline-flex;
		align-items: center;
		gap: 4px;
	}
	.bp-btn img {
		width: 18px;
		height: 18px;
		image-rendering: pixelated;
	}
	.bp-btn-green {
		background: linear-gradient(var(--bp-green), var(--bp-green-dark));
	}
	.bp-btn-gold {
		color: var(--bp-ink) !important;
		text-shadow: 0 1px 0 rgba(255, 255, 255, 0.5);
		background: linear-gradient(#ffe27a, var(--bp-gold) 55%, #e6a800);
	}
	.bp-btn-plain {
		color: var(--bp-ink) !important;
		text-shadow: none;
		background: linear-gradient(#fff, #ddd);
	}
	.bp-pulse {
		animation: bp-pulse 1.6s ease-in-out infinite;
	}
	@keyframes bp-pulse {
		50% {
			box-shadow:
				inset 0 2px 0 rgba(255, 255, 255, 0.4),
				0 3px 0 rgba(0, 0, 0, 0.4),
				0 0 0 6px rgba(87, 185, 71, 0.35);
		}
	}

	/* ---------------------------------------------------------------- hero */
	.bp-hero {
		display: grid;
		grid-template-columns: minmax(0, 1.2fr) minmax(0, 1.3fr) minmax(0, 1fr);
		gap: 20px;
		align-items: center;
		padding: 20px;
		color: #fff;
		background-color: var(--bp-blue-dark);
		background-image:
			radial-gradient(circle at 15% 20%, rgba(255, 255, 255, 0.14) 0 2px, transparent 3px),
			radial-gradient(circle at 70% 60%, rgba(255, 255, 255, 0.1) 0 2px, transparent 3px),
			linear-gradient(135deg, #2f7fbf 0%, #1f5f8f 60%, #17496f 100%);
		background-size:
			40px 40px,
			56px 56px,
			cover;
		background-position: center;
	}
	/* The season's banner: one picture covering the box (darkened at the left for the text), never tiled. */
	.bp-hero.has-banner {
		background-size: cover, cover;
		background-position: center, center;
		background-repeat: no-repeat, no-repeat;
	}
	.bp-kicker {
		font-size: 12px;
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--bp-gold);
	}
	.bp-hero h1 {
		margin: 4px 0 6px;
		font-size: 30px;
		line-height: 1.1;
		color: #fff;
		text-shadow: 0 3px 0 rgba(0, 0, 0, 0.45);
	}
	.bp-hero-text {
		margin: 0 0 10px;
		font-size: 14px;
		opacity: 0.9;
	}
	.bp-hero-level {
		display: flex;
		align-items: center;
		gap: 16px;
	}
	.bp-medal {
		display: grid;
		place-items: center;
		flex: none;
		width: 92px;
		height: 92px;
		line-height: 1;
		color: var(--bp-ink);
		background: radial-gradient(circle at 35% 30%, #fff, #dfe8f0 45%, #a9bccc);
		border: 3px solid var(--bp-ink);
		border-radius: 50%;
		box-shadow:
			inset 0 -6px 0 rgba(0, 0, 0, 0.15),
			0 4px 0 rgba(0, 0, 0, 0.4),
			0 0 0 6px rgba(255, 255, 255, 0.2);
	}
	.bp-medal.is-gold {
		background: radial-gradient(circle at 35% 30%, #fff7cf, var(--bp-gold) 45%, #d99a00);
		box-shadow:
			inset 0 -6px 0 rgba(0, 0, 0, 0.15),
			0 4px 0 rgba(0, 0, 0, 0.4),
			0 0 0 6px rgba(255, 204, 46, 0.35),
			0 0 28px rgba(255, 204, 46, 0.6);
	}
	.bp-medal small {
		align-self: end;
		font-size: 11px;
		font-weight: 800;
		text-transform: uppercase;
	}
	.bp-medal b {
		align-self: start;
		font-size: 38px;
		font-weight: 900;
	}
	.bp-xp {
		flex: 1;
		min-width: 0;
	}
	.bp-xp-top {
		display: flex;
		justify-content: space-between;
		gap: 8px;
		font-size: 14px;
		font-weight: 700;
	}
	.bp-xp-bar {
		position: relative;
		height: 22px;
		margin: 6px 0 4px;
		overflow: hidden;
		background: rgba(0, 0, 0, 0.4);
		border: 2px solid var(--bp-ink);
		border-radius: 999px;
		box-shadow: inset 0 3px 0 rgba(0, 0, 0, 0.3);
	}
	.bp-xp-bar span {
		display: block;
		height: 100%;
		background: repeating-linear-gradient(-45deg, rgba(255, 255, 255, 0.22) 0 8px, transparent 8px 16px), linear-gradient(#ffe27a, var(--bp-gold) 60%, #e6a800);
		background-size:
			22px 22px,
			100% 100%;
		border-radius: 999px;
		box-shadow: inset 0 -3px 0 rgba(0, 0, 0, 0.15);
		transition: width 0.6s ease;
		animation: bp-stripes 1s linear infinite;
	}
	@keyframes bp-stripes {
		to {
			background-position:
				22px 0,
				0 0;
		}
	}
	.bp-xp-total {
		font-size: 12px;
		opacity: 0.85;
	}
	.bp-hero-gold {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: 10px;
	}
	.bp-gold-offer {
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding: 10px;
		color: var(--bp-ink);
		background: linear-gradient(#fff8dc, #ffe9a3);
		border: 2px solid var(--bp-ink);
		border-radius: 10px;
		box-shadow: 0 3px 0 rgba(0, 0, 0, 0.35);
	}
	.bp-gold-offer strong {
		font-size: 16px;
	}
	.bp-gold-offer small {
		font-size: 12px;
		color: #5d4b10;
	}
	.bp-gold-confirm {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.bp-wallet {
		display: inline-flex;
		align-items: center;
		gap: 4px;
	}
	.bp-wallet img {
		width: 14px;
		height: 14px;
	}
	.bp-gold-active {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 10px;
		min-height: 48px;
		font-size: 16px;
		font-weight: 800;
		color: var(--bp-ink);
		background: linear-gradient(#fff3bf, var(--bp-gold));
		border: 2px solid var(--bp-ink);
		border-radius: 10px;
		box-shadow:
			0 3px 0 rgba(0, 0, 0, 0.35),
			0 0 18px rgba(255, 204, 46, 0.55);
	}
	.bp-ticket,
	.bp-gold-ticket {
		display: inline-grid;
		place-items: center;
		width: 30px;
		height: 22px;
		font-size: 13px;
		color: #fff;
		background: linear-gradient(#ffcf3f, #e69b00);
		border: 2px solid var(--bp-ink);
		border-radius: 4px;
		box-shadow: inset 0 2px 0 rgba(255, 255, 255, 0.45);
		text-shadow: 0 1px 0 rgba(0, 0, 0, 0.4);
	}
	.bp-ticket.is-free {
		background: linear-gradient(#7cc3f2, #2f7fbf);
	}
	.bp-ticket.small {
		width: 22px;
		height: 16px;
		font-size: 10px;
	}

	/* ---------------------------------------------------------------- track */
	.bp-track-box {
		padding: 12px;
	}
	.bp-arrows {
		display: flex;
		gap: 6px;
	}
	.bp-arrow {
		display: grid;
		place-items: center;
		width: 34px;
		height: 30px;
		font-size: 12px;
		color: #fff;
		background: linear-gradient(var(--bp-green), var(--bp-green-dark));
		border: 2px solid var(--bp-ink);
		border-radius: 7px;
		box-shadow:
			inset 0 2px 0 rgba(255, 255, 255, 0.35),
			0 2px 0 rgba(0, 0, 0, 0.4);
		cursor: pointer;
	}
	.bp-arrow:active {
		transform: translateY(2px);
	}
	.bp-track-wrap {
		display: grid;
		grid-template-columns: 112px minmax(0, 1fr);
		gap: 8px;
	}
	.bp-lanes {
		display: grid;
		grid-template-rows: 150px 46px 150px;
		gap: 0;
	}
	.bp-lane-label {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 6px;
		font-size: 14px;
		font-weight: 800;
		text-align: center;
		background: linear-gradient(#e3f1fb, #c4e0f4);
		border: 2px solid var(--bp-ink);
		border-radius: 10px;
		box-shadow: inset 0 2px 0 #fff;
	}
	.bp-lane-label.is-gold {
		background: linear-gradient(#fff6d2, #ffe08a);
	}
	.bp-lane-label.is-locked {
		filter: saturate(0.6);
	}
	.bp-lane-label small {
		font-size: 14px;
	}
	.bp-track {
		display: flex;
		overflow-x: auto;
		scroll-snap-type: x proximity;
		scrollbar-width: thin;
		padding-bottom: 6px;
	}
	.bp-col {
		display: grid;
		grid-template-rows: 150px 46px 150px;
		flex: none;
		width: 128px;
		padding: 0 4px;
		scroll-snap-align: start;
	}
	.bp-node-row {
		position: relative;
		display: flex;
		align-items: center;
		margin: 0 -4px;
	}
	.bp-line {
		flex: 1;
		height: 10px;
		background: #cfc9b6;
		border-block: 2px solid var(--bp-ink);
	}
	.bp-line i {
		display: block;
		height: 100%;
		background: linear-gradient(#5aaee6, var(--bp-blue));
	}
	.bp-node {
		display: grid;
		place-items: center;
		flex: none;
		width: 34px;
		height: 34px;
		font-size: 14px;
		font-weight: 900;
		color: #6b675a;
		background: #fff;
		border: 2px solid var(--bp-ink);
		border-radius: 50%;
		box-shadow: 0 2px 0 rgba(0, 0, 0, 0.35);
		z-index: 1;
	}
	.bp-node.is-reached {
		color: #fff;
		background: linear-gradient(#5aaee6, var(--bp-blue-dark));
		text-shadow: 0 1px 0 rgba(0, 0, 0, 0.4);
	}
	.bp-node.is-current {
		width: 40px;
		height: 40px;
		background: linear-gradient(#ffe27a, var(--bp-gold));
		color: var(--bp-ink);
		text-shadow: none;
		box-shadow:
			0 2px 0 rgba(0, 0, 0, 0.35),
			0 0 0 5px rgba(255, 204, 46, 0.35);
	}
	.bp-node.is-last {
		width: 40px;
		height: 40px;
		font-size: 18px;
	}
	.bp-card {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: space-between;
		gap: 4px;
		margin: 4px 0;
		padding: 8px 6px 6px;
		text-align: center;
		background: #fff;
		border: 2px solid var(--bp-paper-dark);
		border-radius: 10px;
		box-shadow: inset 0 -3px 0 rgba(0, 0, 0, 0.06);
		transition: transform 0.15s;
	}
	.bp-card.is-empty {
		background: transparent;
		border-style: dashed;
		box-shadow: none;
	}
	.bp-card.is-gold:not(.is-empty) {
		background: linear-gradient(#fffdf3, #fff4cf);
	}
	.bp-card.is-reached:not(.is-empty) {
		border-color: var(--bp-ink);
	}
	.bp-card:not(.is-reached):not(.is-empty) .bp-items {
		filter: grayscale(0.7);
		opacity: 0.65;
	}
	.bp-card.is-locked:not(.is-empty) .bp-items {
		filter: grayscale(0.4) brightness(0.95);
	}
	.bp-card.is-open {
		border-color: var(--bp-green-dark);
		box-shadow:
			0 0 0 3px rgba(87, 185, 71, 0.35),
			0 3px 0 rgba(0, 0, 0, 0.25);
		animation: bp-bob 1.8s ease-in-out infinite;
	}
	.bp-card.is-gold.is-open {
		border-color: var(--bp-gold-dark);
		box-shadow:
			0 0 0 3px rgba(255, 204, 46, 0.5),
			0 3px 0 rgba(0, 0, 0, 0.25);
	}
	@keyframes bp-bob {
		50% {
			transform: translateY(-3px);
		}
	}
	.bp-card.is-done {
		background: #eef7ea;
	}
	.bp-card.is-done .bp-items {
		opacity: 0.55;
	}
	.bp-card.is-featured:not(.is-empty)::before {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: 8px;
		background: conic-gradient(from 0deg, transparent 0 20deg, rgba(255, 204, 46, 0.18) 20deg 40deg, transparent 40deg 80deg, rgba(255, 204, 46, 0.18) 80deg 100deg, transparent 100deg 140deg, rgba(255, 204, 46, 0.18) 140deg 160deg, transparent 160deg 200deg, rgba(255, 204, 46, 0.18) 200deg 220deg, transparent 220deg 260deg, rgba(255, 204, 46, 0.18) 260deg 280deg, transparent 280deg 320deg, rgba(255, 204, 46, 0.18) 320deg 340deg, transparent 340deg);
		pointer-events: none;
		animation: bp-spin 12s linear infinite;
		mask: radial-gradient(circle, #000 55%, transparent 72%);
	}
	@keyframes bp-spin {
		to {
			transform: rotate(360deg);
		}
	}
	.bp-items {
		display: flex;
		justify-content: center;
		gap: 4px;
		position: relative;
	}
	.bp-item {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 2px;
	}
	.bp-item b {
		font-size: 13px;
		font-weight: 900;
	}
	.bp-icon {
		display: grid;
		place-items: center;
		width: 56px;
		height: 56px;
		padding: 7px;
		box-sizing: border-box;
		overflow: hidden;
		font-size: 26px;
		background: radial-gradient(circle, #fff 60%, #eef3f6);
		border-radius: 50%;
		box-shadow: inset 0 -2px 0 rgba(0, 0, 0, 0.06);
	}
	.is-gold .bp-icon {
		background: radial-gradient(circle, #fff 60%, #fff0bf);
	}
	.bp-items.is-pair .bp-icon {
		width: 46px;
		height: 46px;
		padding: 5px;
	}
	/* Any picture (a small currency icon or a tall furni) sits whole and centred inside the circle, never upscaled. */
	.bp-icon img {
		display: block;
		width: auto;
		height: auto;
		max-width: 100%;
		max-height: 100%;
		object-fit: contain;
		image-rendering: pixelated;
		filter: drop-shadow(0 1px 0 rgba(0, 0, 0, 0.15));
	}
	.bp-name {
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
		font-size: 12px;
		font-weight: 700;
		line-height: 1.2;
		color: #4a473d;
		position: relative;
	}
	.bp-foot {
		position: relative;
		min-height: 24px;
		display: grid;
		place-items: center;
		font-size: 12px;
		font-weight: 700;
	}
	.bp-claim {
		padding: 3px 14px;
		font: inherit;
		font-size: 13px;
		font-weight: 800;
		color: #fff;
		text-shadow: 0 1px 0 rgba(0, 0, 0, 0.45);
		background: linear-gradient(var(--bp-green), var(--bp-green-dark));
		border: 2px solid var(--bp-ink);
		border-radius: 999px;
		box-shadow:
			inset 0 2px 0 rgba(255, 255, 255, 0.4),
			0 2px 0 rgba(0, 0, 0, 0.35);
		cursor: pointer;
	}
	.bp-claim:active {
		transform: translateY(2px);
	}
	.bp-claimed {
		color: var(--bp-green-dark);
		font-weight: 800;
	}
	.bp-lock {
		color: #8a6a00;
	}
	.bp-need {
		color: #8a8576;
	}

	/* ---------------------------------------------------------------- missions & side */
	.bp-grid {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
		gap: 16px;
		align-items: start;
	}
	.bp-tabs {
		display: flex;
		gap: 4px;
		padding: 3px;
		background: var(--bp-paper-dark);
		border: 2px solid var(--bp-ink);
		border-radius: 10px;
	}
	.bp-tab {
		position: relative;
		padding: 4px 12px;
		font: inherit;
		font-size: 13px;
		font-weight: 800;
		color: #4a473d;
		background: transparent;
		border: 0;
		border-radius: 7px;
		cursor: pointer;
	}
	.bp-tab.is-active {
		color: #fff;
		background: linear-gradient(#5aaee6, var(--bp-blue-dark));
		text-shadow: 0 1px 0 rgba(0, 0, 0, 0.4);
	}
	.bp-tab i {
		position: absolute;
		top: -8px;
		right: -6px;
		display: grid;
		place-items: center;
		min-width: 18px;
		height: 18px;
		padding: 0 4px;
		font-size: 11px;
		font-style: normal;
		color: #fff;
		background: #e5343b;
		border: 2px solid var(--bp-ink);
		border-radius: 999px;
	}
	.bp-reset {
		margin: 0 0 8px;
		font-size: 12px;
		font-weight: 700;
		color: #6b675a;
	}
	.bp-mission-list {
		display: grid;
		gap: 8px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.bp-mission {
		display: grid;
		grid-template-columns: 48px minmax(0, 1fr) auto;
		gap: 10px;
		align-items: center;
		padding: 8px 10px;
		background: #fff;
		border: 2px solid var(--bp-paper-dark);
		border-radius: 10px;
	}
	.bp-mission.is-gold {
		background: linear-gradient(90deg, #fffdf3, #fff6d8);
	}
	.bp-mission.is-ready {
		border-color: var(--bp-green-dark);
		box-shadow: 0 0 0 3px rgba(87, 185, 71, 0.25);
	}
	.bp-mission.is-claimed {
		opacity: 0.65;
	}
	.bp-mission.is-locked {
		filter: grayscale(0.5);
	}
	.bp-mission-icon {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		font-size: 22px;
		background: radial-gradient(circle, #fff 45%, #e3eef6);
		border: 2px solid var(--bp-ink);
		border-radius: 10px;
	}
	.bp-mission-body {
		min-width: 0;
	}
	.bp-mission-body strong {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		font-size: 14px;
	}
	.bp-mission-body em {
		padding: 0 6px;
		font-size: 11px;
		font-style: normal;
		background: var(--bp-gold);
		border: 1px solid var(--bp-ink);
		border-radius: 999px;
	}
	.bp-mission-body small {
		display: block;
		font-size: 12px;
		color: #6b675a;
	}
	.bp-mission-bar {
		position: relative;
		height: 16px;
		margin-top: 5px;
		overflow: hidden;
		background: #e6e2d5;
		border: 2px solid var(--bp-ink);
		border-radius: 999px;
	}
	.bp-mission-bar span {
		display: block;
		height: 100%;
		background: linear-gradient(#8fd57f, var(--bp-green));
	}
	.bp-mission-bar b {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		font-size: 10px;
		font-weight: 800;
		line-height: 1;
	}
	.bp-mission-side {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
	}
	.bp-xp-chip {
		padding: 2px 8px;
		font-size: 12px;
		font-weight: 900;
		color: #5d4b10;
		background: linear-gradient(#fff3bf, var(--bp-gold));
		border: 2px solid var(--bp-ink);
		border-radius: 999px;
		white-space: nowrap;
	}
	.bp-prizes ul {
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.bp-prizes li {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 8px 10px;
		border: 2px solid var(--bp-paper-dark);
		border-radius: 10px;
		background: #fff;
	}
	.bp-prizes li.is-1 {
		border-color: var(--bp-gold-dark);
		background: linear-gradient(180deg, #fff8d6, #ffe98f);
	}
	.bp-prizes li.is-2 {
		border-color: #9aa5b1;
		background: linear-gradient(180deg, #ffffff, #e6ebf0);
	}
	.bp-prizes li.is-3 {
		border-color: #b8794a;
		background: linear-gradient(180deg, #fff6ee, #f3d6bf);
	}
	.bp-prizes li.is-mine {
		box-shadow: 0 0 0 3px var(--bp-green);
	}
	.bp-prize-rank {
		flex: 0 0 auto;
		min-width: 74px;
		font-weight: 800;
		font-size: 14px;
	}
	.bp-prize-items {
		display: flex;
		flex-wrap: wrap;
		gap: 6px 12px;
		min-width: 0;
	}
	.bp-prize {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 12px;
		font-weight: 700;
	}
	.bp-prize img {
		max-width: 28px;
		max-height: 28px;
		image-rendering: pixelated;
	}
	.bp-prize i {
		font-style: normal;
		font-size: 18px;
	}
	.bp-won {
		margin: 0 0 10px;
		padding: 8px 10px;
		border-radius: 10px;
		background: #e5f6df;
		border: 2px solid var(--bp-green);
		font-weight: 700;
		font-size: 13px;
	}
	.bp-prizes .bp-note {
		margin: 0 0 10px;
		font-size: 12px;
		opacity: 0.75;
	}
	.bp-leader-prize {
		font-size: 14px;
	}
	.bp-side {
		display: grid;
		gap: 16px;
	}
	.bp-leaders {
		display: grid;
		gap: 4px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.bp-leaders li {
		display: flex;
		gap: 6px;
		align-items: center;
		padding: 3px 6px;
		font-size: 13px;
		background: #fff;
		border-radius: 8px;
	}
	.bp-leaders li.bp-note {
		display: block;
		background: none;
	}
	.bp-leaders img {
		width: 34px;
		height: 34px;
		object-fit: none;
		object-position: center 35%;
	}
	.bp-leaders a {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		font-weight: 800;
		color: var(--bp-ink) !important;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.bp-rank {
		display: grid;
		place-items: center;
		width: 24px;
		height: 24px;
		font-size: 12px;
		font-weight: 900;
		background: #e6e2d5;
		border: 2px solid var(--bp-ink);
		border-radius: 50%;
	}
	.is-1 .bp-rank {
		background: var(--bp-gold);
	}
	.is-2 .bp-rank {
		background: #d6dde3;
	}
	.is-3 .bp-rank {
		background: #e3a26b;
	}
	.bp-how ol {
		display: grid;
		gap: 6px;
		margin: 0;
		padding-left: 20px;
		font-size: 13px;
	}

	/* ---------------------------------------------------------------- empty season, toast, confetti */
	.bp-empty {
		display: grid;
		justify-items: center;
		gap: 8px;
		padding: 40px 20px;
		text-align: center;
		color: #fff;
		background: linear-gradient(135deg, #2f7fbf, #17496f);
	}
	.bp-empty h1 {
		font-size: 28px;
		color: #fff;
		text-shadow: 0 3px 0 rgba(0, 0, 0, 0.4);
	}
	.bp-empty p {
		margin: 0;
	}
	.bp-empty-ticket {
		font-size: 54px;
		animation: bp-bob 2s ease-in-out infinite;
	}
	.bp-toast {
		position: fixed;
		right: 20px;
		bottom: 20px;
		z-index: 60;
		display: grid;
		gap: 2px;
		min-width: 240px;
		max-width: 340px;
		padding: 12px 36px 12px 14px;
		font-size: 14px;
		background: #fff;
		border: 2px solid var(--bp-ink);
		border-left-width: 8px;
		border-radius: 10px;
		box-shadow: 0 4px 0 rgba(0, 0, 0, 0.35);
		animation: bp-pop 0.25s ease-out;
	}
	.bp-toast.is-ok {
		border-left-color: var(--bp-green);
	}
	.bp-toast.is-error {
		border-left-color: #e5343b;
	}
	.bp-toast strong {
		font-size: 16px;
	}
	.bp-toast button {
		position: absolute;
		top: 6px;
		right: 8px;
		font-size: 14px;
		background: none;
		border: 0;
		cursor: pointer;
	}
	@keyframes bp-pop {
		from {
			transform: translateY(20px) scale(0.95);
			opacity: 0;
		}
	}
	.bp-confetti {
		position: fixed;
		inset: 0;
		z-index: 59;
		overflow: hidden;
		pointer-events: none;
	}
	.bp-confetti i {
		position: absolute;
		top: -20px;
		left: var(--x);
		width: 10px;
		height: 14px;
		background: var(--c);
		border: 1px solid rgba(0, 0, 0, 0.4);
		transform: rotate(var(--r));
		animation: bp-fall 1.8s ease-in var(--d) forwards;
	}
	@keyframes bp-fall {
		to {
			transform: translateY(105vh) rotate(calc(var(--r) + 540deg));
			opacity: 0.6;
		}
	}

	@media (max-width: 1000px) {
		.bp-hero {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		}
		.bp-hero-season {
			grid-column: 1 / -1;
		}
		.bp-grid {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	@media (max-width: 640px) {
		.bp-hero {
			grid-template-columns: minmax(0, 1fr);
			padding: 14px;
		}
		.bp-hero h1 {
			font-size: 24px;
		}
		.bp-medal {
			width: 72px;
			height: 72px;
		}
		.bp-medal b {
			font-size: 30px;
		}
		.bp-track-wrap {
			grid-template-columns: 64px minmax(0, 1fr);
		}
		.bp-lane-label {
			font-size: 11px;
		}
		.bp-col {
			width: 112px;
		}
		.bp-mission {
			grid-template-columns: 40px minmax(0, 1fr) auto;
		}
		.bp-mission-icon {
			width: 38px;
			height: 38px;
			font-size: 18px;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.bp *,
		.bp *::before {
			animation: none !important;
			transition: none !important;
		}
	}
</style>
