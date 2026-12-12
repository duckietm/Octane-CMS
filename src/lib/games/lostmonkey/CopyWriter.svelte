<script lang="ts">
	import { onMount } from 'svelte';
	import type { Translate } from '#lib/i18n.ts';
	import { COPYWRITER, CopyWriterGame, type CopyWriterEffect } from './rules';
	import { MoveLog, seededRandom, type IslandPlay } from './replay';
	import type { LostMonkeySheet } from './sheet';

	/**
	 * Copy Writer, one of Lost Monkey's games: a row of letters on the paper, typed in order on the typewriter's keys
	 * (the keyboard, or a click on the keys). A row typed gives its points (more for a series of good rows) and time
	 * back; a mistake costs time, ends the series and brings a new row. There is no count down: the clock runs as the
	 * game opens, the hint under the paper shows for its first seconds. The game ends when the clock runs out.
	 */
	let { sheet, assets, zoom, t, seed, onend }: { sheet: LostMonkeySheet; assets: string; zoom: number; t: Translate; seed: number; onend: (score: number, played: IslandPlay) => void } = $props();

	const W = 960;
	const H = 640;
	/** The paper (the picture is as big as in the game this one copies; on the stage it is this much smaller). */
	const S = 0.8458;
	const PAPER = { x: 177, y: 73, w: 716, h: 181 };
	/** The middle of the row of letters, and the space a letter takes. */
	const ROW = { x: 480, y: 148, step: 68 };
	/** The keys' middles. */
	const KEYS_X: Record<string, number> = { X: 355, Y: 480, Z: 603, A: 230, B: 728 };
	const KEYS_Y = 518;
	/** Each letter's colour on the paper, the colour of its key. */
	const INK: Record<string, string> = { X: '#1f7590', Y: '#d0481a', Z: '#d49b12', A: '#3c9a1c', B: '#c0306a' };
	const { startMs: START_MS, hintMs: HINT_MS, clockMs: CLOCK_MS, letters: LETTERS } = COPYWRITER;
	const EFFECT_MS = 900;

	// The seed is the game's for all of it (a new game is a new page).
	// svelte-ignore state_referenced_locally
	const game = new CopyWriterGame(seededRandom(seed));
	const start = performance.now();
	/** Every key that did something, for the server to play the game again (its time in whole ms, never before the last frame's). */
	const log = new MoveLog();
	const moment = () => Math.ceil(performance.now() - start);
	let effects: CopyWriterEffect[] = [];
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

	const press = (letter: string) => {
		const at = moment();
		const effect = game.press(letter, at);
		log.add(at, LETTERS.indexOf(letter), effect);
		if (effect) effects = [...effects, effect];
	};

	onMount(() => {
		let frame = 0;
		const loop = () => {
			const at = performance.now() - start;
			game.advance(at);
			effects = effects.filter((effect) => at - effect.at < EFFECT_MS);
			now = at;

			// The last effects are seen out before the result.
			if (game.ended && !effects.length) return end();
			frame = requestAnimationFrame(loop);
		};
		const key = (event: KeyboardEvent) => {
			const target = event.target as HTMLElement | null;
			const letter = event.key.toUpperCase();
			if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || letter.length !== 1 || !LETTERS.includes(letter)) return;
			if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
			event.preventDefault();
			event.stopPropagation();
			press(letter);
		};

		frame = requestAnimationFrame(loop);
		window.addEventListener('keydown', key, true);
		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener('keydown', key, true);
		};
	});

	// Fresh objects every frame: the same object again would not be drawn again where it is now.
	const shown = $derived(now >= 0 ? effects.map((effect) => ({ ...effect, age: now - effect.at, k: Math.min(1, (now - effect.at) / EFFECT_MS) })) : []);
	const row = $derived(now >= 0 ? game.row.split('').map((letter, index) => ({ letter, index, done: index < game.typed, next: index === game.typed })) : []);
	const score = $derived(now >= 0 ? game.score : 0);
	const left = $derived(now >= 0 ? game.left : CLOCK_MS);
	const series = $derived(now >= 0 ? game.series : 0);
	/** The key last pressed goes down a moment. */
	const down = $derived(shown.find((effect) => effect.age < 140)?.letter ?? '');
	/** A mistake shakes the paper. */
	const miss = $derived(shown.find((effect) => effect.action === 'miss'));
	const shake = $derived(miss && miss.age < 300 ? Math.round(Math.sin(miss.age / 22) * 8 * (1 - miss.age / 300)) : 0);

	const letterX = (index: number, length: number) => ROW.x + (index - (length - 1) / 2) * ROW.step;
</script>

<div class="lm-game is-copywriter" role="application" aria-label="Copy Writer" style="width: {W * zoom}px; height: {H * zoom}px">
	<div class="lm-game__inner lm-cw" style="width: {W}px; height: {H}px; transform: scale({zoom}); background-image: url('{assets}/lm-copywriter-bg.png')">
		<!-- The time left and the score. -->
		<span class="lm-play__bar"><span style="width: {Math.min(100, (left / CLOCK_MS) * 100)}%"></span></span>
		<strong class="lm-play__score is-left">{t('Score')} : {score}</strong>
		<strong class={['lm-play__time', 'lm-cw__time', left < 10_000 && 'is-short']}>{Math.ceil(left / 1000)} s</strong>

		<!-- The paper and its row. -->
		<div class="lm-cw__paper" style="left: {PAPER.x + shake}px; top: {PAPER.y}px; width: {PAPER.w * S}px; height: {PAPER.h * S}px; background-image: url('{assets}/lm-copywriter-paper.png')">
			{#each row as each (each.index)}
				<span class={['lm-cw__letter', each.done && 'is-done', each.next && 'is-next']} style="left: {letterX(each.index, row.length) - PAPER.x}px; top: {ROW.y - PAPER.y}px; --ink: {INK[each.letter]}">{each.letter}</span>
			{/each}
		</div>
		{#if now < START_MS + HINT_MS}<span class="lm-cw__hint">{t('Type the letters in order (keyboard or mouse)')}</span>{/if}
		{#if series >= 2}<span class="lm-cw__series">{t('Series x:n', { n: series })}</span>{/if}

		<!-- The typewriter's keys. -->
		{#each LETTERS.split('') as letter (letter)}
			<button
				type="button"
				class="lm-cw__key"
				style="{sheet.coin(letter, down === letter ? 0 : 2)}; left: {KEYS_X[letter]}px; top: {KEYS_Y}px"
				aria-label={letter}
				onpointerdown={(event) => (event.preventDefault(), press(letter))}
			></button>
		{/each}

		<!-- What happened. -->
		{#each shown as effect (effect.id)}
			{#if effect.action === 'row'}
				<span class="lm-play__say is-points" style="left: {ROW.x}px; top: {ROW.y - 6 - effect.age / 14}px; opacity: {1 - effect.k}">+{effect.points}</span>
			{:else if effect.action === 'miss'}
				<span class="lm-play__say is-bad lm-cw__miss" style="left: {ROW.x}px; top: {ROW.y + 4 - effect.age / 30}px; opacity: {1 - effect.k}">{t('Mistake! −1.5 s')}</span>
			{/if}
		{/each}

	</div>
</div>
