<script lang="ts">
	/**
	 * One series over time, as a line (many close points) or bars (one a day). Thin marks in the housekeeping's accent
	 * colour on a quiet grid; hovering shows the point under the pointer, and a hidden table gives the same figures to
	 * screen readers. The panel around it names the series, so there is no legend.
	 */
	interface Point {
		at: string;
		value: number;
	}

	let {
		points,
		kind,
		label,
		formatAt,
		formatValue,
		empty
	}: {
		points: Point[];
		kind: 'line' | 'bar';
		/** What the series is, for the hidden table. */
		label: string;
		formatAt: (at: Date) => string;
		formatValue: (value: number) => string;
		/** Shown instead of the chart when there are no points. */
		empty: string;
	} = $props();

	const W = 600;
	const H = 160;
	const GAP = 2;

	/** A round top for the axis (1, 2 or 5 times a power of ten), at least 2 so its middle line is a whole number. */
	const niceMax = (value: number) => {
		if (value <= 2) return 2;
		const power = 10 ** Math.floor(Math.log10(value));
		for (const step of [1, 2, 5, 10]) if (value <= step * power) return step * power;
		return 10 * power;
	};

	const top = $derived(niceMax(Math.max(0, ...points.map((p) => p.value))));
	const y = (v: number) => H - (v / top) * H;
	const step = $derived(points.length > 0 ? W / points.length : W);
	const x = (i: number) => (kind === 'bar' ? i * step + step / 2 : points.length > 1 ? (i / (points.length - 1)) * W : W / 2);
	const path = $derived(points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' '));

	let hover = $state<number | null>(null);
	let plot = $state<HTMLDivElement>();

	const track = (event: PointerEvent) => {
		if (!plot || points.length === 0) return;
		const box = plot.getBoundingClientRect();
		const share = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
		hover = kind === 'bar' ? Math.min(points.length - 1, Math.floor(share * points.length)) : Math.round(share * (points.length - 1));
	};

	const current = $derived(hover === null ? null : points[hover]);
</script>

{#if points.length === 0}
	<p class="hk-muted flex h-40 items-center justify-center text-sm">{empty}</p>
{:else}
	<div class="flex flex-col gap-1">
		<div class="flex gap-2">
			<div class="hk-muted flex h-40 flex-col justify-between text-end text-[11px] tabular-nums" aria-hidden="true">
				<span>{formatValue(top)}</span><span>{formatValue(top / 2)}</span><span>0</span>
			</div>
			<div bind:this={plot} class="relative h-40 flex-1" role="presentation" onpointermove={track} onpointerleave={() => (hover = null)}>
				<svg viewBox="0 0 {W} {H}" preserveAspectRatio="none" class="absolute inset-0 size-full overflow-visible" aria-hidden="true">
					{#each [0, 0.5, 1] as share (share)}
						<line x1="0" x2={W} y1={H * share} y2={H * share} stroke="var(--hk-border)" stroke-width="1" vector-effect="non-scaling-stroke" />
					{/each}
					{#if kind === 'bar'}
						{#each points as point, i (point.at)}
							<rect x={i * step + GAP / 2} y={y(point.value)} width={Math.max(1, step - GAP)} height={H - y(point.value)} rx="2" fill="var(--hk-accent)" opacity={hover !== null && hover !== i ? 0.45 : 1} />
						{/each}
					{:else}
						<path d={path} fill="none" stroke="var(--hk-accent)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" />
						{#if points.length === 1}
							<!-- One sample is no line yet: a dot shows it. -->
							<line x1={x(0) - 0.01} x2={x(0)} y1={y(points[0]!.value)} y2={y(points[0]!.value)} stroke="var(--hk-accent)" stroke-width="8" stroke-linecap="round" vector-effect="non-scaling-stroke" />
						{/if}
					{/if}
					{#if hover !== null && current}
						<line x1={x(hover)} x2={x(hover)} y1="0" y2={H} stroke="var(--hk-faint)" stroke-width="1" vector-effect="non-scaling-stroke" />
					{/if}
				</svg>
				{#if hover !== null && current}
					<div class="hk-card pointer-events-none absolute top-0 z-10 -translate-x-1/2 -translate-y-full px-2 py-1 text-xs whitespace-nowrap" style="left: {Math.min(88, Math.max(12, (x(hover) / W) * 100))}%">
						<strong class="tabular-nums">{formatValue(current.value)}</strong> <span class="hk-muted">· {formatAt(new Date(current.at))}</span>
					</div>
				{/if}
			</div>
		</div>
		<div class="hk-muted flex justify-between ps-8 text-[11px]" aria-hidden="true">
			<span>{formatAt(new Date(points[0]?.at ?? ''))}</span><span>{formatAt(new Date(points[points.length - 1]?.at ?? ''))}</span>
		</div>
		<!-- The values for a screen reader. Hidden by a box around the table: a table ignores the 1px height of sr-only, and its rows
		would make the page thousands of pixels longer. -->
		<div class="sr-only">
			<table>
				<caption>{label}</caption>
				<tbody>{#each points as point (point.at)}<tr><th scope="row">{formatAt(new Date(point.at))}</th><td>{formatValue(point.value)}</td></tr>{/each}</tbody>
			</table>
		</div>
	</div>
{/if}
