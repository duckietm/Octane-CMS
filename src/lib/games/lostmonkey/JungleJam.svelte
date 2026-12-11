<script lang="ts">
	import { onMount } from 'svelte';
	import PATTERNS from './junglejam.json';
	import type { Translate } from '#lib/i18n.ts';
	import type { LostMonkeySheet } from './sheet';

	/**
	 * Jungle Jam, one of Lost Monkey's games (ported from the hotel client's JungleJamGame): the balls fall on four
	 * drums following the game's own beats (a drum, drums together, or a rest), faster and faster. Hit a drum (D F J K,
	 * 1 2 3 4, the arrows, or a click) when its ball lands on it; ten good hits in a row double the points, then three,
	 * then four times. One minute.
	 */
	let { sheet, assets, zoom, t, onend }: { sheet: LostMonkeySheet; assets: string; zoom: number; t: Translate; onend: (score: number) => void } = $props();

	const W = 960;
	const H = 640;
	const LANES = [210, 390, 570, 750];
	const HEAD_Y = 470;
	const GAME_MS = 60_000;
	const START_MS = 2500;
	const PERFECT_MS = 90;
	const GOOD_MS = 190;
	const KEYS: Record<string, number> = { d: 0, f: 1, j: 2, k: 3, '1': 0, '2': 1, '3': 2, '4': 3, arrowleft: 0, arrowdown: 1, arrowup: 2, arrowright: 3 };

	interface Ball {
		lane: number;
		at: number;
		hit: boolean;
		missed: boolean;
	}

	/** The beats of a game: the patterns one after the other, the tempo rising from 95 to 160 beats a minute. */
	const schedule = (): Ball[] => {
		const patterns = PATTERNS as string[][];
		const balls: Ball[] = [];
		let time = START_MS;
		let index = 0;

		while (time < GAME_MS + START_MS - 1500) {
			const progress = (time - START_MS) / GAME_MS;
			const pattern = patterns[Math.min(patterns.length - 1, Math.floor(progress * patterns.length * 0.6) + (index % 4))] ?? ['1', '2', '3', '4'];
			const beat = 60_000 / (95 + 65 * progress);

			for (const step of pattern) {
				for (const lane of step) if (lane !== '0') balls.push({ lane: Number(lane) - 1, at: time, hit: false, missed: false });
				time += beat;
			}
			index++;
		}

		return balls;
	};

	// The game itself, out of Svelte's reach; what is drawn is worked out from it every frame (now).
	const game = { start: performance.now(), balls: schedule(), score: 0, streak: 0, splashes: [] as { lane: number; at: number; good: boolean }[], ended: false };
	let now = $state(0);

	const multiplier = () => Math.min(4, 1 + Math.floor(game.streak / 10));

	const hit = (lane: number) => {
		const at = performance.now() - game.start;
		let best: Ball | null = null;

		for (const ball of game.balls) {
			if (ball.lane !== lane || ball.hit || ball.missed) continue;
			if (Math.abs(ball.at - at) <= GOOD_MS && (!best || Math.abs(ball.at - at) < Math.abs(best.at - at))) best = ball;
		}

		if (best) {
			best.hit = true;
			game.streak++;
			game.score += (Math.abs(best.at - at) <= PERFECT_MS ? 100 : 50) * multiplier();
			game.splashes.push({ lane, at, good: true });
		} else {
			game.streak = 0;
			game.splashes.push({ lane, at, good: false });
		}
	};

	/** The game stops now (the page's Stop button): the score so far counts. */
	export const finish = () => {
		if (game.ended) return;
		game.ended = true;
		onend(game.score);
	};

	onMount(() => {
		let frame = 0;
		const loop = () => {
			const at = performance.now() - game.start;

			for (const ball of game.balls) {
				if (!ball.hit && !ball.missed && at - ball.at > GOOD_MS) {
					ball.missed = true;
					game.streak = 0;
				}
			}
			game.splashes = game.splashes.filter((splash) => at - splash.at < 350);

			if (at >= GAME_MS + START_MS && !game.ended) {
				game.ended = true;
				onend(game.score);
				return;
			}

			now = at;
			frame = requestAnimationFrame(loop);
		};
		const key = (event: KeyboardEvent) => {
			const lane = KEYS[event.key.toLowerCase()];
			if (lane === undefined || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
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

	const fall = $derived(Math.max(900, 1700 - ((now - START_MS) / GAME_MS) * 700));
	const left = $derived(Math.max(0, Math.ceil((GAME_MS + START_MS - now) / 1000)));
	const shown = $derived(
		game.balls
			.map((ball, index) => ({ ball, index, progress: 1 - (ball.at - now) / fall }))
			.filter(({ ball, progress }) => !ball.hit && progress >= 0 && progress <= 1.25)
	);
	const misses = $derived(LANES.map((_, lane) => now >= 0 && game.splashes.some((splash) => splash.lane === lane && !splash.good)));
	const splashes = $derived(now >= 0 ? game.splashes.filter((splash) => splash.good) : []);
	const score = $derived(now >= 0 ? game.score : 0);
	const times = $derived(now >= 0 ? multiplier() : 1);
</script>

<div class="lm-game" style="width: {W * zoom}px; height: {H * zoom}px">
	<div class="lm-game__inner" style="width: {W}px; height: {H}px; transform: scale({zoom}); background-image: url('{assets}/lm-jungle.png')">
		<span class="lm-sprite" style={sheet.piece('title_junglejam', W / 2, 70, 0.9)}></span>
		<div class="lm-game__score">
			<span>{t('Score')}</span><strong>{score}</strong>
			<span>{t('Time')}</span><strong>{now < START_MS ? 60 : left} s</strong>
		</div>
		{#if times > 1}<span class="lm-game__multiplier">{times}x</span>{/if}
		{#each LANES as x, lane (lane)}
			<div class={['lm-jam__lane', misses[lane] && 'is-miss']} style="left: {x - 58}px"></div>
		{/each}
		{#each shown as { ball, index, progress } (index)}
			<span class={['lm-sprite', ball.missed && 'is-missed']} style={sheet.piece('jj_ball', LANES[ball.lane], HEAD_Y * progress, 1.1, 'centre')}></span>
		{/each}
		{#each LANES as x, lane (lane)}
			<button type="button" class="lm-sprite lm-jam__drum" style={sheet.piece('jj_drum', x, H - 6)} aria-label={['D', 'F', 'J', 'K'][lane]} onpointerdown={(event) => (event.preventDefault(), hit(lane))}></button>
		{/each}
		{#each splashes as splash, index (index)}
			<span class="lm-sprite" style={sheet.piece('jj_splash', LANES[splash.lane], HEAD_Y, 1, 'centre')}></span>
		{/each}
		<div class="lm-jam__keys">
			{#each ['D', 'F', 'J', 'K'] as key, lane (key)}<span style="left: {LANES[lane]}px">{key}</span>{/each}
		</div>
		{#if now < START_MS}<span class="lm-game__count">{Math.ceil((START_MS - now) / 1000)}</span>{/if}
		<span class="lm-game__help">{t('Hit the drums (D F J K, or click them) when the balls land on them!')}</span>
	</div>
</div>
