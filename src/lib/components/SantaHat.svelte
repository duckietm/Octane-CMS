<script lang="ts">
	import { onMount } from 'svelte';

	/**
	 * X-Mas: a Santa hat on the hotel's logo (housekeeping: Theme settings → Seasons), drawn by the root layout so it
	 * needs nothing from a theme. It finds the logo on the page as the picture that shows one of the logo addresses
	 * (a site design's, a theme's own, the site's) or that a theme marked with `data-octane-logo`, and sets the hat on
	 * its top-left corner, sized to it. It follows the logo when the page changes, scrolls (a sticky header) or
	 * resizes, and lets every click through to it. A theme that shows the hotel's name as text instead gets no hat.
	 */
	let { logos }: { logos: string[] } = $props();

	interface Hat {
		left: number;
		top: number;
		size: number;
	}

	let hats = $state<Hat[]>([]);

	/** An address as the browser resolves it, without its query (a cache number on one side only still matches). */
	const plain = (address: string) => {
		try {
			const url = new URL(address, location.href);
			return url.origin + url.pathname;
		} catch {
			return '';
		}
	};

	onMount(() => {
		const wanted = new Set(logos.filter(Boolean).map(plain).filter(Boolean));

		const place = () => {
			const found: Hat[] = [];
			for (const image of document.querySelectorAll<HTMLImageElement>('img')) {
				if (!image.hasAttribute('data-octane-logo') && !wanted.has(plain(image.currentSrc || image.src))) continue;
				const box = image.getBoundingClientRect();
				// Not shown (another breakpoint's copy, a closed menu) or not loaded yet.
				if (box.width < 8 || box.height < 8 || getComputedStyle(image).visibility === 'hidden') continue;
				// About the logo's height, within reason: a tall badge logo gets a hat, not a tent.
				const size = Math.max(28, Math.min(110, box.height * 0.95, box.width * 0.45));
				// On the logo's top-left corner. A logo at the very edge of the window (a fixed header) keeps its hat inside it;
				// one that scrolls away takes its hat along.
				const left = box.left - size * 0.22;
				const top = box.top - size * 0.58;
				found.push({ left: (box.left >= 0 ? Math.max(left, 0) : left) + window.scrollX, top: (box.top >= 0 ? Math.max(top, 2) : top) + window.scrollY, size });
			}
			const same = found.length === hats.length && found.every((hat, i) => Math.abs(hat.left - hats[i].left) < 0.5 && Math.abs(hat.top - hats[i].top) < 0.5 && hat.size === hats[i].size);
			if (!same) hats = found;
		};

		let queued = 0;
		const later = () => {
			if (queued) return;
			queued = requestAnimationFrame(() => {
				queued = 0;
				place();
			});
		};

		place();
		// The page changes (another page, a menu), pictures finish loading, the window resizes.
		const watcher = new MutationObserver(later);
		watcher.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'class', 'style'] });
		document.addEventListener('load', later, true);
		window.addEventListener('resize', later);
		// A scroll moves a logo in a sticky or fixed header: placed at once, so the hat never lags a frame behind it.
		window.addEventListener('scroll', place, { passive: true });

		return () => {
			cancelAnimationFrame(queued);
			watcher.disconnect();
			document.removeEventListener('load', later, true);
			window.removeEventListener('resize', later);
			window.removeEventListener('scroll', place);
		};
	});
</script>

{#each hats as hat, i (i)}
	<svg class="octane-santa-hat" style="left: {hat.left}px; top: {hat.top}px; width: {hat.size}px; height: {hat.size * 0.9}px" viewBox="0 0 100 90" aria-hidden="true">
		<g transform="rotate(-18 50 50)">
			<!-- The cap, flopping over to the right, with a darker fold. -->
			<path d="M14 66 C18 40 38 14 62 11 C78 9 90 20 91 36 L84 39 C82 30 76 26 70 29 C60 34 68 52 78 66 Z" fill="#d72631" />
			<path d="M62 11 C78 9 90 20 91 36 L84 39 C82 30 76 26 70 29 C66 31 64 36 65 42 C58 30 58 18 62 11 Z" fill="#a8161f" />
			<!-- The fur band and the pom-pom. -->
			<rect x="6" y="60" width="80" height="18" rx="9" fill="#ffffff" stroke="#d9dee3" stroke-width="1.5" />
			<path d="M14 64 Q24 61 34 64 T54 64 T74 64" fill="none" stroke="#e6eaee" stroke-width="2" stroke-linecap="round" />
			<circle cx="88" cy="40" r="9" fill="#ffffff" stroke="#d9dee3" stroke-width="1.5" />
		</g>
	</svg>
{/each}

<style>
	.octane-santa-hat {
		position: absolute;
		pointer-events: none;
		/* Over the logo, whatever a theme puts it in, and in front of the lights; under the snow. */
		z-index: 2147482999;
		filter: drop-shadow(0 2px 2px rgba(0, 0, 0, 0.25));
	}
</style>
