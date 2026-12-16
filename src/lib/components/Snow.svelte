<script lang="ts">
	import { onMount } from 'svelte';
	import { useTranslator } from '#lib/i18n.ts';

	/**
	 * X-Mas snow (housekeeping: Theme settings → Seasons), drawn by the root layout over every theme: one canvas fixed
	 * over the page that clicks go through. A visitor can stop it with the button in the corner (kept in this browser),
	 * and nothing falls for visitors who asked their system for less motion.
	 */
	/** Whether the visitor answered the cookie banner: until then the button waits, so it never covers the banner's. */
	let { consented }: { consented: boolean } = $props();
	const t = useTranslator();
	const STORE = 'octane-snow';
	let answered = $state(false);
	const waiting = $derived(!consented && !answered);

	let canvas = $state<HTMLCanvasElement>();
	/** Starts false: the server cannot know the visitor's choice, so the snow starts once the page runs. */
	let ready = $state(false);
	let stopped = $state(false);

	interface Flake {
		x: number;
		y: number;
		/** Radius in CSS pixels. */
		r: number;
		/** Falling speed, pixels a second. */
		speed: number;
		/** Sideways sway: how far, how fast, where in the swing. */
		sway: number;
		swaySpeed: number;
		phase: number;
		alpha: number;
	}

	const flake = (width: number, height: number, anywhere: boolean): Flake => {
		const r = 1 + Math.random() * 2.6;
		return {
			x: Math.random() * width,
			y: anywhere ? Math.random() * height : -r * 2,
			r,
			speed: 22 + r * 14 + Math.random() * 18,
			sway: 8 + Math.random() * 22,
			swaySpeed: 0.4 + Math.random() * 0.9,
			phase: Math.random() * Math.PI * 2,
			alpha: 0.55 + Math.random() * 0.4
		};
	};

	/**
	 * A flake as pixel art, like the Habbo-style scene in the corner: on whole pixels, a square of 2 or 3 pixels, or a
	 * plus of 5 for the biggest, with a faint grey-blue edge so the snow shows on light pages too.
	 */
	const pixelFlake = (context: CanvasRenderingContext2D, x: number, y: number, r: number, alpha: number) => {
		const squares: [number, number, number, number][] =
			r > 3 ? [[x - 1, y - 2, 3, 5], [x - 2, y - 1, 5, 3]] : r > 2 ? [[x - 1, y - 1, 3, 3]] : [[x - 1, y - 1, 2, 2]];
		context.fillStyle = `rgba(110, 140, 170, ${alpha * 0.4})`;
		for (const [left, top, w, h] of squares) {
			context.fillRect(left - 1, top, w + 2, h);
			context.fillRect(left, top - 1, w, h + 2);
		}
		context.fillStyle = `rgba(255, 255, 255, ${alpha})`;
		for (const [left, top, w, h] of squares) context.fillRect(left, top, w, h);
	};

	const toggle = () => {
		stopped = !stopped;
		try {
			if (stopped) localStorage.setItem(STORE, 'off');
			else localStorage.removeItem(STORE);
		} catch {
			// Storage off (private mode): the choice lasts this page only.
		}
	};

	onMount(() => {
		const answer = () => (answered = true);
		window.addEventListener('octane:consent', answer);
		const forget = () => window.removeEventListener('octane:consent', answer);
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return forget;
		try {
			stopped = localStorage.getItem(STORE) === 'off';
		} catch {
			stopped = false;
		}
		ready = true;
		return forget;
	});

	$effect(() => {
		if (!ready || stopped || !canvas) return;
		const context = canvas.getContext('2d');
		if (!context) return;
		const element = canvas;

		let width = 0;
		let height = 0;
		let flakes: Flake[] = [];
		const resize = () => {
			const ratio = Math.min(window.devicePixelRatio || 1, 2);
			width = window.innerWidth;
			height = window.innerHeight;
			element.width = Math.round(width * ratio);
			element.height = Math.round(height * ratio);
			context.setTransform(ratio, 0, 0, ratio, 0, 0);
			// About one flake per 9 000 square pixels, at most 180: light on a phone, full on a big screen.
			const count = Math.min(180, Math.round((width * height) / 9000));
			flakes = flakes.length ? flakes.slice(0, count) : [];
			while (flakes.length < count) flakes.push(flake(width, height, true));
		};
		resize();
		window.addEventListener('resize', resize);

		let last = performance.now();
		let frame = 0;
		const draw = (now: number) => {
			// A tab in the background gets no frames; coming back must not throw every flake down at once.
			const seconds = Math.min((now - last) / 1000, 0.1);
			last = now;
			context.clearRect(0, 0, width, height);
			for (let i = 0; i < flakes.length; i++) {
				const each = flakes[i];
				each.y += each.speed * seconds;
				each.phase += each.swaySpeed * seconds;
				const x = each.x + Math.sin(each.phase) * each.sway;
				if (each.y - each.r > height) flakes[i] = flake(width, height, false);
				pixelFlake(context, Math.round(x), Math.round(each.y), each.r, each.alpha);
			}
			frame = requestAnimationFrame(draw);
		};
		frame = requestAnimationFrame(draw);

		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener('resize', resize);
		};
	});
</script>

{#if ready}
	{#if !stopped}<canvas bind:this={canvas} class="octane-snow" aria-hidden="true"></canvas>{/if}
	{#if !waiting}<button type="button" class="octane-snow-toggle" onclick={toggle} aria-pressed={!stopped} title={stopped ? t()('Let it snow') : t()('Stop the snow')}>
		<span aria-hidden="true">❄</span><span class="octane-snow-label">{stopped ? t()('Let it snow') : t()('Stop the snow')}</span>
	</button>{/if}
{/if}

<style>
	.octane-snow {
		position: fixed;
		inset: 0;
		width: 100vw;
		height: 100vh;
		pointer-events: none;
		/* Over anything a theme puts on top (a full-screen login, a menu): it lets every click through. */
		z-index: 2147483000;
	}

	/* Its own look, so it reads the same in every theme; over what a theme puts on top, once the cookie banner is answered. */
	.octane-snow-toggle {
		position: fixed;
		left: 12px;
		bottom: 12px;
		z-index: 2147483001;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 6px 10px;
		border: 1px solid rgba(255, 255, 255, 0.35);
		border-radius: 999px;
		background: rgba(20, 40, 70, 0.72);
		color: #fff;
		font: 500 12px/1 system-ui, sans-serif;
		cursor: pointer;
		backdrop-filter: blur(4px);
		box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
	}

	.octane-snow-toggle:hover {
		background: rgba(20, 40, 70, 0.9);
	}

	.octane-snow-toggle:focus-visible {
		outline: 2px solid #fff;
		outline-offset: 2px;
	}

	.octane-snow-toggle span:first-child {
		font-size: 14px;
	}

	/* On a phone only the snowflake shows; the title and the screen reader still say what it does. */
	@media (max-width: 640px) {
		.octane-snow-label {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip: rect(0 0 0 0);
			white-space: nowrap;
		}
	}
</style>
