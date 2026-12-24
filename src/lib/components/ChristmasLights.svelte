<script lang="ts">
	/**
	 * X-Mas Christmas lights (housekeeping: Theme settings → Seasons), drawn by the root layout along the top of every
	 * page, so they hang over whatever header a theme has, a new theme too. They scroll away with the page and clicks go
	 * through them. Every bulb goes red, green, gold and blue in turn, each a step behind its neighbour, so the strand
	 * always shows all four; visitors who asked their system for less motion get bulbs that keep one colour.
	 *
	 * Pixel art in the Habbo style, like the scene in the corner (Presents.svelte): one pixel of art one pixel on screen,
	 * a stepped wire, and bulbs with a dark outline, a shine and a glow of their own colour. A strand is a row of equal
	 * pieces (a sagging wire with three bulbs), as many as the widest screen needs; what passes the right edge is cut off.
	 */
	const PIECE = 96;
	const PIECES = 50;
	const COLOURS = ['red', 'green', 'gold', 'blue'];
	/** Seconds a bulb takes to go through all four colours. */
	const CYCLE = 6;

	/** Pixels as one path: a square per pixel, merged along each row. */
	const path = (pixels: [number, number][]) => {
		const rows = new Map<number, number[]>();
		for (const [x, y] of pixels) rows.set(y, [...(rows.get(y) ?? []), x]);
		let d = '';
		for (const [y, xs] of rows) {
			xs.sort((a, b) => a - b);
			for (let i = 0; i < xs.length; i++) {
				let end = i;
				while (end + 1 < xs.length && xs[end + 1] === xs[end] + 1) end++;
				d += `M${xs[i]} ${y}h${end - i + 1}v1h-${end - i + 1}z`;
				i = end;
			}
		}
		return d;
	};
	const grid = (rows: string[], left: number, top: number, mark: string) =>
		rows.flatMap((row, y) => [...row].flatMap((c, x) => (mark.includes(c) ? [[x + left, y + top] as [number, number]] : [])));

	/** A bulb, hanging from (0, 0): a grey cap (C) and the glass (G, H its shine), 6 pixels wide. */
	const BULB = ['.CCCC.', '.CCCC.', '.CCCC.', '.GGGG.', 'GGGGGG', 'GHGGGG', 'GHGGGG', 'GGGGGG', 'GGGGGG', '.GGGG.', '..GG..'];
	const CAP = grid(BULB, -3, 0, 'C');
	const GLASS = grid(BULB, -3, 0, 'GH');
	const SHINE = grid(BULB, -3, 0, 'H');
	const taken = new Set([...CAP, ...GLASS].map(([x, y]) => `${x},${y}`));
	const around = (distance: (x: number, y: number) => boolean) => {
		const found: [number, number][] = [];
		for (let y = -4; y < 20; y++) for (let x = -10; x < 10; x++) if (!taken.has(`${x},${y}`) && distance(x, y)) found.push([x, y]);
		return found;
	};
	/** Habbo's dark edge: every pixel beside the bulb. */
	const EDGE = around((x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => taken.has(`${x + dx},${y + dy}`)));
	const edged = new Set([...taken, ...EDGE.map(([x, y]) => `${x},${y}`)]);
	/** The glow: a round of pixels in the bulb's colour around the glass. */
	const GLOW = around((x, y) => !edged.has(`${x},${y}`) && y >= 3 && (x + 0.5) ** 2 + (y - 7.5) ** 2 <= 36);
	const SHAPES = { cap: path(CAP), glass: path(GLASS), shine: path(SHINE), edge: path(EDGE), glow: path(GLOW) };

	/** The wire's sag (the curve from (0, 3) to (PIECE, 3) through 11 in the middle), one pixel at a time, two thick. */
	const sag = (x: number) => Math.round(3 + 32 * (x / PIECE) * (1 - x / PIECE));
	const WIRE = path(Array.from({ length: PIECE }, (_, x) => [[x, sag(x)] as [number, number], [x, sag(x) + 1] as [number, number]]).flat());
	/** Where each bulb hangs: under the wire. */
	const BULBS = [16, 48, 80].map((x) => ({ x, y: sag(x) + 2 }));
</script>

<div class="octane-lights" aria-hidden="true">
	<svg width="0" height="0" class="octane-lights-defs">
		<defs>
			<g id="octane-pixel-bulb">
				<path d={SHAPES.glow} class="octane-bulb-glow" />
				<path d={SHAPES.edge} class="octane-bulb-edge" />
				<path d={SHAPES.cap} class="octane-bulb-cap" />
				<path d={SHAPES.glass} class="octane-bulb-glass" />
				<path d={SHAPES.shine} class="octane-bulb-shine" />
			</g>
		</defs>
	</svg>
	{#each { length: PIECES }, piece}
		<svg class="octane-lights-piece" width={PIECE} height="34" viewBox="0 0 {PIECE} 34" shape-rendering="crispEdges">
			<!-- The wire sags between two hooks, so the pieces join into one strand. -->
			<path d={WIRE} class="octane-lights-wire" />
			{#each BULBS as bulb, i (i)}
				{const n = $derived(piece * BULBS.length + i)}
				{const colour = $derived(COLOURS[n % COLOURS.length])}
				<!-- The bulb's colour is its CSS color: the glass and its glow take it, so one animation changes both. -->
				<use href="#octane-pixel-bulb" x={bulb.x} y={bulb.y} class="octane-bulb octane-bulb-{colour}" style="--delay: {-((n % COLOURS.length) * CYCLE) / COLOURS.length}s; --cycle: {CYCLE}s" />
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

	.octane-lights-defs {
		position: absolute;
	}

	.octane-lights-wire {
		fill: #1f3a2a;
	}

	.octane-bulb-edge {
		fill: rgba(16, 20, 28, 0.75);
	}

	.octane-bulb-cap {
		fill: #3d4a44;
	}

	.octane-bulb-shine {
		fill: rgba(255, 255, 255, 0.8);
	}

	.octane-bulb-glass {
		fill: currentColor;
	}

	.octane-bulb-glow {
		fill: currentColor;
		opacity: 0.3;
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
