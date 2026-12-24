<script lang="ts">
	import {
		DAY_NIGHT_FIREFLIES,
		DAY_NIGHT_ROOMS,
		DAY_NIGHT_STARS,
		getDayNightAmbience,
		getDayNightAssetUrl,
		getDayNightDetailScale,
		getDayNightFit,
		getDayNightGhostCell,
		getDayNightSceneOfSlot,
		getDayNightSlot,
		getMsUntilNextDayNightSlot,
		pickDayNightGhost,
		type DayNightFit,
		type DayNightLayer
	} from '#lib/dayNight.ts';
	import { imageError } from '#lib/imageError.ts';
	// Bundled with the theme (an address in /_app/immutable/assets/), so it is always there where the page is.
	import ghostSheet from '../../assets/daynight_ghosts.png';
	import { onMount } from 'svelte';

	/**
	 * The Octane client's day and night hotel view (HotelDayNightSceneView) as the front page's picture: the hotel in
	 * the light of the visitor's time of day, with its animated rooms and, with `effects`, stars, sun, moon, fireflies
	 * and the night's ghost. Only the scene: the hotel view's modules (promotions, goals, hall of fame) belong in the game,
	 * and the rooms open nothing here. `fitted` scales the whole hotel into the window (phones); `slot` is a half hour
	 * the visitor picked (0 - 47) instead of the clock. `onfail` runs when the pictures cannot be loaded.
	 */
	let { assets, effects = true, fitted = false, slot: pickedSlot = null, onfail }: { assets: string; effects?: boolean; fitted?: boolean; slot?: number | null; onfail?: () => void } = $props();

	// The visitor's own clock: drawn only once in the browser, so the server's time of day never shows.
	let clockSlot = $state<number | null>(null);
	onMount(() => {
		let timeout = 0;
		const schedule = () => {
			// A second late on purpose: the clock is then surely in the new half hour.
			timeout = window.setTimeout(() => {
				clockSlot = getDayNightSlot(new Date());
				schedule();
			}, getMsUntilNextDayNightSlot(new Date()) + 1000);
		};
		clockSlot = getDayNightSlot(new Date());
		schedule();
		return () => window.clearTimeout(timeout);
	});
	const slot = $derived(clockSlot === null ? null : (pickedSlot ?? clockSlot));

	/** How long the old time of day takes to fade into the new one; the CSS animation runs as long. */
	const SCENE_FADE_MS = 1600;
	// The half hour shown before, for as long as it fades out over the new one.
	let leaving = $state<number | null>(null);
	let shown: number | null = null;
	let fading = 0;
	$effect(() => {
		const now = slot;
		const previous = shown;
		shown = now;
		// Half hours that look the same (the whole afternoon) change nothing on screen.
		if (now === null || previous === null || previous === now || getDayNightSceneOfSlot(previous) === getDayNightSceneOfSlot(now)) return;
		leaving = previous;
		// Not cleared by the next change: a fade that is cut short by another still ends.
		window.clearTimeout(fading);
		fading = window.setTimeout(() => (leaving = null), SCENE_FADE_MS);
	});
	onMount(() => () => window.clearTimeout(fading));

	// How the scene fits its box on a phone, kept up to date while the box changes size (a phone turning).
	let box = $state<HTMLDivElement>();
	let fit = $state<DayNightFit | null>(null);
	$effect(() => {
		if (!fitted || !box) {
			fit = null;
			return;
		}
		const element = box;
		const measure = () => (fit = getDayNightFit(element.clientWidth, element.clientHeight));
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		return () => observer.disconnect();
	});

	/** One group of stars as a single element: every star is a shadow of it, so a sky of stars costs three elements. */
	const STAR_SHADOWS = [0, 1, 2].map((group) =>
		DAY_NIGHT_STARS.filter((star) => star.group === group)
			.map((star) => `${star.x}px ${star.y}px #fff`)
			.join(', ')
	);

	// The night's ghost: a random one from the sheet, a different one each pass.
	let ghost = $state(pickDayNightGhost(Math.random));
	const ghostCell = $derived(getDayNightGhostCell(ghost));

	const url = (image: string) => getDayNightAssetUrl(assets, image);
	const boxStyle = (item: { x: number; y: number; width: number; height: number }) => `left: ${item.x}px; top: ${item.y}px; width: ${item.width}px; height: ${item.height}px`;
	const layerStyle = (layer: DayNightLayer) =>
		[
			boxStyle(layer),
			layer.blend === 'normal' ? '' : `mix-blend-mode: ${layer.blend}`,
			layer.opacity === 1 ? '' : `opacity: ${layer.opacity}`,
			layer.brightness === 1 ? '' : `filter: brightness(${layer.brightness})`
		]
			.filter(Boolean)
			.join('; ');
	const stageStyle = $derived(fit ? `transform: translate(${fit.x}px, ${fit.y}px) scale(${fit.scale}); --daynight-detail: ${getDayNightDetailScale(fit.scale)}` : undefined);
</script>

{#snippet layers(kind: string, list: DayNightLayer[], isLeaving: boolean)}
	{#each list as layer, index (`${kind}-${index}-${layer.image}`)}
		<!-- The hotel itself not loading means the pictures are not there: the page then draws the classic reception. -->
		<img
			class="octane-daynight-layer is-{kind}"
			src={url(layer.image)}
			style={layerStyle(layer)}
			alt=""
			draggable="false"
			{@attach imageError(() => {
				if (kind === 'hotel' && !isLeaving) onfail?.();
			})}
		/>
	{/each}
{/snippet}

<!-- Everything a half hour shows. One that fades out lies over the new one. -->
{#snippet stack(stackSlot: number, isLeaving: boolean)}
	{const scene = $derived(getDayNightSceneOfSlot(stackSlot))}
	{const ambience = $derived(effects ? getDayNightAmbience(stackSlot) : null)}
	<div class={['octane-daynight-stack', isLeaving && 'is-leaving']} aria-hidden={isLeaving ? 'true' : undefined}>
		{@render layers('behind', scene.behind, isLeaving)}
		{#if ambience && ambience.stars > 0}
			<div class="octane-daynight-stars" style:opacity={ambience.stars} aria-hidden="true">
				{#each STAR_SHADOWS as shadow, group (group)}<i data-group={group} style:box-shadow={shadow}></i>{/each}
				{#if ambience.shootingStars}<b class="octane-daynight-shooting-star"></b>{/if}
			</div>
		{/if}
		{#if ambience?.moon}<i class="octane-daynight-moon" style:left="{ambience.moon.x}px" style:top="{ambience.moon.y}px" aria-hidden="true"></i>{/if}
		{#if ambience?.sun}
			<i class="octane-daynight-sun" data-tone={ambience.sun.tone} style:left="{ambience.sun.x}px" style:top="{ambience.sun.y}px" aria-hidden="true"></i>
		{/if}
		{@render layers('hotel', [scene.hotel], isLeaving)}
		{@render layers('door', scene.doors, isLeaving)}
		{#each DAY_NIGHT_ROOMS as room (room.id)}
			<div class="octane-daynight-room" style={boxStyle(room)}><img src={url(room.images[scene.look])} alt="" draggable="false" /></div>
		{/each}
		{@render layers('tint', scene.tints, isLeaving)}
		{#if ambience?.fireflies}
			<div class="octane-daynight-fireflies" aria-hidden="true">
				{#each DAY_NIGHT_FIREFLIES as fly, index (index)}
					<i
						style:left="{fly.x}px"
						style:top="{fly.y}px"
						style:animation-delay="-{fly.delay}s"
						style:--daynight-drift-x="{fly.driftX}px"
						style:--daynight-drift-y="{fly.driftY}px"
					></i>
				{/each}
			</div>
		{/if}
		{#if ambience?.ghost && !isLeaving}
			<!-- A new ghost for every pass, swapped as a pass ends while it is out of sight; the picture's own bobbing
			     fires this event too, so only the flight itself counts. -->
			<div
				class="octane-daynight-ghost"
				aria-hidden="true"
				onanimationiteration={(event) => {
					if (event.target === event.currentTarget) ghost = pickDayNightGhost(Math.random, ghost);
				}}
			>
				<img
					src={ghostSheet}
					alt=""
					draggable="false"
					data-ghost={ghost + 1}
					class={[ghostCell.mirrored && 'is-mirrored']}
					style:object-position="-{ghostCell.x}px -{ghostCell.y}px"
				/>
			</div>
		{/if}
	</div>
{/snippet}

<div bind:this={box} class={['octane-daynight-scene', fitted && 'is-fitted']} data-look={slot === null ? undefined : getDayNightSceneOfSlot(slot).look} data-slot={slot} aria-hidden="true">
	{#if slot !== null && (!fitted || fit)}
		<div class="octane-daynight-stage" style={stageStyle}>
			{@render stack(slot, false)}
			{#if leaving !== null && leaving !== slot}{@render stack(leaving, true)}{/if}
		</div>
	{/if}
</div>
