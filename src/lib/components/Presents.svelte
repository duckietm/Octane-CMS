<script lang="ts">
	import { onMount } from 'svelte';

	/**
	 * X-Mas presents (housekeeping: Theme settings → Seasons): a pile of wrapped presents, a gingerbread house with a
	 * penguin sledding next to it, a snowman, a Christmas tree and a reindeer pulling Santa's sleigh, on a snow drift in
	 * the bottom right corner of the window, drawn by the root layout under the falling snow, so every theme has them.
	 * Clicks go through them. Until the visitor answered the cookie banner they wait, so they never cover its buttons.
	 * Now and then the small present hops, the penguin slides down its hill, the snowman waves and the reindeer nods (the
	 * sleigh's bell jingles and Santa bounces); the tree twinkles and the house smokes. Visitors who asked their system
	 * for less motion get it all standing still.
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
	// The tree's baubles, top to bottom.
	const baubles = [
		{ x: -116, y: 24, r: 2.6, fill: '#e23b3b' },
		{ x: -104, y: 33, r: 2.6, fill: '#2f86e0' },
		{ x: -122, y: 49, r: 3, fill: '#ffcf3f' },
		{ x: -106, y: 58, r: 3, fill: '#e23b3b' },
		{ x: -97, y: 47, r: 2.6, fill: '#ffffff' },
		{ x: -129, y: 76, r: 3.2, fill: '#2f86e0' },
		{ x: -114, y: 84, r: 3.2, fill: '#ffcf3f' },
		{ x: -98, y: 74, r: 3.2, fill: '#e23b3b' }
	];
</script>

{#if ready && (consented || answered)}
	<svg class="octane-presents" viewBox="-300 -8 606 120" aria-hidden="true">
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

		<!-- A sleigh, to the left of the reindeer that pulls it, with Santa at the reins, a sack and a present on board. -->
		<g class="octane-sleigh">
			<!-- The traces to the reindeer's harness; they run under its body. -->
			<path d="M-226 70 Q-214 76 -196 67" stroke="#5a2a10" stroke-width="1.8" fill="none" />
			<!-- Runners on struts, curling up at the front. -->
			<path d="M-282 88 L-282 98 M-263 88 L-263 98 M-244 88 L-244 98" stroke="#c89300" stroke-width="2.5" />
			<path d="M-294 98 L-236 98 Q-220 98 -219 87 Q-218 78 -226 79 Q-231 81 -228 85" stroke="#e0a800" stroke-width="3" stroke-linecap="round" fill="none" />
			<!-- What it carries: a full sack at the back and a green present at the front, sticking out of the body. -->
			<ellipse cx="-281" cy="52" rx="10" ry="13" fill="#a5703c" />
			<path d="M-285 39.5 q4 -6 8 0" stroke="#7a4d29" stroke-width="2.4" stroke-linecap="round" fill="none" />
			<path d="M-289 43 q5 -3 10 -2 q5 1 7 5" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" fill="none" />
			<rect x="-236" y="59" width="10" height="10" rx="1.2" fill="#23ad59" />
			<rect x="-232" y="59" width="2.2" height="10" fill="#ffcf3f" />
			<path d="M-231 59 q-4 -4 -5.5 -1 q2.5 1.6 5.5 1 q4 -4 5.5 -1 q-2.5 1.6 -5.5 1" fill="#ffcf3f" />
			<!-- The reins, from Santa's mitten to the reindeer's harness; they run under its body too. -->
			<path d="M-239 60 Q-218 64 -197 57" stroke="#5a2a10" stroke-width="1.4" fill="none" />
			<!-- Santa, sitting in the middle and facing the reindeer; he gives a little jolly bounce now and then. -->
			<g class="octane-santa">
				<ellipse cx="-257" cy="58" rx="12.5" ry="13" fill="#d72631" />
				<rect x="-259" y="46" width="4.5" height="24" fill="#ffffff" />
				<rect x="-269" y="61" width="25" height="4" fill="#2b2b2b" />
				<rect x="-259.5" y="60.5" width="5.5" height="5" rx="1" fill="none" stroke="#ffcf3f" stroke-width="1.3" />
				<!-- His arm reaches forward with the reins. -->
				<path d="M-249 51 Q-243 55 -240 59" stroke="#c11f2a" stroke-width="6" stroke-linecap="round" fill="none" />
				<path d="M-243.5 55.5 L-241 53" stroke="#ffffff" stroke-width="3" stroke-linecap="round" />
				<circle cx="-239" cy="60" r="2.8" fill="#2b2b2b" />
				<!-- Face, beard and moustache. -->
				<circle cx="-256" cy="37" r="7.5" fill="#f6c9a4" />
				<path d="M-264 37 Q-265 50 -256 54 Q-247 50 -248 37 Q-252 43 -256 43 Q-260 43 -264 37 Z" fill="#ffffff" />
				<path d="M-256 40.5 q-3 -2 -6 0.5 q3 1.5 6 -0.5 q3 -2 6 0.5 q-3 1.5 -6 -0.5" fill="#f1f1f1" stroke="#dfe6ec" stroke-width="0.6" />
				<circle cx="-256" cy="39" r="1.7" fill="#ee9a8a" />
				<circle cx="-259" cy="35.5" r="1.1" fill="#2b2b2b" />
				<circle cx="-253" cy="35.5" r="1.1" fill="#2b2b2b" />
				<circle cx="-261" cy="39" r="1.6" fill="#f29a9a" opacity="0.6" />
				<circle cx="-251" cy="39" r="1.6" fill="#f29a9a" opacity="0.6" />
				<!-- His hat flops back, with a pom-pom. -->
				<path d="M-263.5 32 C-263 20 -251 18 -248.5 32 Z" fill="#d72631" />
				<path d="M-258 21 Q-267 17 -271 25" stroke="#d72631" stroke-width="4.5" stroke-linecap="round" fill="none" />
				<circle cx="-271" cy="26" r="3.2" fill="#ffffff" />
				<rect x="-265" y="30" width="18" height="4.5" rx="2.2" fill="#ffffff" />
			</g>
			<!-- The body: a high curled back, dipping to a low front. -->
			<path d="M-290 46 L-290 80 Q-290 90 -279 90 L-240 90 Q-225 90 -223 72 L-223 66 Q-238 72 -254 69 L-270 65 L-279 47 Q-284 40 -290 46 Z" fill="#c8202b" />
			<path d="M-290 80 Q-290 90 -279 90 L-240 90 Q-225 90 -223 72" fill="none" stroke="#000" stroke-opacity="0.15" stroke-width="3" />
			<path d="M-290 46 Q-284 40 -279 47 L-270 65 L-254 69 Q-238 72 -223 66" fill="none" stroke="#ffcf3f" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
			<circle cx="-289" cy="45" r="3.5" fill="#ffcf3f" />
			<path d="M-272 80 q4 -8 10 -3 q4 4 -1 6 q-3 0 -2 -3 M-252 80 q4 -8 10 -3 q4 4 -1 6 q-3 0 -2 -3" stroke="#ffcf3f" stroke-width="1.6" stroke-linecap="round" fill="none" />
			<!-- Snow on the back and the sack. -->
			<path d="M-293 46 q3 -6 8 -4 q4 0 6 5 q-7 -2 -14 -1z" fill="#ffffff" />
			<!-- A bell at the front, that jingles now and then. -->
			<g class="octane-sleigh-bell">
				<path d="M-223 66 L-223 70" stroke="#7a4d29" stroke-width="1.2" />
				<circle cx="-223" cy="72.5" r="3" fill="#ffcf3f" stroke="#e0a800" stroke-width="0.8" />
			</g>
		</g>

		<!-- A reindeer, to the left of the tree, looking at it. -->
		<g class="octane-reindeer">
			<!-- Legs and hooves, the far ones a little darker. -->
			<rect x="-191" y="72" width="4.5" height="28" rx="2" fill="#7a4d29" />
			<rect x="-169" y="72" width="4.5" height="28" rx="2" fill="#7a4d29" />
			<rect x="-198" y="72" width="5" height="28" rx="2" fill="#8f5d34" />
			<rect x="-176" y="72" width="5" height="28" rx="2" fill="#8f5d34" />
			<rect x="-198.5" y="97" width="6" height="4" rx="1" fill="#3a2414" />
			<rect x="-176.5" y="97" width="6" height="4" rx="1" fill="#3a2414" />
			<rect x="-191.5" y="97" width="5.5" height="4" rx="1" fill="#3a2414" />
			<rect x="-169.5" y="97" width="5.5" height="4" rx="1" fill="#3a2414" />
			<!-- Tail, body and belly. -->
			<ellipse cx="-205" cy="58" rx="4" ry="3" fill="#f3e6d4" transform="rotate(-30 -205 58)" />
			<ellipse cx="-182" cy="65" rx="23" ry="13" fill="#9a6a3f" />
			<ellipse cx="-181" cy="71" rx="15" ry="5.5" fill="#c99d6e" />
			<!-- The harness band that pulls the sleigh. -->
			<path d="M-196 53.5 Q-199 65 -196 76.5" stroke="#d72631" stroke-width="3.2" fill="none" />
			<!-- Neck with a red collar and a gold bell. -->
			<path d="M-171 62 L-163 38 L-153 41 L-158 66 Z" fill="#9a6a3f" />
			<path d="M-169.5 55 L-157.5 58" stroke="#d72631" stroke-width="4" stroke-linecap="round" />
			<circle cx="-163" cy="60.5" r="2.6" fill="#ffcf3f" stroke="#e0a800" stroke-width="0.8" />
			<!-- The head nods now and then. -->
			<g class="octane-reindeer-nod">
				<path d="M-157 31 L-161 18 L-167 12 M-161 18 L-157 11 M-163.5 15 L-169 17.5 M-152 31 L-150 17 L-145 11 M-150 17 L-154 10.5 M-148.5 14 L-143 15.5" stroke="#6b4423" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none" />
				<ellipse cx="-162" cy="32" rx="4.5" ry="2" fill="#8a5a32" transform="rotate(-25 -162 32)" />
				<ellipse cx="-155" cy="38" rx="9" ry="7.5" fill="#a8744a" />
				<ellipse cx="-146.5" cy="42" rx="6.5" ry="4.8" fill="#c99d6e" />
				<circle cx="-155" cy="35.5" r="1.5" fill="#2b2b2b" />
				<circle cx="-154.5" cy="35" r="0.5" fill="#ffffff" />
				<circle class="octane-reindeer-nose" cx="-141" cy="41" r="3" fill="#e0262f" />
			</g>
		</g>

		<!-- The Christmas tree, to the left of the snowman. -->
		<g class="octane-tree">
			<rect x="-117" y="88" width="10" height="14" rx="1" fill="#7a4a24" />
			<path d="M-112 36 L-84 92 Q-112 97 -140 92 Z" fill="#1f7a3a" />
			<path d="M-112 18 L-89 66 Q-112 71 -135 66 Z" fill="#23893f" />
			<path d="M-112 2 L-94 40 Q-112 44 -130 40 Z" fill="#299647" />
			<!-- Snow on the branch tips. -->
			<path d="M-140 92 q5 -4 10 -1 q6 -3 11 0 q6 -3 12 0 q6 -3 11 0 q6 -3 12 1 q-28 5 -56 0z" fill="#ffffff" />
			<path d="M-135 66 q5 -4 10 -1 q6 -3 11 0 q6 -3 11 0 q6 -3 11 1 q-22 4 -43 0z" fill="#ffffff" />
			<path d="M-130 40 q4 -3 9 -1 q5 -3 9 0 q5 -3 9 0 q5 -2 9 1 q-18 4 -36 0z" fill="#ffffff" />
			<!-- A garland and baubles. -->
			<path d="M-124 30 Q-112 38 -100 28 M-128 56 Q-112 64 -95 52 M-133 82 Q-112 92 -91 78" stroke="#ffcf3f" stroke-width="1.6" fill="none" stroke-dasharray="2 2.5" />
			{#each baubles as each, i (i)}
				<circle class="octane-tree-bauble" style="animation-delay: {i * 0.45}s" cx={each.x} cy={each.y} r={each.r} fill={each.fill} />
				<circle cx={each.x - each.r * 0.35} cy={each.y - each.r * 0.35} r={each.r * 0.3} fill="#ffffff" opacity="0.6" />
			{/each}
			<!-- The star on top. -->
			<g class="octane-tree-star" transform="translate(-112 1)">
				<path d="M0.0 -7.0 L1.8 -2.4 L6.7 -2.2 L2.9 0.9 L4.1 5.7 L0.0 3.0 L-4.1 5.7 L-2.9 0.9 L-6.7 -2.2 L-1.8 -2.4 Z" fill="#ffd23f" stroke="#e0a800" stroke-width="0.8" stroke-linejoin="round" />
			</g>
		</g>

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

		<!-- A gingerbread house, to the right of the presents, with warm lit windows and smoke from its chimney. -->
		<g class="octane-gingerbread">
			<!-- Smoke puffs rise from the chimney, one after the other. -->
			<circle class="octane-smoke" cx="213" cy="30" r="3.5" fill="#e9eef2" />
			<circle class="octane-smoke" style="animation-delay: -1.5s" cx="213" cy="30" r="3.5" fill="#e9eef2" />
			<circle class="octane-smoke" style="animation-delay: -3s" cx="213" cy="30" r="3.5" fill="#e9eef2" />
			<rect x="208" y="34" width="10" height="20" fill="#b8733a" />
			<rect x="206.5" y="32" width="13" height="4.5" rx="2" fill="#ffffff" />
			<!-- Walls and the gable. -->
			<rect x="170" y="62" width="52" height="38" rx="1" fill="#b8733a" />
			<path d="M171 63 L196 41 L221 63 Z" fill="#c4803f" />
			<path d="M170 92 q3.25 4 6.5 0 q3.25 4 6.5 0 q3.25 4 6.5 0 q3.25 4 6.5 0 q3.25 4 6.5 0 q3.25 4 6.5 0 q3.25 4 6.5 0 q3.25 4 6.5 0" stroke="#ffffff" stroke-width="1.6" fill="none" />
			<!-- A round gable window with a peppermint. -->
			<circle cx="196" cy="53" r="4.5" fill="#ffffff" />
			<path d="M196 48.5 L196 57.5 M191.5 53 L200.5 53 M192.8 49.8 L199.2 56.2 M199.2 49.8 L192.8 56.2" stroke="#e23b3b" stroke-width="1.4" />
			<!-- The roof: chocolate slabs with icing drips, sweets and snow on top. -->
			<path d="M162 66 L196 32 L230 66 L224 70 L196 42 L168 70 Z" fill="#6e3815" />
			<path d="M168 70 L196 42 L224 70" stroke="#ffffff" stroke-width="2.2" stroke-linejoin="round" fill="none" />
			<path d="M172 66 l0 3 M178 60 l0 4 M184 54 l0 3 M190 48 l0 4 M202 48 l0 4 M208 54 l0 3 M214 60 l0 4 M220 66 l0 3" stroke="#ffffff" stroke-width="2" stroke-linecap="round" />
			<path d="M162.5 65.5 L196 32.5 L229.5 65.5" stroke="#ffffff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" fill="none" />
			<circle cx="175" cy="60" r="2" fill="#e23b3b" />
			<circle cx="185" cy="50" r="2" fill="#23ad59" />
			<circle cx="196" cy="39" r="2" fill="#ffcf3f" />
			<circle cx="207" cy="50" r="2" fill="#2f86e0" />
			<circle cx="217" cy="60" r="2" fill="#e23b3b" />
			<!-- Two lit windows with icing frames. -->
			{#each [175, 207] as x (x)}
				<rect class="octane-gingerbread-window" {x} y="70" width="10" height="10" rx="1" fill="#ffd76a" />
				<rect {x} y="70" width="10" height="10" rx="1" fill="none" stroke="#ffffff" stroke-width="1.8" />
				<path d="M{x + 5} 70 L{x + 5} 80 M{x} 75 L{x + 10} 75" stroke="#ffffff" stroke-width="1" />
			{/each}
			<!-- The door, with a gold knob, between two candy canes. -->
			<path d="M190 100 L190 84 Q196 76 202 84 L202 100 Z" fill="#6b3414" stroke="#ffffff" stroke-width="1.5" stroke-linejoin="round" />
			<circle cx="199.5" cy="92" r="1.1" fill="#ffcf3f" />
			{#each [{ x: 186, hook: -1 }, { x: 206, hook: 1 }] as cane (cane.x)}
				<path d="M{cane.x} 100 L{cane.x} 86 q0 -4 {cane.hook * 3.5} -4 q{cane.hook * 3.5} 0 {cane.hook * 3.5} 3.5" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" fill="none" />
				<path d="M{cane.x} 100 L{cane.x} 86 q0 -4 {cane.hook * 3.5} -4 q{cane.hook * 3.5} 0 {cane.hook * 3.5} 3.5" stroke="#e23b3b" stroke-width="2.6" stroke-dasharray="2 2" fill="none" />
			{/each}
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

		<!-- The snow drift they stand in (the reindeer's part, the tree's, the snowman's, then the presents'). -->
		<path d="M-300 112 L-300 101 q12 -6 24 -3 q14 -5 28 0 q12 -4 24 2 L-216 112 Z" fill="#ffffff" />
		<path d="M-300 101 q12 -6 24 -3 q14 -5 28 0 q12 -4 24 2" fill="none" stroke="#cfdbe6" stroke-width="1.5" />
		<path d="M-216 112 L-216 101 q12 -6 24 -3 q12 -5 26 0 q12 -3 22 4 L-144 112 Z" fill="#ffffff" />
		<path d="M-216 101 q12 -6 24 -3 q12 -5 26 0 q12 -3 22 4" fill="none" stroke="#cfdbe6" stroke-width="1.5" />
		<path d="M-144 112 L-144 102 q10 -7 22 -4 q12 -5 24 0 q10 -3 20 4 L-78 112 Z" fill="#ffffff" />
		<path d="M-144 102 q10 -7 22 -4 q12 -5 24 0 q10 -3 20 4" fill="none" stroke="#cfdbe6" stroke-width="1.5" />
		<path d="M-78 112 L-78 102 q12 -8 26 -5 q14 -5 28 0 q12 -3 24 3 L0 112 Z" fill="#ffffff" />
		<path d="M-78 102 q12 -8 26 -5 q14 -5 28 0 q12 -3 24 3" fill="none" stroke="#cfdbe6" stroke-width="1.5" />
		<path d="M0 112 L0 100 q10 -8 24 -4 q14 -6 30 -1 q16 -6 32 -1 q16 -5 30 0 q14 -5 26 0 q10 -3 18 2 L160 112 Z" fill="#ffffff" />
		<path d="M0 100 q10 -8 24 -4 q14 -6 30 -1 q16 -6 32 -1 q16 -5 30 0 q14 -5 26 0 q10 -3 18 2" fill="none" stroke="#cfdbe6" stroke-width="1.5" />
		<path d="M160 112 L160 102 q12 -6 24 -3 q14 -5 28 0 q12 -4 22 3 L234 112 Z" fill="#ffffff" />
		<path d="M160 102 q12 -6 24 -3 q14 -5 28 0 q12 -4 22 3" fill="none" stroke="#cfdbe6" stroke-width="1.5" />

		<!-- A penguin on a sled, right of the gingerbread house, on a little snow hill it slides down now and then. -->
		<path d="M232 112 L232 104 Q238 101 246 101 L302 74 Q305 72.5 306 74 L306 112 Z" fill="#ffffff" />
		<path d="M232 104 Q238 101 246 101 L302 74 Q305 72.5 306 74" fill="none" stroke="#cfdbe6" stroke-width="1.5" />
		<!-- The slide is the CSS transform of the outer group; the inner one puts the sled on the slope. -->
		<g class="octane-penguin-slide">
			<g transform="translate(288 80.5) rotate(-25.7)">
				<!-- The sled: a red deck on runners that curl up at the front. -->
				<path d="M-11 -2 L-11 0 M0 -2 L0 0 M10 -2 L10 0" stroke="#8a5a32" stroke-width="1.6" />
				<path d="M14 0 L-14 0 Q-20 0 -20 -5 Q-20 -8 -17 -7.5" stroke="#8a5a32" stroke-width="2" stroke-linecap="round" fill="none" />
				<rect x="-15" y="-5.5" width="28" height="4" rx="1.5" fill="#d72631" />
				<!-- The penguin, sitting with its feet forward and a flipper up. -->
				<ellipse cx="-9" cy="-6.5" rx="3.5" ry="1.8" fill="#f28a1d" />
				<ellipse cx="1" cy="-15" rx="8.5" ry="10" fill="#23303d" />
				<ellipse cx="-1.5" cy="-13.5" rx="5.5" ry="7.5" fill="#ffffff" />
				<ellipse cx="8" cy="-24" rx="2.4" ry="6" transform="rotate(35 8 -24)" fill="#23303d" />
				<circle cx="0" cy="-27" r="6.5" fill="#23303d" />
				<ellipse cx="-2.5" cy="-26" rx="3.8" ry="3.6" fill="#ffffff" />
				<circle cx="-3.5" cy="-27" r="1.1" fill="#2b2b2b" />
				<path d="M-6 -25.5 L-10.5 -24.2 L-6 -23 Z" fill="#f28a1d" />
				<!-- A scarf, its end flying back, and a bobble hat. -->
				<rect x="-6" y="-22" width="13" height="3.4" rx="1.7" fill="#d72631" />
				<path d="M6 -21 q5 -1 9 -4 q-1 3 -8 6.5 Z" fill="#d72631" />
				<path d="M-6.5 -30 Q0 -41 6.5 -30 Z" fill="#2f86e0" />
				<rect x="-7" y="-31.5" width="14" height="3" rx="1.5" fill="#ffffff" />
				<circle cx="1.5" cy="-37.5" r="2.4" fill="#ffffff" />
			</g>
		</g>
	</svg>
{/if}

<style>
	.octane-presents {
		position: fixed;
		right: 10px;
		bottom: 0;
		width: 566px;
		height: auto;
		pointer-events: none;
		/* Over anything a theme puts in the corner, under the falling snow (it falls in front of them). */
		z-index: 2147482997;
		filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.25));
	}

	@media (max-width: 640px) {
		.octane-presents {
			width: 300px;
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

	/* The gingerbread house: smoke rising from its chimney and windows glowing like a fire inside. */
	/* The penguin waits at the top, slides down the hill, then is back at the top for the next go. */
	.octane-penguin-slide {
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
			transform: translate(-32px, 15.4px);
			opacity: 1;
		}
		85% {
			transform: translate(-32px, 15.4px);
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

	.octane-smoke {
		transform-box: fill-box;
		transform-origin: center;
		opacity: 0;
		animation: octane-smoke 4.5s ease-out infinite;
	}

	@keyframes octane-smoke {
		0% {
			transform: translate(0, 0) scale(0.6);
			opacity: 0;
		}
		20% {
			opacity: 0.85;
		}
		100% {
			transform: translate(-7px, -26px) scale(1.6);
			opacity: 0;
		}
	}

	.octane-gingerbread-window {
		animation: octane-hearth 2.8s ease-in-out infinite;
	}

	@keyframes octane-hearth {
		0%,
		100% {
			fill: #ffd76a;
		}
		50% {
			fill: #ffb347;
		}
	}

	/* Santa bounces, chuckling, when the bell jingles. */
	.octane-santa {
		animation: octane-santa 11s ease-in-out 4s infinite;
	}

	@keyframes octane-santa {
		0%,
		83%,
		95%,
		100% {
			transform: translateY(0);
		}
		86%,
		92% {
			transform: translateY(-2px);
		}
		89% {
			transform: translateY(0);
		}
	}

	/* The sleigh's bell swings when the reindeer nods. */
	.octane-sleigh-bell {
		transform-box: view-box;
		transform-origin: -223px 66px;
		animation: octane-sleigh-bell 11s ease-in-out 4s infinite;
	}

	@keyframes octane-sleigh-bell {
		0%,
		82%,
		100% {
			transform: rotate(0deg);
		}
		85% {
			transform: rotate(-24deg);
		}
		88% {
			transform: rotate(20deg);
		}
		91% {
			transform: rotate(-12deg);
		}
		94% {
			transform: rotate(0deg);
		}
	}

	/* The reindeer lowers its head to the tree now and then; its red nose glows. */
	.octane-reindeer-nod {
		transform-box: view-box;
		transform-origin: -160px 46px;
		animation: octane-reindeer-nod 11s ease-in-out 4s infinite;
	}

	@keyframes octane-reindeer-nod {
		0%,
		80%,
		100% {
			transform: rotate(0deg);
		}
		85%,
		91% {
			transform: rotate(14deg);
		}
		96% {
			transform: rotate(0deg);
		}
	}

	.octane-reindeer-nose {
		filter: drop-shadow(0 0 2.5px rgba(255, 60, 60, 0.95));
	}

	/* The star glows softly and the baubles twinkle one after another. */
	.octane-tree-star {
		filter: drop-shadow(0 0 3px rgba(255, 214, 80, 0.9));
	}

	.octane-tree-star path {
		transform-box: fill-box;
		transform-origin: center;
		animation: octane-tree-star 3s ease-in-out infinite;
	}

	@keyframes octane-tree-star {
		0%,
		100% {
			transform: scale(1);
		}
		50% {
			transform: scale(1.15);
		}
	}

	.octane-tree-bauble {
		animation: octane-tree-bauble 3.6s ease-in-out infinite;
	}

	@keyframes octane-tree-bauble {
		0%,
		100% {
			opacity: 1;
		}
		50% {
			opacity: 0.55;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.octane-smoke {
			animation: none;
			opacity: 0.6;
			transform: translate(-3px, -10px);
		}

		.octane-reindeer-nod,
		.octane-sleigh-bell,
		.octane-santa,
		.octane-gingerbread-window,
		.octane-penguin-slide,
		.octane-tree-star path,
		.octane-tree-bauble,
		.octane-present-hop,
		.octane-snowman-wave {
			animation: none;
		}
	}
</style>
