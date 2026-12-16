<script lang="ts">
	/**
	 * X-Mas Christmas lights (housekeeping: Theme settings → Seasons), drawn by the root layout along the top of every
	 * page, so they hang over whatever header a theme has, a new theme too. They scroll away with the page, clicks go
	 * through them, and they glow without twinkling for visitors who asked their system for less motion.
	 *
	 * A strand is a row of equal pieces (a sagging wire with three bulbs), as many as the widest screen needs; what
	 * passes the right edge is cut off.
	 */
	const PIECE = 96;
	const PIECES = 50;
	/** Where on a piece each bulb hangs from the wire (x) and how far down the sag that is (y). */
	const BULBS = [
		{ x: 16, y: 7.5, tilt: -10 },
		{ x: 48, y: 11, tilt: 4 },
		{ x: 80, y: 7.5, tilt: 12 }
	];
	const COLOURS = ['red', 'green', 'gold', 'blue'];
</script>

<div class="octane-lights" aria-hidden="true">
	<svg width="0" height="0" class="octane-lights-defs">
		<defs>
			<radialGradient id="octane-glow-red"><stop offset="0" stop-color="#ff4d4d" stop-opacity="0.85" /><stop offset="1" stop-color="#ff4d4d" stop-opacity="0" /></radialGradient>
			<radialGradient id="octane-glow-green"><stop offset="0" stop-color="#35e07a" stop-opacity="0.85" /><stop offset="1" stop-color="#35e07a" stop-opacity="0" /></radialGradient>
			<radialGradient id="octane-glow-gold"><stop offset="0" stop-color="#ffd23f" stop-opacity="0.85" /><stop offset="1" stop-color="#ffd23f" stop-opacity="0" /></radialGradient>
			<radialGradient id="octane-glow-blue"><stop offset="0" stop-color="#4fb3ff" stop-opacity="0.85" /><stop offset="1" stop-color="#4fb3ff" stop-opacity="0" /></radialGradient>
		</defs>
	</svg>
	{#each { length: PIECES }, piece}
		<svg class="octane-lights-piece" width={PIECE} height="34" viewBox="0 0 {PIECE} 34">
			<!-- The wire sags between two hooks, so the pieces join into one strand. -->
			<path d="M0 3 Q{PIECE / 2} 19 {PIECE} 3" class="octane-lights-wire" />
			{#each BULBS as bulb, i (i)}
				{@const n = piece * BULBS.length + i}
				{@const colour = COLOURS[n % COLOURS.length]}
				<g transform="translate({bulb.x} {bulb.y}) rotate({bulb.tilt})" class="octane-bulb octane-bulb-{colour}" style="--delay: {-((n * 0.37) % 2.4)}s; --speed: {1.6 + (n % 5) * 0.25}s">
					<circle cx="0" cy="11" r="10" fill="url(#octane-glow-{colour})" class="octane-bulb-glow" />
					<rect x="-2.2" y="0" width="4.4" height="4" rx="1" class="octane-bulb-cap" />
					<path d="M0 3.6 C3.6 3.6 4.6 8 4.4 11 C4.2 14.4 2.2 16.4 0 16.4 C-2.2 16.4 -4.2 14.4 -4.4 11 C-4.6 8 -3.6 3.6 0 3.6Z" class="octane-bulb-glass" />
					<ellipse cx="-1.4" cy="8.4" rx="0.9" ry="2.1" class="octane-bulb-shine" />
				</g>
			{/each}
		</svg>
	{/each}
</div>

<style>
	.octane-lights {
		position: absolute;
		top: 0;
		left: 0;
		right: 0;
		height: 34px;
		display: flex;
		overflow: hidden;
		pointer-events: none;
		/* Over the header and anything a theme puts on top (it lets every click through); under the Santa hat and the snow. */
		z-index: 2147482998;
	}

	.octane-lights-defs {
		position: absolute;
	}

	.octane-lights-piece {
		flex: none;
		overflow: visible;
	}

	.octane-lights-wire {
		fill: none;
		stroke: #1f3a2a;
		stroke-width: 1.6;
		stroke-linecap: round;
	}

	.octane-bulb-cap {
		fill: #3d4a44;
	}

	.octane-bulb-shine {
		fill: rgba(255, 255, 255, 0.7);
	}

	.octane-bulb-red .octane-bulb-glass {
		fill: #ff3b3b;
	}

	.octane-bulb-green .octane-bulb-glass {
		fill: #1fcf62;
	}

	.octane-bulb-gold .octane-bulb-glass {
		fill: #ffc929;
	}

	.octane-bulb-blue .octane-bulb-glass {
		fill: #3aa2ff;
	}

	.octane-bulb-glass,
	.octane-bulb-glow {
		animation: octane-twinkle var(--speed) ease-in-out var(--delay) infinite;
	}

	@keyframes octane-twinkle {
		0%,
		100% {
			opacity: 1;
		}
		50% {
			opacity: 0.45;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.octane-bulb-glass,
		.octane-bulb-glow {
			animation: none;
		}
	}
</style>
