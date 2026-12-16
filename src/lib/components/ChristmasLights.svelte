<script lang="ts">
	/**
	 * X-Mas Christmas lights (housekeeping: Theme settings → Seasons), drawn by the root layout along the top of every
	 * page, so they hang over whatever header a theme has, a new theme too. They scroll away with the page and clicks go
	 * through them. Every bulb goes red, green, gold and blue in turn, each a step behind its neighbour, so the strand
	 * always shows all four; visitors who asked their system for less motion get bulbs that keep one colour.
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
	/** Seconds a bulb takes to go through all four colours. */
	const CYCLE = 6;
</script>

<div class="octane-lights" aria-hidden="true">
	{#each { length: PIECES }, piece}
		<svg class="octane-lights-piece" width={PIECE} height="34" viewBox="0 0 {PIECE} 34">
			<!-- The wire sags between two hooks, so the pieces join into one strand. -->
			<path d="M0 3 Q{PIECE / 2} 19 {PIECE} 3" class="octane-lights-wire" />
			{#each BULBS as bulb, i (i)}
				{@const n = piece * BULBS.length + i}
				{@const colour = COLOURS[n % COLOURS.length]}
				<!-- The bulb's colour is its CSS color: the glass and its glow take it, so one animation changes both. -->
				<g transform="translate({bulb.x} {bulb.y}) rotate({bulb.tilt})" class="octane-bulb octane-bulb-{colour}" style="--delay: {-((n % COLOURS.length) * CYCLE) / COLOURS.length}s; --cycle: {CYCLE}s">
					<circle cx="0" cy="11" r="10" class="octane-bulb-glow" />
					<circle cx="0" cy="11" r="7" class="octane-bulb-glow" />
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
		/* Over the header and anything a theme puts on top (it lets every click through); under the snow. */
		z-index: 2147482998;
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

	.octane-bulb-glass {
		fill: currentColor;
	}

	.octane-bulb-glow {
		fill: currentColor;
		opacity: 0.22;
	}

	/* Where a bulb starts, and the colour it keeps under reduced motion. */
	.octane-bulb-red {
		color: #ff3b3b;
	}

	.octane-bulb-green {
		color: #1fcf62;
	}

	.octane-bulb-gold {
		color: #ffc929;
	}

	.octane-bulb-blue {
		color: #3aa2ff;
	}

	/* Each colour holds a moment, then the bulb blends quickly into the next. */
	.octane-bulb {
		animation: octane-bulb-colours var(--cycle) linear var(--delay) infinite;
	}

	@keyframes octane-bulb-colours {
		0%,
		20% {
			color: #ff3b3b;
		}
		25%,
		45% {
			color: #1fcf62;
		}
		50%,
		70% {
			color: #ffc929;
		}
		75%,
		95% {
			color: #3aa2ff;
		}
		100% {
			color: #ff3b3b;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.octane-bulb {
			animation: none;
		}
	}
</style>
