<script lang="ts">
	import type { SpriteSheet } from './sprites';

	/**
	 * One frame of a sprite sheet, or an animation of several, scaled to the size its CSS gives it (like the games'
	 * own SVG pictures). The outer SVG keeps the frame's shape; the inner one cuts the frame out of the sheet, so the
	 * frames next to it never show at the edges.
	 */
	let { sheet, frames, fps = 18, loop = false, class: className = '' }: { sheet: SpriteSheet; frames: string | string[]; fps?: number; loop?: boolean; class?: string } = $props();

	const names = $derived((Array.isArray(frames) ? frames : [frames]).filter((name) => sheet.frames.has(name)));
	let index = $state(0);

	$effect(() => {
		index = 0;
		if (names.length < 2) return;
		const count = names.length;
		const timer = setInterval(() => {
			if (index + 1 < count) index++;
			else if (loop) index = 0;
			else clearInterval(timer);
		}, 1000 / fps);
		return () => clearInterval(timer);
	});

	const frame = $derived(sheet.frames.get(names[Math.min(index, names.length - 1)] ?? ''));
</script>

{#if frame}
	<svg class={className} viewBox={`0 0 ${frame.w} ${frame.h}`} aria-hidden="true">
		<!-- Its size inline: the games style their pictures with `svg` rules, which would reach this inner one too. -->
		<svg width={frame.w} height={frame.h} style:width={`${frame.w}px`} style:height={`${frame.h}px`} style:transform="none" viewBox={`${frame.x} ${frame.y} ${frame.w} ${frame.h}`}>
			<image href={sheet.url} width={sheet.width} height={sheet.height} preserveAspectRatio="none" />
		</svg>
	</svg>
{/if}
