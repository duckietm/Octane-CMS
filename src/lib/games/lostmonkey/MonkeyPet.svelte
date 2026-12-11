<script lang="ts">
	import { onMount } from 'svelte';
	import { PET, petFrame, petPiece, petPosture, petPostureMs, petSheet, type PetDirection } from './pet';

	/**
	 * The monkey as the hotel's pet: its posture (std, mv, eat, slp…) played in a direction, a gesture over its head
	 * (hng, trd…) if any, and its shadow; its feet where it is placed. A posture that leads to another (slp-in, then
	 * slp) goes on to it once played. A still one (a portrait) shows the first frame of its posture.
	 */
	let { assets, colour, posture, direction, gesture = null, scale = 2, still = false }: { assets: string; colour: number; posture: string; direction: PetDirection; gesture?: string | null; scale?: number; still?: boolean } = $props();

	let picture = $state('');
	let now = $state(0);
	let playing = $state({ name: '', since: 0 });

	$effect(() => {
		let current = true;
		void petSheet(assets, colour).then((sheet) => {
			if (current) picture = sheet;
		});
		return () => (current = false);
	});

	// A new posture starts from its first frame.
	$effect(() => {
		playing = { name: posture, since: performance.now() };
	});

	onMount(() => {
		if (still) return;
		let frame = 0;
		const loop = () => {
			now = performance.now();
			const shown = petPosture(playing.name);
			if (shown.then && now - playing.since >= petPostureMs(playing.name)) playing = { name: shown.then, since: now };
			frame = requestAnimationFrame(loop);
		};
		frame = requestAnimationFrame(loop);
		return () => cancelAnimationFrame(frame);
	});

	const id = $derived(petFrame(playing.name, now - playing.since));
	const body = $derived(picture ? (petPiece(picture, `a_${direction}_${id}`, scale) ?? petPiece(picture, `a_${direction}_0`, scale)) : null);
	const shadow = $derived(picture && !playing.name.startsWith('slp') ? petPiece(picture, `sd_${direction}_0`, scale) : null);
	const over = $derived(picture && gesture && gesture in PET.gestures ? petPiece(picture, `b_${direction}_${PET.gestures[gesture]}`, scale) : null);
</script>

<span class="lm-pet" aria-hidden="true">
	{#if shadow}<span class="lm-pet__piece is-shadow" style={shadow}></span>{/if}
	{#if body}<span class="lm-pet__piece" style={body}></span>{/if}
	{#if over}<span class="lm-pet__piece" style={over}></span>{/if}
</span>
