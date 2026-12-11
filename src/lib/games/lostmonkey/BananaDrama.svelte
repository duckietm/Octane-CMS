<script lang="ts">
	import { onMount } from 'svelte';
	import type { Translate } from '#lib/i18n.ts';
	import { BANANADRAMA, BananaDramaGame, type BananaDramaEffect, type BananaDramaKind } from './rules';
	import type { LostMonkeySheet } from './sheet';

	/**
	 * Banana Drama, one of Lost Monkey's games: things show up on a field of nine and go again. Click the good bananas
	 * (a bunch is three) to fill your crate, twelve to a crate; hourglasses give time. Rotten bananas cost points, a bomb
	 * empties the crate being filled and a snake takes time. The game ends when the clock runs out.
	 */
	let { sheet, assets, zoom, t, colour = 0, onend }: { sheet: LostMonkeySheet; assets: string; zoom: number; t: Translate; colour?: number; onend: (score: number) => void } = $props();

	const W = 960;
	const H = 640;
	/** The field: three by three cells, from its top left corner. */
	const FIELD = { x: 250, y: 110, cell: 150, gap: 5 };
	const { startMs: START_MS, clockMs: CLOCK_MS, crate: CRATE } = BANANADRAMA;
	const HELP_MS = START_MS + 5000;
	/** Q W E, A S D, Z X C, or the number pad (7 8 9 on top), for the nine cells. */
	const KEYS: Record<string, number> = { q: 0, w: 1, e: 2, a: 3, s: 4, d: 5, z: 6, x: 7, c: 8, '7': 0, '8': 1, '9': 2, '4': 3, '5': 4, '6': 5, '1': 6, '2': 7, '3': 8 };
	const LABELS = ['Q', 'W', 'E', 'A', 'S', 'D', 'Z', 'X', 'C'];
	const PIECES: Record<BananaDramaKind, { name: string; scale: number }> = {
		banana: { name: 'bd_banana', scale: 1.7 },
		bunch: { name: 'bananas', scale: 1.9 },
		rotten: { name: 'bd_rotten', scale: 1.7 },
		bomb: { name: 'bd_bomb2', scale: 1.8 },
		snake: { name: 'bd_snake', scale: 1.9 },
		hourglass: { name: 'bd_hourglass', scale: 1.8 }
	};

	const game = new BananaDramaGame();
	const start = performance.now();
	let effects: BananaDramaEffect[] = [];
	let now = $state(0);
	let finished = false;

	const end = () => {
		if (finished) return;
		finished = true;
		onend(game.score);
	};

	/** The game stops now (the page's Stop button): the score so far counts. */
	export const finish = () => {
		game.ended = true;
		end();
	};

	const pick = (cell: number) => {
		const effect = game.pick(cell, performance.now() - start);
		if (effect) effects = [...effects, effect];
	};

	onMount(() => {
		let frame = 0;
		const loop = () => {
			const at = performance.now() - start;
			game.advance(at);
			effects = effects.filter((effect) => at - effect.at < 900);
			now = at;

			// The last effects are seen out before the result.
			if (game.ended && !effects.length) return end();
			frame = requestAnimationFrame(loop);
		};
		const key = (event: KeyboardEvent) => {
			const cell = KEYS[event.key.toLowerCase()];
			if (cell === undefined || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
			event.preventDefault();
			event.stopPropagation();
			pick(cell);
		};

		frame = requestAnimationFrame(loop);
		window.addEventListener('keydown', key, true);
		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener('keydown', key, true);
		};
	});

	const cellX = (cell: number) => FIELD.x + (cell % 3) * (FIELD.cell + FIELD.gap);
	const cellY = (cell: number) => FIELD.y + Math.floor(cell / 3) * (FIELD.cell + FIELD.gap);

	// Fresh objects every frame: the same object again would not be drawn again where it is now.
	const things = $derived(
		now >= 0
			? game.cells.flatMap((thing, cell) => (thing && thing.from <= game.played ? [{ id: thing.id, cell, kind: thing.kind, grow: Math.min(1, (game.played - thing.from) / 140), leaving: thing.until - game.played < 450 }] : []))
			: []
	);
	const shown = $derived(now >= 0 ? effects.map((effect) => ({ ...effect, age: now - effect.at })) : []);
	const score = $derived(now >= 0 ? game.score : 0);
	const left = $derived(now >= 0 ? game.left : CLOCK_MS);
	const crate = $derived(now >= 0 ? game.crate : 0);
	const crates = $derived(now >= 0 ? game.crates : 0);

	const say = (effect: BananaDramaEffect) =>
		effect.kind === 'bomb' ? t('Boom!') : effect.timeMs ? `${effect.timeMs > 0 ? '+' : '−'}${Math.abs(effect.timeMs) / 1000} s` : effect.points >= 0 ? `+${effect.points}` : `−${-effect.points}`;
</script>

<div class="lm-game is-drama" role="application" aria-label="Banana Drama" style="width: {W * zoom}px; height: {H * zoom}px">
	<div class="lm-game__inner" style="width: {W}px; height: {H}px; transform: scale({zoom}); background-image: url('{assets}/lm-jungle.png')">
		<span class="lm-sprite" style={sheet.piece('title_bananadrama', W / 2, 78, 0.85)}></span>

		<!-- The crate being filled (twelve bananas), the crates full, and the monkey filling them. -->
		<div class="lm-drama__crate" aria-label={t('Crate: :n / :max bananas', { n: crate, max: CRATE })}>
			{#each Array.from({ length: CRATE }, (_, slot) => slot) as slot (slot)}
				<span class="lm-drama__slot">{#if slot < crate}<span class="lm-sprite" style={sheet.piece('bd_banana', 0, 0, 1, 'none')}></span>{/if}</span>
			{/each}
		</div>
		<span class="lm-sprite" style={sheet.piece('crates', 78, 628, 0.9)}></span>
		<span class="lm-drama__crates">× {crates}</span>
		<span class="lm-monkey-picture lm-drama__monkey" style={sheet.monkey(colour, false, 0.62)}></span>

		<!-- The field. -->
		<div class="lm-drama__field" style="left: {FIELD.x - 10}px; top: {FIELD.y - 10}px; width: {3 * FIELD.cell + 2 * FIELD.gap + 20}px; height: {3 * FIELD.cell + 2 * FIELD.gap + 20}px"></div>
		{#each LABELS as label, cell (label)}
			<button type="button" class="lm-drama__cell" style="left: {cellX(cell)}px; top: {cellY(cell)}px; width: {FIELD.cell}px; height: {FIELD.cell}px" aria-label={label} onpointerdown={(event) => (event.preventDefault(), pick(cell))}>
				<span class="lm-drama__key">{label}</span>
			</button>
		{/each}
		{#each things as thing (thing.id)}
			<span
				class={['lm-sprite', 'lm-drama__thing', thing.leaving && 'is-leaving']}
				style="{sheet.piece(PIECES[thing.kind].name, cellX(thing.cell) + FIELD.cell / 2, cellY(thing.cell) + FIELD.cell / 2, PIECES[thing.kind].scale, 'centre')}; scale: {0.4 + 0.6 * thing.grow}"
			></span>
		{/each}
		{#each shown as effect (effect.id)}
			{#if effect.kind === 'bomb'}
				<span class="lm-sprite" style={sheet.piece(`bd_boom${Math.min(7, Math.floor(effect.age / 80))}`, cellX(effect.cell) + FIELD.cell / 2, cellY(effect.cell) + FIELD.cell - 6, 1.2)}></span>
			{/if}
			{#if effect.kind === 'snake'}<span class="lm-drama__bite" style="left: {cellX(effect.cell)}px; top: {cellY(effect.cell)}px; width: {FIELD.cell}px; height: {FIELD.cell}px"></span>{/if}
			<span class={['lm-drama__say', (effect.points < 0 || effect.timeMs < 0 || effect.kind === 'bomb') && 'is-bad']} style="left: {cellX(effect.cell) + FIELD.cell / 2}px; top: {cellY(effect.cell) + 30 - effect.age / 18}px; opacity: {Math.max(0, 1 - effect.age / 900)}">{say(effect)}</span>
			{#if effect.crate}<span class="lm-drama__say is-crate" style="top: {420 - effect.age / 18}px; opacity: {Math.max(0, 1 - effect.age / 900)}">{t('Crate full! +:n', { n: BANANADRAMA.crateBonus })}</span>{/if}
		{/each}

		<!-- The clock and the score. -->
		<div class="lm-drama__side">
			<span class="lm-sprite" style={sheet.piece('bd_hourglass', 0, 0, 1.5, 'none')}></span>
			<strong class={['lm-drama__time', left < 10_000 && 'is-short']}>{Math.ceil(left / 1000)} s</strong>
			<span class="lm-drama__bar"><span style="height: {Math.min(100, (left / CLOCK_MS) * 100)}%"></span></span>
			<span class="lm-drama__label">{t('Score')}</span>
			<strong class="lm-drama__score">{score}</strong>
		</div>

		{#if now < START_MS}<span class="lm-game__count">{Math.ceil((START_MS - now) / 1000)}</span>{/if}
		{#if now < HELP_MS}<span class="lm-game__help lm-drama__help">{t('Click the good bananas (or Q W E, A S D, Z X C) to fill your crate. Hourglasses give time; keep off rotten bananas, bombs and snakes!')}</span>{/if}
	</div>
</div>
