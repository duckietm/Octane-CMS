<script lang="ts">
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import { useTranslator } from '#lib/i18n.ts';
	import { forgetOff, radio } from '#lib/radio.svelte.ts';
	import type { LayoutData } from '#lib/theme.ts';

	/**
	 * Keeps the website's radio going from page to page (root layout) and shows a small player at the bottom, on pages
	 * without the DJ booth. Silent in the games, which have their own music, and gone in the game and housekeeping.
	 */
	let { site, consented, guest }: { site: LayoutData['siteRadio']; consented: boolean; guest: boolean } = $props();
	const t = useTranslator();
	const path = $derived(page.url.pathname);
	const elsewhere = $derived(/^\/(game|housekeeping)(\/|$)/.test(path));
	const quiet = $derived(/^\/games\/(?!highscores)/.test(path));
	const booth = $derived(path === '/user/me' || path === '/community/radio');
	const pressed = $derived(radio.on && !radio.waiting);

	$effect(() => {
		if (guest) forgetOff();
	});
	$effect(() => {
		const data = elsewhere ? null : site;
		const silent = quiet;
		untrack(() => radio.sync(data, silent));
	});
</script>

{#if site && radio.used && radio.station && !elsewhere && !quiet && !booth}
	<aside class={['rd', radio.playing && 'is-playing', !consented && 'is-up']} style:--rd-hue={(radio.station.id * 137 + 185) % 360} aria-label={t()('Radio')} data-radio-ui>
		<button type="button" class="rd-play" onclick={() => radio.toggle()} aria-label={pressed ? t()('Stop the radio') : t()('Play the radio')} title={pressed ? t()('Stop the radio') : t()('Play the radio')}>
			<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d={pressed ? 'M5 5h10v10H5z' : 'M6 3.5v13l11-6.5z'} /></svg>
		</button>
		<a href="/community/radio">
			<strong>{radio.live ? radio.live.title : radio.station.name}</strong>
			<span>{#if radio.failed}{t()('This station can not be played right now.')}{:else if radio.away}{t()('Playing in another window')}{:else if radio.live}<b>{t()('Live')}</b> {radio.live.dj ? `DJ ${radio.live.dj}` : radio.station.name}{:else}{radio.station.genre ?? t()('Radio')}{/if}</span>
		</a>
		<span class="rd-eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
		<button type="button" class="rd-close" onclick={() => radio.dismiss()} aria-label={t()('Stop and close the radio')} title={t()('Stop and close the radio')}>&times;</button>
	</aside>
{/if}

<style>
	.rd {
		--rd-a: hsl(var(--rd-hue) 100% 62%);
		--rd-b: hsl(calc(var(--rd-hue) + 75) 95% 62%);
		position: fixed;
		bottom: 14px;
		left: 50%;
		/* Over what a theme puts on top, under the falling snow. */
		z-index: 2147482998;
		display: flex;
		align-items: center;
		gap: 10px;
		width: min(320px, calc(100vw - 28px));
		padding: 7px;
		border-radius: 999px;
		background: #120c22;
		color: #fff;
		font-size: 13px;
		line-height: 1.25;
		box-shadow:
			inset 0 0 0 1px var(--rd-a),
			0 8px 26px -4px color-mix(in srgb, var(--rd-a) 60%, #000);
		transform: translateX(-50%);
		animation: rd-in 0.45s cubic-bezier(0.2, 0.9, 0.3, 1.2);
	}
	/* The cookie banner is still there: over it, not on it. */
	.rd.is-up {
		z-index: 60;
	}
	.rd button {
		display: grid;
		flex: none;
		place-items: center;
		width: 40px;
		height: 40px;
		margin: 0;
		padding: 0;
		border: 0;
		border-radius: 50%;
		cursor: pointer;
	}
	.rd :is(button, a):focus-visible {
		outline: 2px solid #fff;
		outline-offset: 2px;
	}
	.rd-play {
		background: linear-gradient(135deg, var(--rd-a), var(--rd-b));
		color: #0b0716;
	}
	.rd-play svg {
		width: 19px;
		height: 19px;
	}
	.rd-close {
		background: #2a2140;
		color: #fff;
		font-size: 20px;
	}
	.rd-close:hover {
		background: #3a2e58;
	}
	.rd a {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
		color: #fff !important;
		text-decoration: none;
	}
	.rd a strong,
	.rd a span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.rd a span {
		color: #c9c1dc;
		font-size: 12px;
	}
	.rd a b {
		padding: 0 6px;
		border-radius: 999px;
		background: #d4144f;
		color: #fff;
	}
	.rd-eq {
		display: flex;
		align-items: flex-end;
		gap: 2px;
		height: 18px;
	}
	.rd-eq i {
		width: 3px;
		height: 100%;
		border-radius: 2px;
		background: var(--rd-a);
		transform: scaleY(0.2);
		transform-origin: bottom;
	}
	.is-playing .rd-eq i {
		animation: rd-bar 0.5s ease-in-out infinite alternate;
	}
	.is-playing .rd-eq i:nth-child(2) {
		animation-duration: 0.38s;
	}
	.is-playing .rd-eq i:nth-child(3) {
		animation-duration: 0.62s;
	}
	.is-playing .rd-eq i:nth-child(4) {
		animation-duration: 0.44s;
	}
	@keyframes rd-bar {
		to {
			transform: scaleY(1);
		}
	}
	@keyframes rd-in {
		from {
			opacity: 0;
			transform: translate(-50%, 60px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.rd,
		.rd i {
			animation: none !important;
		}
	}
</style>
