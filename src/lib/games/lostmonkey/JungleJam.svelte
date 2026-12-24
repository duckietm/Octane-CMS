<script lang="ts">
	import { onMount } from 'svelte';
	import type { Translate } from '#lib/i18n.ts';
	import { touchScreen } from '../fullscreen';
	import { JUNGLEJAM, JungleJamGame, jungleJamFallMs, jungleJamLanes, type JungleJamEffect } from './rules';
	import { MoveLog, type IslandPlay } from './replay';
	import type { LostMonkeySheet } from './sheet';

	/**
	 * Jungle Jam, one of Lost Monkey's games: fruits fall on the bongos, two bongos first, then three, then four. Hit a
	 * bongo (its key, 1 2 3 4, the arrows, or a click) when its fruit lands on it: "Perfect!" or "Good!", times the
	 * multiplier that perfect hits in a row raise. Sixteen missed fruits and the game is over.
	 */
	let { sheet, assets, zoom, t, seed, onend }: { sheet: LostMonkeySheet; assets: string; zoom: number; t: Translate; seed: number; onend: (score: number, played: IslandPlay) => void } = $props();

	const W = 960;
	const H = 640;
	/** Played with a finger (only shown once the game is opened, so never on the server). */
	const touch = touchScreen();
	/** The help grows with the game shrunk (a phone), never under 12 pixels on the screen. */
	const helpScale = $derived(Math.max(1, 12 / (13 * zoom)));
	/** The bongos' middles, for two, three and four bongos. */
	const LANES: Record<number, number[]> = { 2: [370, 590], 3: [260, 480, 700], 4: [150, 370, 590, 810] };
	const KEY_NAMES: Record<number, string[]> = { 2: ['F', 'J'], 3: ['D', 'F', 'J'], 4: ['D', 'F', 'J', 'K'] };
	const ARROWS: Record<number, string[]> = { 2: ['arrowleft', 'arrowright'], 3: ['arrowleft', 'arrowdown', 'arrowright'], 4: ['arrowleft', 'arrowdown', 'arrowup', 'arrowright'] };
	/** The bongos stand on the bottom edge; a fruit lands with its middle here, on a bongo's head. */
	const DRUM_SCALE = 0.84;
	const LAND_Y = 500;
	const TOP_Y = -50;
	/** The fruits as big as in the game this one copies. */
	const MELON_SCALE = 1.6;
	const MANGO = { w: 95, h: 63 };
	const { startMs: START_MS, gameMs: GAME_MS, mostMisses: MOST_MISSES } = JUNGLEJAM;
	/** "Get ready..." before the count down. */
	const READY_MS = START_MS - 3000;
	const EFFECT_MS = 800;
	/** The green burst on a bongo hit in time. */
	const SPLASH_MS = 300;

	const game = new JungleJamGame();
	const start = performance.now();
	/** Every move that did something, for the server to play the game again (its time in whole ms, never before the last frame's). */
	const log = new MoveLog();
	const moment = () => Math.ceil(performance.now() - start);
	let effects: JungleJamEffect[] = [];
	let now = $state(0);
	let finished = false;

	const end = () => {
		if (finished) return;
		finished = true;
		onend(game.score, { moves: log.moves, endAt: moment() });
	};

	/** The game stops now (the page's Stop button): the score so far counts. */
	export const finish = () => {
		game.ended = true;
		end();
	};

	/** When each bongo was last hit (it goes down a moment, a fruit on it or not). */
	let pressed: number[] = [];

	const hit = (lane: number) => {
		const at = moment();
		pressed[lane] = at;
		const effect = game.hit(lane, at);
		log.add(at, lane, effect);
		if (effect) effects = [...effects, effect];
	};

	onMount(() => {
		let frame = 0;
		const loop = () => {
			const at = performance.now() - start;
			const missed = game.advance(at);
			effects = [...effects.filter((effect) => at - effect.at < EFFECT_MS), ...missed];
			now = at;

			// The last effects are seen out before the result.
			if (game.ended && !effects.some((effect) => effect.action !== 'miss')) return end();
			frame = requestAnimationFrame(loop);
		};
		const key = (event: KeyboardEvent) => {
			const target = event.target as HTMLElement | null;
			if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
			if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
			const lanes = jungleJamLanes(performance.now() - start);
			const name = event.key.toLowerCase();
			let lane = KEY_NAMES[lanes].findIndex((key) => key.toLowerCase() === name);
			if (lane < 0) lane = ARROWS[lanes].indexOf(name);
			if (lane < 0 && /^[1-4]$/.test(name) && Number(name) <= lanes) lane = Number(name) - 1;
			if (lane < 0) return;
			event.preventDefault();
			event.stopPropagation();
			hit(lane);
		};

		frame = requestAnimationFrame(loop);
		window.addEventListener('keydown', key, true);
		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener('keydown', key, true);
		};
	});

	const lanes = $derived(jungleJamLanes(now));
	const xs = $derived(LANES[lanes]);
	// Fresh objects every frame: the same object again would not be drawn again where it is now.
	const fruits = $derived(
		game.balls
			.map((ball, index) => {
				if (ball.lanes !== lanes || (ball.done && !ball.missed)) return null;
				const fall = jungleJamFallMs(ball.at);
				const progress = 1 - (ball.at - now) / fall;
				if (progress < 0 || progress > 1.35) return null;
				return { index, fruit: ball.fruit, missed: ball.missed, x: LANES[ball.lanes][ball.lane], y: TOP_Y + (LAND_Y - TOP_Y) * progress };
			})
			.filter((fruit) => fruit !== null)
	);
	const shown = $derived(now >= 0 ? effects.map((effect) => ({ ...effect, age: now - effect.at, k: Math.min(1, (now - effect.at) / EFFECT_MS) })) : []);
	/** A bongo hit goes down a moment; a lane flashes red when its fruit is missed. */
	const down = $derived(xs.map((_, lane) => now - (pressed[lane] ?? -1000) < 120));
	const red = $derived(xs.map((_, lane) => shown.some((effect) => effect.lane === lane && effect.lanes === lanes && effect.action === 'miss' && effect.age < 400)));
	const score = $derived(now >= 0 ? game.score : 0);
	const times = $derived(now >= 0 ? game.multiplier : 1);
	const misses = $derived(now >= 0 ? game.misses : 0);
	const left = $derived(Math.max(0, Math.min(GAME_MS, START_MS + GAME_MS - now)));
</script>

<div class="lm-game is-junglejam" role="application" aria-label="Jungle Jam" style="width: {W * zoom}px; height: {H * zoom}px">
	<div class="lm-game__inner lm-jam" style="width: {W}px; height: {H}px; transform: scale({zoom}); background-image: url('{assets}/lm-junglejam-bg.png')">
		<!-- The parrot on its branch, top right; the branch comes in from the right edge. -->
		<img class="lm-jam__parrot" src="{assets}/lm-parrot.png" alt="" />

		<!-- A light band over each bongo's lane. -->
		{#each xs as x, lane (`${lanes}-${lane}`)}
			<div class={['lm-jam__lane', red[lane] && 'is-miss']} style="left: {x - 60}px"></div>
		{/each}

		<!-- The fruits. -->
		{#each fruits as fruit (fruit.index)}
			{#if fruit.fruit === 'mango'}
				<span class={['lm-jam__mango', fruit.missed && 'is-missed']} style="left: {fruit.x - MANGO.w / 2}px; top: {fruit.y - MANGO.h / 2}px; width: {MANGO.w}px; height: {MANGO.h}px; background-image: url('{assets}/lm-junglejam-fruit.png')"></span>
			{:else}
				<span class={['lm-sprite', fruit.missed && 'is-missed']} style={sheet.piece('jj_ball', fruit.x, fruit.y, MELON_SCALE, 'centre')}></span>
			{/if}
		{/each}

		<!-- The bongos and their keys. -->
		{#each xs as x, lane (`${lanes}-${lane}`)}
			<button type="button" class={['lm-sprite', 'lm-jam__drum', down[lane] && 'is-down']} style={sheet.piece('jj_drum', x, H, DRUM_SCALE)} aria-label={KEY_NAMES[lanes][lane]} onpointerdown={(event) => (event.preventDefault(), hit(lane))}></button>
			<span class="lm-jam__key" style="left: {x}px">{KEY_NAMES[lanes][lane]}</span>
		{/each}

		<!-- What happened. -->
		{#each shown as effect (effect.id)}
			{#if effect.action !== 'miss' && effect.lanes === lanes}
				{#if effect.age < SPLASH_MS}<span class="lm-sprite lm-jam__splash" style="{sheet.piece('jj_splash', xs[effect.lane], LAND_Y, 1.3 + effect.age / SPLASH_MS / 2, 'centre')}; opacity: {1 - effect.age / SPLASH_MS}"></span>{/if}
				<span class={['lm-play__say', 'lm-jam__say', effect.action === 'perfect' && 'is-perfect']} style="left: {xs[effect.lane]}px; top: {350 - effect.age / 25}px; opacity: {1 - effect.k}">{effect.action === 'perfect' ? t('Perfect!') : t('Good!')}</span>
				<span class="lm-play__say lm-jam__points" style="left: {xs[effect.lane]}px; top: {392 - effect.age / 25}px; opacity: {1 - effect.k}">+{effect.points}</span>
			{/if}
		{/each}

		<!-- The time left, the score, the multiplier and the missed fruits. -->
		<span class="lm-play__bar"><span style="width: {(left / GAME_MS) * 100}%"></span></span>
		<strong class="lm-play__score is-left">{t('Score')} : {score}</strong>
		<strong class={['lm-play__score', 'is-left', 'lm-jam__times', times > 1 && 'is-up']}>x{times}</strong>
		<strong class={['lm-play__score', 'lm-jam__misses', misses >= MOST_MISSES - 3 && 'is-short']}>{t('Missed: :n/:max', { n: misses, max: MOST_MISSES })}</strong>

		{#if now < READY_MS}
			<span class="lm-jam__ready">{t('Get ready...')}</span>
		{:else if now < START_MS}
			<span class="lm-game__count">{Math.ceil((START_MS - now) / 1000)}</span>
		{/if}
		{#if now < START_MS + 5000}<span class="lm-game__help" style="font-size: {13 * helpScale}px; width: {Math.min(880, 500 * helpScale)}px">{touch ? t('Tap the bongos when the fruits land on them. Perfect hits raise your multiplier! Do not miss too many fruits.') : t('Hit the bongos when the fruits land on them (keys or click). Perfect hits raise your multiplier! Do not miss too many fruits.')}</span>{/if}
		{#each [1, 2] as phase (phase)}
			{const since = $derived(now - START_MS - JUNGLEJAM.phasesMs[phase - 1])}
			{#if since >= 0 && since < 2000}<span class="lm-jam__ready is-more" style="opacity: {1 - since / 2000}">{t('One more bongo!')}</span>{/if}
		{/each}
	</div>
</div>
