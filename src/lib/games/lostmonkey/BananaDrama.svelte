<script lang="ts">
	import { onMount } from 'svelte';
	import type { Translate } from '#lib/i18n.ts';
	import { BANANADRAMA, bananaDramaGap, bananaDramaPoints } from './rules';
	import type { LostMonkeySheet } from './sheet';

	/**
	 * Banana Drama, one of Lost Monkey's games (ported from the hotel client's BananaDramaGame): bananas and bombs fall
	 * from the palms; catch the bananas in the crate (the mouse, a finger, or the arrows) and keep away from the bombs.
	 * A bomb in the crate blows up (three lives). Each banana caught in a row is worth more; it falls faster and faster
	 * for a minute and a quarter.
	 */
	let { sheet, assets, zoom, t, onend }: { sheet: LostMonkeySheet; assets: string; zoom: number; t: Translate; onend: (score: number) => void } = $props();

	const W = 960;
	const H = 640;
	const CRATE_Y = 600;
	const CRATE_HALF = 46;
	const { gameMs: GAME_MS, startMs: START_MS, lives: LIVES } = BANANADRAMA;

	interface Item {
		id: number;
		x: number;
		y: number;
		speed: number;
		bomb: boolean;
		done: boolean;
	}

	const game = { start: performance.now(), last: performance.now(), next: START_MS, crate: W / 2, items: [] as Item[], ids: 0, score: 0, streak: 0, lives: LIVES, booms: [] as { x: number; at: number }[], held: new Set<string>(), ended: false };
	let now = $state(0);
	let stage: HTMLDivElement | undefined = $state();

	/** The game stops now (the page's Stop button): the score so far counts. */
	export const finish = () => {
		if (game.ended) return;
		game.ended = true;
		onend(game.score);
	};

	onMount(() => {
		let frame = 0;
		const loop = () => {
			const clock = performance.now();
			const at = clock - game.start;
			const dt = Math.min(0.05, (clock - game.last) / 1000);
			game.last = clock;

			if (game.held.has('ArrowLeft')) game.crate -= 700 * dt;
			if (game.held.has('ArrowRight')) game.crate += 700 * dt;
			game.crate = Math.max(60, Math.min(W - 60, game.crate));

			const progress = Math.max(0, (at - START_MS) / GAME_MS);

			if (at >= game.next && at < GAME_MS + START_MS && !game.ended) {
				game.items.push({ id: ++game.ids, x: 70 + Math.random() * (W - 140), y: -40, speed: 210 + 330 * progress + Math.random() * 60, bomb: Math.random() < 0.18 + 0.17 * progress, done: false });
				game.next = at + bananaDramaGap(progress, Math.random());
			}

			for (const item of game.items) {
				if (item.done) continue;
				item.y += item.speed * dt;

				if (item.y >= CRATE_Y - 70 && item.y <= CRATE_Y - 20 && Math.abs(item.x - game.crate) <= CRATE_HALF) {
					item.done = true;
					if (item.bomb) {
						game.lives--;
						game.streak = 0;
						game.booms.push({ x: game.crate, at });
					} else {
						game.streak++;
						game.score += bananaDramaPoints(game.streak);
					}
				} else if (item.y > H + 40) {
					item.done = true;
					if (!item.bomb) game.streak = 0;
				}
			}

			game.items = game.items.filter((item) => !item.done || item.y < H + 60);
			game.booms = game.booms.filter((boom) => at - boom.at < 640);

			if ((game.lives <= 0 || at >= GAME_MS + START_MS) && !game.ended) {
				game.ended = true;
				const score = game.score;
				setTimeout(() => onend(score), game.lives <= 0 ? 700 : 0);
			}

			now = at;
			if (!game.ended || game.booms.length) frame = requestAnimationFrame(loop);
		};
		const down = (event: KeyboardEvent) => {
			if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
			event.preventDefault();
			event.stopPropagation();
			game.held.add(event.key);
		};
		const up = (event: KeyboardEvent) => game.held.delete(event.key);

		frame = requestAnimationFrame(loop);
		window.addEventListener('keydown', down, true);
		window.addEventListener('keyup', up, true);
		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener('keydown', down, true);
			window.removeEventListener('keyup', up, true);
		};
	});

	const move = (event: PointerEvent) => {
		const box = stage?.getBoundingClientRect();
		if (box) game.crate = (event.clientX - box.left) / zoom;
	};

	const left = $derived(Math.max(0, Math.ceil((GAME_MS + START_MS - now) / 1000)));
	// Fresh objects every frame: the same object again would not be drawn again where it is now.
	const falling = $derived(now >= 0 ? game.items.filter((item) => !item.done).map(({ id, x, y, bomb }) => ({ id, x, y, bomb })) : []);
	const booms = $derived(now >= 0 ? [...game.booms] : []);
	const crate = $derived(now >= 0 ? game.crate : W / 2);
	const score = $derived(now >= 0 ? game.score : 0);
	const streak = $derived(now >= 0 ? game.streak : 0);
	const lives = $derived(now >= 0 ? game.lives : LIVES);
</script>

<div bind:this={stage} class="lm-game is-drama" role="application" aria-label="Banana Drama" style="width: {W * zoom}px; height: {H * zoom}px" onpointermove={move} onpointerdown={move}>
	<div class="lm-game__inner" style="width: {W}px; height: {H}px; transform: scale({zoom}); background-image: url('{assets}/lm-jungle.png')">
		<span class="lm-sprite" style={sheet.piece('title_bananadrama', W / 2, 70, 0.85)}></span>
		<div class="lm-game__score">
			<span>{t('Score')}</span><strong>{score}</strong>
			<span>{t('Time')}</span><strong>{now < START_MS ? Math.round(GAME_MS / 1000) : left} s</strong>
			<span>{t('Lives')}</span><strong class="lm-game__lives">{'♥'.repeat(Math.max(0, lives))}</strong>
		</div>
		{#if streak >= 3}<span class="lm-game__multiplier">x{Math.min(10, streak)}</span>{/if}
		{#each falling as item (item.id)}
			<span class="lm-sprite" style={sheet.piece(item.bomb ? 'bomb_small' : 'bananas', item.x, item.y, 1.1, 'centre')}></span>
		{/each}
		<span class="lm-sprite" style={sheet.piece('crates', crate, CRATE_Y + 30)}></span>
		{#each booms as boom, index (index)}
			<span class="lm-sprite" style={sheet.piece(`bd_boom${Math.min(7, Math.floor((now - boom.at) / 80))}`, boom.x, CRATE_Y - 10)}></span>
		{/each}
		{#if now < START_MS}<span class="lm-game__count">{Math.ceil((START_MS - now) / 1000)}</span>{/if}
		<span class="lm-game__help">{t('Move the crate with the mouse or the arrows: catch the bananas, not the bombs!')}</span>
	</div>
</div>
