<script lang="ts">
	import { onMount } from 'svelte';

	/**
	 * X-Mas presents (housekeeping: Theme settings → Seasons): a pile of wrapped presents and a snowman on a snow drift in the bottom
	 * right corner of the window, drawn by the root layout under the falling snow, so every theme has them. Clicks go
	 * through them. Until the visitor answered the cookie banner they wait, so they never cover its buttons; the small
	 * present hops and the snowman waves now and then, except for visitors who asked their system for less motion.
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

	/** Where each present's bow sits (two loops and a knot): the red one, the green one, the blue one. */
	const bows = [
		{ x: 48, y: 41 },
		{ x: 96, y: 23 },
		{ x: 130, y: 59 }
	];
</script>

{#if ready && (consented || answered)}
	<svg class="octane-presents" viewBox="-78 -8 238 120" aria-hidden="true">
		<defs>
			<linearGradient id="octane-present-shade" x1="0" x2="1">
				<stop offset="0" stop-color="#000" stop-opacity="0" />
				<stop offset="1" stop-color="#000" stop-opacity="0.18" />
			</linearGradient>
			<radialGradient id="octane-snowball" cx="0.4" cy="0.35" r="0.7">
				<stop offset="0.55" stop-color="#ffffff" />
				<stop offset="1" stop-color="#d6e3ee" />
			</radialGradient>
		</defs>

		<!-- The snowman, to the left of the presents. -->
		<g class="octane-snowman">
			<!-- Twig arms: the left one still, the right one waves now and then. -->
			<path d="M-53 52 L-72 40 M-66 44 L-70 36 M-66 44 L-75 45" stroke="#6b4423" stroke-width="2.4" stroke-linecap="round" fill="none" />
			<g class="octane-snowman-wave">
				<path d="M-23 52 L-5 38 M-11 43 L-9 34 M-11 43 L-2 45" stroke="#6b4423" stroke-width="2.4" stroke-linecap="round" fill="none" />
			</g>
			<circle cx="-38" cy="86" r="22" fill="url(#octane-snowball)" stroke="#cfdbe6" stroke-width="1" />
			<circle cx="-38" cy="52" r="16" fill="url(#octane-snowball)" stroke="#cfdbe6" stroke-width="1" />
			<circle cx="-38" cy="25" r="12" fill="url(#octane-snowball)" stroke="#cfdbe6" stroke-width="1" />
			<!-- Coal buttons, eyes and smile, and a carrot nose. -->
			<circle cx="-38" cy="47" r="1.9" fill="#2b2b2b" />
			<circle cx="-38" cy="55" r="1.9" fill="#2b2b2b" />
			<circle cx="-38" cy="63" r="1.9" fill="#2b2b2b" />
			<circle cx="-42.5" cy="22" r="1.7" fill="#2b2b2b" />
			<circle cx="-33.5" cy="22" r="1.7" fill="#2b2b2b" />
			<path d="M-38 25.5 L-26 28 L-38 29.5 Z" fill="#f28a1d" />
			<circle cx="-43" cy="30.5" r="0.9" fill="#2b2b2b" />
			<circle cx="-40.5" cy="32" r="0.9" fill="#2b2b2b" />
			<circle cx="-37.5" cy="32.6" r="0.9" fill="#2b2b2b" />
			<circle cx="-34.5" cy="32" r="0.9" fill="#2b2b2b" />
			<!-- A red scarf with a hanging end, and a little black hat. -->
			<rect x="-51" y="34" width="26" height="6" rx="3" fill="#d72631" />
			<rect x="-33" y="37" width="6" height="17" rx="2" fill="#c11f2a" transform="rotate(-10 -30 37)" />
			<rect x="-33" y="47" width="6" height="2.5" fill="#ffffff" opacity="0.8" transform="rotate(-10 -30 37)" />
			<rect x="-51" y="12" width="26" height="4" rx="1.5" fill="#222" />
			<rect x="-46" y="-4" width="16" height="17" rx="1.5" fill="#2a2a2a" />
			<rect x="-46" y="8" width="16" height="3.5" fill="#d72631" />
		</g>

		<!-- The tall green one, at the back. -->
		<rect x="76" y="32" width="40" height="68" rx="2" fill="#1e9b4f" />
		<rect x="76" y="32" width="40" height="68" rx="2" fill="url(#octane-present-shade)" />
		<rect x="92" y="32" width="8" height="68" fill="#e23b3b" />
		<rect x="72" y="23" width="48" height="12" rx="2" fill="#23ad59" />
		<rect x="92" y="23" width="8" height="12" fill="#f04848" />

		<!-- The big red one, in front. -->
		<rect x="18" y="50" width="60" height="50" rx="2" fill="#d72631" />
		<rect x="18" y="50" width="60" height="50" rx="2" fill="url(#octane-present-shade)" />
		<rect x="44" y="50" width="8" height="50" fill="#ffcf3f" />
		<rect x="18" y="70" width="60" height="7" fill="#ffcf3f" />
		<rect x="14" y="41" width="68" height="12" rx="2" fill="#e8343f" />
		<rect x="44" y="41" width="8" height="12" fill="#ffd95e" />

		<!-- The small blue one, which hops. -->
		<g class="octane-present-hop">
			<rect x="112" y="68" width="36" height="32" rx="2" fill="#2f86e0" />
			<rect x="112" y="68" width="36" height="32" rx="2" fill="url(#octane-present-shade)" />
			<rect x="126" y="68" width="8" height="32" fill="#ffffff" />
			<rect x="108" y="59" width="44" height="11" rx="2" fill="#3b95f0" />
			<rect x="126" y="59" width="8" height="11" fill="#ffffff" />
		</g>

		<!-- Snow settled on the lids. -->
		<path d="M14 43 q4 -5 9 -2 q5 -4 10 -1 q6 -4 11 0 q3 -3 8 0 q5 -4 11 -1 q5 -3 9 1 q4 -2 6 2 l0 2 q-34 3 -68 0z" fill="#ffffff" />
		<path d="M72 25 q4 -5 9 -1 q4 -4 8 -1 q6 -3 10 0 q5 -4 10 -1 q4 -2 7 2 q2 0 4 2 l0 1 q-24 3 -48 0z" fill="#ffffff" />
		<g class="octane-present-hop">
			<path d="M108 61 q4 -5 9 -1 q5 -4 10 -1 q5 -3 9 0 q5 -3 9 0 q4 -1 7 2 l0 1 q-22 3 -44 0z" fill="#ffffff" />
		</g>

		<!-- The bows. -->
		{#each bows as each, i (i)}
			<!-- The hop's CSS transform would replace a transform attribute, so it goes on an outer group. -->
			<g class={i === 2 ? 'octane-present-hop' : undefined}>
				<g transform="translate({each.x} {each.y})">
					<ellipse cx="-6" cy="-4" rx="7" ry="4.5" transform="rotate(-28 -6 -4)" fill={i === 0 ? '#ffcf3f' : i === 1 ? '#e23b3b' : '#ffffff'} stroke="rgba(0,0,0,0.15)" stroke-width="1" />
					<ellipse cx="6" cy="-4" rx="7" ry="4.5" transform="rotate(28 6 -4)" fill={i === 0 ? '#ffcf3f' : i === 1 ? '#e23b3b' : '#ffffff'} stroke="rgba(0,0,0,0.15)" stroke-width="1" />
					<circle cx="0" cy="-1.5" r="3.2" fill={i === 0 ? '#f2b705' : i === 1 ? '#c32121' : '#e3e9ef'} />
				</g>
			</g>
		{/each}

		<!-- The snow drift they stand in (the snowman's part, then the presents'). -->
		<path d="M-78 112 L-78 102 q12 -8 26 -5 q14 -5 28 0 q12 -3 24 3 L0 112 Z" fill="#ffffff" />
		<path d="M-78 102 q12 -8 26 -5 q14 -5 28 0 q12 -3 24 3" fill="none" stroke="#cfdbe6" stroke-width="1.5" />
		<path d="M0 112 L0 100 q10 -8 24 -4 q14 -6 30 -1 q16 -6 32 -1 q16 -5 30 0 q14 -5 26 0 q10 -3 18 2 L160 112 Z" fill="#ffffff" />
		<path d="M0 100 q10 -8 24 -4 q14 -6 30 -1 q16 -6 32 -1 q16 -5 30 0 q14 -5 26 0 q10 -3 18 2" fill="none" stroke="#cfdbe6" stroke-width="1.5" />
	</svg>
{/if}

<style>
	.octane-presents {
		position: fixed;
		right: 10px;
		bottom: 0;
		width: 222px;
		height: auto;
		pointer-events: none;
		/* Over anything a theme puts in the corner, under the falling snow (it falls in front of them). */
		z-index: 2147482997;
		filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.25));
	}

	@media (max-width: 640px) {
		.octane-presents {
			width: 142px;
			right: 6px;
		}
	}

	.octane-present-hop {
		transform-box: view-box;
		animation: octane-present-hop 7s ease-in-out infinite;
	}

	/* Still most of the time, then two small hops. */
	@keyframes octane-present-hop {
		0%,
		82%,
		100% {
			transform: translateY(0);
		}
		86% {
			transform: translateY(-6px);
		}
		90% {
			transform: translateY(0);
		}
		93% {
			transform: translateY(-3px);
		}
		96% {
			transform: translateY(0);
		}
	}

	/* The snowman's right arm, from the shoulder: still most of the time, then a little wave. */
	.octane-snowman-wave {
		transform-box: view-box;
		transform-origin: -23px 52px;
		animation: octane-snowman-wave 9s ease-in-out 2s infinite;
	}

	@keyframes octane-snowman-wave {
		0%,
		78%,
		100% {
			transform: rotate(0deg);
		}
		82% {
			transform: rotate(-22deg);
		}
		86% {
			transform: rotate(6deg);
		}
		90% {
			transform: rotate(-22deg);
		}
		94% {
			transform: rotate(0deg);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.octane-present-hop,
		.octane-snowman-wave {
			animation: none;
		}
	}
</style>
