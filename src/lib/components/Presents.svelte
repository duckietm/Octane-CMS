<script lang="ts">
	import { onMount } from 'svelte';
	import { XMAS_SPRITES, type XmasSprite } from './xmasSprites.ts';

	/**
	 * X-Mas presents (housekeeping: Theme settings → Seasons): a pile of wrapped presents, a gingerbread house with a
	 * penguin sledding next to it, a snow globe on its hill, an ice rink with a skater and a snowball fight, a snowman, a
	 * Christmas tree and a reindeer pulling Santa's sleigh, on a snow drift in the bottom right corner of the window, drawn
	 * by the root layout under the falling snow, so every theme has them. Clicks go through them. Until the visitor
	 * answered the cookie banner they wait, so they never cover its buttons.
	 *
	 * They are pixel art in the Habbo style, one pixel of art one pixel on screen: the sprites come from
	 * tools/xmas-sprites.mjs (xmasSprites.ts says where each goes). Now and then the small present hops, the penguin
	 * slides down its hill, the snowman waves and the reindeer nods (the sleigh's bell jingles and Santa bounces); the tree
	 * twinkles, the house smokes, snow falls in the globe (which gets a shake now and then), the skater glides round the
	 * rink and two kids throw snowballs at each other's forts. A part that turns plays frames from its picture, the way
	 * Habbo animates. Visitors who asked their system for less motion get it all standing still (no snowball in the air).
	 * A phone shows the penguin, the globe, the rink and the snowball fight.
	 */
	let { consented }: { consented: boolean } = $props();
	let answered = $state(false);
	let ready = $state(false);

	onMount(() => {
		ready = true;
		const answer = () => (answered = true);
		window.addEventListener('octane:consent', answer);
		return () => window.removeEventListener('octane:consent', answer);
	});

	/** Where the scene's area starts, in scene units: x -300, y -8. */
	const LEFT = 300;
	const TOP = 8;
	/** Back to front. The smoke rises three times, one puff after the other. */
	const ORDER: { name: XmasSprite; delay?: number }[] = [
		{ name: 'sleighBack' },
		{ name: 'santa' },
		{ name: 'sleighFront' },
		{ name: 'bell' },
		{ name: 'reindeer' },
		{ name: 'reindeerHead' },
		{ name: 'tree' },
		{ name: 'snowmanArm' },
		{ name: 'snowman' },
		{ name: 'presents' },
		{ name: 'presentBlue' },
		{ name: 'smoke' },
		{ name: 'smoke', delay: -1.5 },
		{ name: 'smoke', delay: -3 },
		{ name: 'house' },
		{ name: 'ground' },
		{ name: 'penguin' },
		{ name: 'globe' },
		{ name: 'rinkBack' },
		{ name: 'skater' },
		{ name: 'rinkFront' },
		{ name: 'fighterLeft' },
		{ name: 'fortLeft' },
		{ name: 'fighterRight' },
		{ name: 'fortRight' },
		{ name: 'snowball' },
		{ name: 'splatLeft' },
		{ name: 'splatRight' }
	];
	const style = (name: XmasSprite, delay?: number) => {
		const sprite = XMAS_SPRITES[name];
		return [
			`left: ${sprite.x + LEFT}px`,
			`top: ${sprite.y + TOP}px`,
			`width: ${sprite.w}px`,
			`height: ${sprite.h}px`,
			`--w: ${sprite.w}px`,
			`background-image: url('${sprite.src}')`,
			`background-size: ${sprite.w * sprite.frames}px ${sprite.h}px`,
			delay === undefined ? '' : `animation-delay: ${delay}s`
		]
			.filter(Boolean)
			.join('; ');
	};
</script>

{#if ready && (consented || answered)}
	<div class="octane-presents" aria-hidden="true">
		<div class="octane-xmas-stage">
			{#each ORDER as each, i (i)}
				<div class="octane-xmas-sprite octane-xmas-{each.name}" style={style(each.name, each.delay)}></div>
			{/each}
		</div>
	</div>
{/if}

<style>
	.octane-presents {
		position: fixed;
		right: 10px;
		bottom: 0;
		width: 860px;
		height: 120px;
		overflow: hidden;
		pointer-events: none;
		/* Over anything a theme puts in the corner, under the falling snow (it falls in front of them). */
		z-index: 2147482997;
	}

	/* A phone shows the right part of the scene: the penguin, the snow globe, the ice rink and the snowball fight. */
	@media (max-width: 640px) {
		.octane-presents {
			width: 300px;
			right: 6px;
		}
	}

	.octane-xmas-stage {
		position: absolute;
		right: 0;
		bottom: 0;
		width: 860px;
		height: 120px;
	}

	.octane-xmas-sprite {
		position: absolute;
		background-repeat: no-repeat;
		background-position: 0 0;
		/* Pixel art: every pixel a crisp square, also on a screen that doubles them. */
		image-rendering: pixelated;
	}

	/* Moves: whole pixels up and down. */
	.octane-xmas-presentBlue {
		animation: octane-present-hop 7s ease-in-out infinite;
	}

	@keyframes octane-present-hop {
		0%,
		82%,
		90%,
		96%,
		100% {
			transform: translateY(0);
		}
		86% {
			transform: translateY(-6px);
		}
		93% {
			transform: translateY(-3px);
		}
	}

	.octane-xmas-santa {
		animation: octane-santa 11s step-end 4s infinite;
	}

	@keyframes octane-santa {
		0%,
		89%,
		95% {
			transform: translateY(0);
		}
		85%,
		92% {
			transform: translateY(-2px);
		}
	}

	/* The penguin waits at the top, slides down the hill, then is back at the top for the next go. */
	.octane-xmas-penguin {
		animation: octane-penguin-slide 10s ease-in-out 3s infinite;
	}

	@keyframes octane-penguin-slide {
		0%,
		55% {
			transform: translate(0, 0);
			opacity: 1;
			animation-timing-function: ease-in;
		}
		72%,
		80% {
			transform: translate(-32px, 15px);
			opacity: 1;
		}
		85% {
			transform: translate(-32px, 15px);
			opacity: 0;
		}
		88% {
			transform: translate(0, 0);
			opacity: 0;
		}
		94%,
		100% {
			transform: translate(0, 0);
			opacity: 1;
		}
	}

	/* Smoke puffs rise from the chimney and fade. */
	.octane-xmas-smoke {
		opacity: 0;
		animation: octane-smoke 4.5s ease-out infinite;
	}

	@keyframes octane-smoke {
		0% {
			transform: translate(0, 0);
			opacity: 0;
		}
		20% {
			opacity: 0.9;
		}
		100% {
			transform: translate(-7px, -26px);
			opacity: 0;
		}
	}

	/* Frames: the picture holds them side by side (--w apart); each keyframe shows one, until the next. */
	.octane-xmas-bell {
		animation: octane-bell 11s step-end 4s infinite;
	}

	@keyframes octane-bell {
		0%,
		94% {
			background-position-x: 0;
		}
		85% {
			background-position-x: calc(var(--w) * -1);
		}
		88% {
			background-position-x: calc(var(--w) * -2);
		}
		91% {
			background-position-x: calc(var(--w) * -3);
		}
	}

	.octane-xmas-reindeerHead {
		animation: octane-nod 11s step-end 4s infinite;
	}

	@keyframes octane-nod {
		0%,
		94% {
			background-position-x: 0;
		}
		81%,
		92% {
			background-position-x: calc(var(--w) * -1);
		}
		83% {
			background-position-x: calc(var(--w) * -2);
		}
	}

	.octane-xmas-snowmanArm {
		animation: octane-wave 9s step-end 2s infinite;
	}

	@keyframes octane-wave {
		0%,
		94% {
			background-position-x: 0;
		}
		79%,
		84%,
		88%,
		92% {
			background-position-x: calc(var(--w) * -1);
		}
		81%,
		90% {
			background-position-x: calc(var(--w) * -2);
		}
		86% {
			background-position-x: calc(var(--w) * -3);
		}
	}

	/* Snow falls in the globe all the time (its ten frames loop); now and then the globe gets a little shake. */
	.octane-xmas-globe {
		animation:
			octane-globe-snow 2s steps(10) infinite,
			octane-globe-shake 12s step-end 6s infinite;
	}

	@keyframes octane-globe-snow {
		from {
			background-position-x: 0;
		}
		to {
			background-position-x: calc(var(--w) * -10);
		}
	}

	@keyframes octane-globe-shake {
		0%,
		98% {
			transform: translateX(0);
		}
		90%,
		94% {
			transform: translateX(-1px);
		}
		92%,
		96% {
			transform: translateX(1px);
		}
	}

	/* The skater glides across the rink and back, turning round at each end, striding with every push. */
	.octane-xmas-skater {
		transform-origin: center;
		animation:
			octane-skate 9s ease-in-out infinite,
			octane-stride 0.8s steps(2) infinite;
	}

	@keyframes octane-skate {
		0%,
		96%,
		100% {
			transform: translateX(0) scaleX(1);
		}
		46% {
			transform: translateX(40px) scaleX(1);
		}
		48% {
			transform: translateX(40px) scaleX(-1);
		}
		94% {
			transform: translateX(0) scaleX(-1);
		}
	}

	@keyframes octane-stride {
		from {
			background-position-x: 0;
		}
		to {
			background-position-x: calc(var(--w) * -2);
		}
	}

	/*
	 * The snowball fight, every 6 seconds: the left kid winds up and throws, the snowball flies over and bursts on the
	 * right fort; then the right kid throws back. The snowball's path is drawn from the left kid's hand.
	 */
	.octane-xmas-fighterLeft {
		animation: octane-throw-left 6s step-end infinite;
	}

	.octane-xmas-fighterRight {
		animation: octane-throw-right 6s step-end infinite;
	}

	@keyframes octane-throw-left {
		0%,
		24% {
			background-position-x: 0;
		}
		10% {
			background-position-x: calc(var(--w) * -1);
		}
		16% {
			background-position-x: calc(var(--w) * -2);
		}
	}

	@keyframes octane-throw-right {
		0%,
		74% {
			background-position-x: 0;
		}
		60% {
			background-position-x: calc(var(--w) * -1);
		}
		66% {
			background-position-x: calc(var(--w) * -2);
		}
	}

	.octane-xmas-snowball {
		opacity: 0;
		animation: octane-snowball 6s linear infinite;
	}

	@keyframes octane-snowball {
		0%,
		15.9% {
			transform: translate(0, 0);
			opacity: 0;
		}
		16% {
			transform: translate(0, 0);
			opacity: 1;
		}
		19% {
			transform: translate(15px, -8px);
		}
		22% {
			transform: translate(31px, -10px);
		}
		25% {
			transform: translate(47px, -3px);
		}
		28% {
			transform: translate(62px, 14px);
			opacity: 1;
		}
		28.1%,
		65.9% {
			transform: translate(52px, 2px);
			opacity: 0;
		}
		66% {
			transform: translate(52px, 2px);
			opacity: 1;
		}
		69% {
			transform: translate(37px, -8px);
		}
		72% {
			transform: translate(21px, -10px);
		}
		75% {
			transform: translate(6px, -3px);
		}
		78% {
			transform: translate(-10px, 14px);
			opacity: 1;
		}
		78.1%,
		100% {
			transform: translate(0, 0);
			opacity: 0;
		}
	}

	.octane-xmas-splatRight {
		opacity: 0;
		animation: octane-splat-right 6s step-end infinite;
	}

	.octane-xmas-splatLeft {
		opacity: 0;
		animation: octane-splat-left 6s step-end infinite;
	}

	@keyframes octane-splat-right {
		0%,
		34% {
			opacity: 0;
		}
		28% {
			opacity: 1;
		}
	}

	@keyframes octane-splat-left {
		0%,
		84% {
			opacity: 0;
		}
		78% {
			opacity: 1;
		}
	}

	.octane-xmas-tree {
		animation: octane-twinkle 1.6s step-end infinite;
	}

	.octane-xmas-house {
		animation: octane-twinkle 2.8s step-end infinite;
	}

	@keyframes octane-twinkle {
		0% {
			background-position-x: 0;
		}
		50% {
			background-position-x: calc(var(--w) * -1);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.octane-xmas-sprite {
			animation: none;
		}

		/* One still puff over the chimney. */
		.octane-xmas-smoke {
			opacity: 0.7;
			transform: translate(-3px, -10px);
		}
	}
</style>
