<script lang="ts">
	import { onMount } from 'svelte';
	import type { Translate } from '#lib/i18n.ts';
	import { BANANADRAMA, BananaDramaGame, bananaDramaDanger, type BananaDramaEffect, type BananaDramaKind } from './rules';
	import { DRAMA_PACK, DRAMA_PICK, DRAMA_SWIPE, MoveLog, seededRandom, type IslandPlay } from './replay';
	import type { LostMonkeySheet } from './sheet';

	/**
	 * Banana Drama, one of Lost Monkey's games, on a tree stump with nine spots. Click the bananas and the hourglasses
	 * into the crate, then click the crate (or Space) to pack it: five things give the most points, and a full crate
	 * gives time. Swipe the snakes and the bombs away (move over them) without clicking them: a bomb blows up (time
	 * lost), a snake bites (it takes the last thing from the crate). The game ends when the clock runs out.
	 */
	let { sheet, assets, zoom, t, seed, onend }: { sheet: LostMonkeySheet; assets: string; zoom: number; t: Translate; seed: number; onend: (score: number, played: IslandPlay) => void } = $props();

	const W = 960;
	const H = 640;
	/** The pictures are as big as in the game this one copies; on the stage they are this much smaller. */
	const S = 0.845;
	/** The nine spots on the stump, and the part of the stump each takes clicks for. */
	const SPOT_X = [300, 480, 659];
	const SPOT_Y = [287, 414, 541];
	const REACH = { x: 86, up: 112, down: 36 };
	/** The crate (its middle), its five dots and its label; the clock under the hourglass. */
	const CRATE = { x: 835, y: 368, dots: 464, label: 502 };
	const CLOCK = { x: 87, y: 456 };
	const { startMs: START_MS, hintMs: HINT_MS, clockMs: CLOCK_MS, crate: CRATE_SIZE } = BANANADRAMA;
	/** Q W E, A S D, Z X C, or the number pad (7 8 9 on top), for the nine spots; with Shift, a swipe. */
	const KEYS: Record<string, number> = { q: 0, w: 1, e: 2, a: 3, s: 4, d: 5, z: 6, x: 7, c: 8, '7': 0, '8': 1, '9': 2, '4': 3, '5': 4, '6': 5, '1': 6, '2': 7, '3': 8 };
	const LABELS = ['Q', 'W', 'E', 'A', 'S', 'D', 'Z', 'X', 'C'];
	/** Each thing's picture, and where its bottom is from the middle of its spot (in the picture's pixels). */
	const PIECES: Record<BananaDramaKind, { name: string; foot: number }> = {
		banana: { name: 'bd_banana', foot: -9 },
		bunch: { name: 'bd_bunch', foot: -1 },
		green: { name: 'bd_green', foot: 0 },
		rotten: { name: 'bd_rotten', foot: -9 },
		hourglass: { name: 'bd_hourglass', foot: -4 },
		bomb: { name: 'bd_bomb', foot: 27 },
		snake: { name: 'bd_snake', foot: -4 }
	};
	/** The colour of a thing's dot under the crate. */
	const DOTS: Record<BananaDramaKind, string> = { banana: '#f5d21c', bunch: '#f0b81a', green: '#8fd12c', rotten: '#7a5a1c', hourglass: '#bfeff0', bomb: '#333', snake: '#c8501c' };
	const EFFECT_MS = 1100;

	// The seed is the game's for all of it (a new game is a new page).
	// svelte-ignore state_referenced_locally
	const game = new BananaDramaGame(seededRandom(seed));
	const start = performance.now();
	/** Every move that did something, for the server to play the game again (its time in whole ms, never before the last frame's). */
	const log = new MoveLog();
	const moment = () => Math.ceil(performance.now() - start);
	let inner: HTMLDivElement;
	let effects: BananaDramaEffect[] = [];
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

	const show = (effect: BananaDramaEffect | null) => {
		if (effect) effects = [...effects, effect];
	};
	const moveTo = (code: number, play: (at: number) => BananaDramaEffect | null) => {
		const at = moment();
		const effect = play(at);
		log.add(at, code, effect);
		show(effect);
	};
	const pick = (cell: number) => moveTo(DRAMA_PICK + cell, (at) => game.pick(cell, at));
	const swipe = (cell: number) => moveTo(DRAMA_SWIPE + cell, (at) => game.swipe(cell, at));
	const pack = () => moveTo(DRAMA_PACK, (at) => game.pack(at));

	/** The spot under a point of the stage, or -1. */
	const spotAt = (x: number, y: number) => {
		for (let cell = 0; cell < 9; cell++) {
			const dx = x - SPOT_X[cell % 3];
			const dy = y - SPOT_Y[Math.floor(cell / 3)];
			if (Math.abs(dx) <= REACH.x && dy >= -REACH.up && dy <= REACH.down) return cell;
		}
		return -1;
	};
	const onCrate = (x: number, y: number) => Math.abs(x - CRATE.x) <= 80 && y >= CRATE.y - 80 && y <= CRATE.label + 18;
	const stageAt = (event: PointerEvent) => {
		const box = inner.getBoundingClientRect();
		return [((event.clientX - box.left) / box.width) * W, ((event.clientY - box.top) / box.height) * H];
	};

	const down = (event: PointerEvent) => {
		event.preventDefault();
		const [x, y] = stageAt(event);
		if (onCrate(x, y)) return pack();
		const cell = spotAt(x, y);
		if (cell >= 0) pick(cell);
	};
	// Every move over a spot swipes it (a touch's moves too, with the finger down).
	const move = (event: PointerEvent) => {
		const [x, y] = stageAt(event);
		const cell = spotAt(x, y);
		if (cell >= 0) swipe(cell);
	};

	onMount(() => {
		let frame = 0;
		const loop = () => {
			const at = performance.now() - start;
			const happened = game.advance(at);
			if (happened.length) effects = [...effects, ...happened];
			effects = effects.filter((effect) => at - effect.at < EFFECT_MS);
			now = at;

			// The last effects are seen out before the result.
			if (game.ended && !effects.length) return end();
			frame = requestAnimationFrame(loop);
		};
		const key = (event: KeyboardEvent) => {
			if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
			if (event.key === ' ' || event.key === 'Enter') {
				event.preventDefault();
				event.stopPropagation();
				return pack();
			}
			// (With Shift, a number pad key gives no number: its code still says which one.)
			const cell = KEYS[event.key.toLowerCase()] ?? KEYS[event.code.startsWith('Numpad') ? event.code.slice(6) : ''];
			if (cell === undefined) return;
			event.preventDefault();
			event.stopPropagation();
			if (event.shiftKey) swipe(cell);
			else pick(cell);
		};

		frame = requestAnimationFrame(loop);
		window.addEventListener('keydown', key, true);
		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener('keydown', key, true);
		};
	});

	const spotX = (cell: number) => SPOT_X[cell % 3];
	const spotY = (cell: number) => SPOT_Y[Math.floor(cell / 3)];
	const ease = (k: number) => 1 - (1 - k) * (1 - k);

	// Fresh objects every frame: the same object again would not be drawn again where it is now.
	const things = $derived(
		now >= 0
			? game.cells.flatMap((thing, cell) => {
					if (!thing || thing.from > game.played) return [];
					const left = thing.until - game.played;
					const danger = bananaDramaDanger(thing.kind);
					// A bomb's fuse sparks; in its last moments a bomb or a snake shakes, anything else blinks.
					const name = thing.kind === 'bomb' && Math.floor(game.played / 110) % 2 ? 'bd_bomb_lit' : PIECES[thing.kind].name;
					return [{ id: thing.id, cell, kind: thing.kind, name, grow: Math.min(1, (game.played - thing.from) / 140), shake: danger && left < 700, blink: !danger && left < 450 }];
				})
			: []
	);
	const shown = $derived(now >= 0 ? effects.map((effect) => ({ ...effect, age: now - effect.at, k: Math.min(1, (now - effect.at) / EFFECT_MS) })) : []);
	const score = $derived(now >= 0 ? game.score : 0);
	const left = $derived(now >= 0 ? game.left : CLOCK_MS);
	const crate = $derived(now >= 0 ? [...game.crate] : []);
	/** The latest click on a fruit with the crate full, for its message. */
	const full = $derived(shown.some((effect) => effect.action === 'full'));
	const label = $derived(full ? t('Crate full: pack it!') : crate.length >= CRATE_SIZE ? t('Click to pack!') : crate.length ? t('Pack') : '');

	const seconds = (ms: number) => `${ms > 0 ? '+' : '−'}${Math.abs(ms) / 1000} s`;
</script>

<div class="lm-game is-drama" role="application" aria-label="Banana Drama" style="width: {W * zoom}px; height: {H * zoom}px" onpointerdown={down} onpointermove={move}>
	<div class="lm-game__inner lm-drama" bind:this={inner} style="width: {W}px; height: {H}px; transform: scale({zoom}); background-image: url('{assets}/lm-drama-bg.png')">
		<!-- The time left, on the bar and under the hourglass, and the score. -->
		<span class="lm-play__bar"><span style="width: {Math.min(100, (left / CLOCK_MS) * 100)}%"></span></span>
		<strong class={['lm-play__time', left < 10_000 && 'is-short']} style="left: {CLOCK.x}px; top: {CLOCK.y}px">{Math.ceil(left / 1000)} s</strong>
		<strong class="lm-play__score">{t('Score')} : {score}</strong>

		<!-- The spots' keys, and the things on them. -->
		{#each LABELS as key, cell (key)}
			<span class="lm-drama__key" style="left: {spotX(cell) + 58}px; top: {spotY(cell) + 6}px">{key}</span>
		{/each}
		{#each things as thing (thing.id)}
			<span
				class={['lm-sprite', 'lm-drama__thing', thing.shake && 'is-shaking', thing.blink && 'is-leaving']}
				style="{sheet.drama(thing.name, spotX(thing.cell), spotY(thing.cell) + PIECES[thing.kind].foot * S, S)}; scale: {0.4 + 0.6 * thing.grow}"
			></span>
		{/each}

		<!-- The crate: what is in it (a dot a thing) and what clicking it does. -->
		<span class="lm-drama__dots" style="left: {CRATE.x}px; top: {CRATE.dots}px" aria-label={t('Crate: :n / :max', { n: crate.length, max: CRATE_SIZE })}>
			{#each Array.from({ length: CRATE_SIZE }, (_, slot) => slot) as slot (slot)}
				<span style={slot < crate.length ? `background: ${DOTS[crate[slot]]}` : ''}></span>
			{/each}
		</span>
		{#if label}<span class={['lm-drama__label', crate.length >= CRATE_SIZE && 'is-full']} style="left: {CRATE.x}px; top: {CRATE.label}px">{label}</span>{/if}

		<!-- What happened. -->
		{#each shown as effect (effect.id)}
			{#if effect.action === 'pick'}
				{const k = $derived(Math.min(1, effect.age / 380))}
				{#if k < 1}
					<span
						class="lm-sprite lm-drama__thing"
						style={sheet.drama(PIECES[effect.kind].name, spotX(effect.cell) + (CRATE.x - spotX(effect.cell)) * k, spotY(effect.cell) + (CRATE.y - 10 - spotY(effect.cell)) * k - 150 * Math.sin(Math.PI * k), S * (1 - 0.55 * k))}
					></span>
				{/if}
			{:else if effect.action === 'swipe'}
				<span
					class="lm-sprite lm-drama__thing"
					style="{sheet.drama(PIECES[effect.kind].name, spotX(effect.cell) + 140 * ease(Math.min(1, effect.age / 300)), spotY(effect.cell) + PIECES[effect.kind].foot * S - 40 * ease(Math.min(1, effect.age / 300)), S)}; opacity: {Math.max(0, 1 - effect.age / 300)}; rotate: {effect.age / 2}deg"
				></span>
			{:else if effect.action === 'boom'}
				<span class="lm-sprite" style={sheet.piece(`bd_boom${Math.min(7, Math.floor(effect.age / 70))}`, spotX(effect.cell), spotY(effect.cell) + 30, 1.6)}></span>
				<span class="lm-play__say is-bad" style="left: {spotX(effect.cell)}px; top: {spotY(effect.cell) - 150 - effect.age / 20}px; opacity: {1 - effect.k}">{seconds(effect.timeMs)}</span>
			{:else if effect.action === 'bite'}
				<span class="lm-sprite lm-drama__thing" style="{sheet.drama('bd_snake', spotX(effect.cell), spotY(effect.cell) + PIECES.snake.foot * S, S)}; opacity: {0.9 * (1 - effect.k)}"></span>
				<span class="lm-play__say is-bite" style="left: {spotX(effect.cell)}px; top: {spotY(effect.cell) - 120 - effect.age / 25}px; opacity: {1 - effect.k}">{t('Snap!')}</span>
			{:else if effect.action === 'pack'}
				<span class="lm-play__say is-times" style="left: {CRATE.x}px; top: {CRATE.y - 120 - effect.age / 30}px; opacity: {1 - effect.k}">x{effect.multiplier}</span>
				<span class="lm-play__say" style="left: {CRATE.x}px; top: {CRATE.y - 80 - effect.age / 15}px; opacity: {1 - effect.k}">+{effect.points}</span>
				{#if effect.timeMs}<span class="lm-play__say is-time" style="left: {CLOCK.x}px; top: {CLOCK.y - 40 - effect.age / 20}px; opacity: {1 - effect.k}">{seconds(effect.timeMs)}</span>{/if}
			{/if}
		{/each}

		{#if now < START_MS + HINT_MS}<span class="lm-drama__hint">{t('Click the bananas, swipe over the snakes!')}</span>{/if}
	</div>
</div>
