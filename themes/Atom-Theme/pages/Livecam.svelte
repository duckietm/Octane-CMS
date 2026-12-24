<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';
	import { enterFull, exitFull, type FullMode } from '#lib/games/fullscreen.ts';
	import type { LivecamData } from '#lib/theme.ts';

	/**
	 * The hotel livecam (one page for every theme; it brings its own colours): a screen that shows the hotel's rooms,
	 * watch-only. It starts on a click, so opening the page costs a phone no download and the emulator no ticket.
	 */
	let { data }: { data: LivecamData } = $props();
	const translate = useTranslator();
	const t = $derived(translate());

	let screen = $state<HTMLElement>();
	let watching = $state(false);
	let fullMode = $state<FullMode | null>(null);

	const leaveFull = () => {
		exitFull(fullMode);
		fullMode = null;
	};
	const toggleFull = async () => {
		if (fullMode) leaveFull();
		else if (screen) fullMode = await enterFull(screen, true);
	};
	const stop = () => {
		leaveFull();
		watching = false;
	};

	// Out of full screen with the browser's own button or Escape, and never left behind on the next page.
	$effect(() => {
		const changed = () => {
			if (fullMode === 'browser' && !document.fullscreenElement) fullMode = null;
		};
		document.addEventListener('fullscreenchange', changed);
		return () => document.removeEventListener('fullscreenchange', changed);
	});
	$effect(() => () => exitFull(fullMode));
</script>

<svelte:head><title>{t('Livecam')} - {data.site.hotelName}</title></svelte:head>
<svelte:window onkeydown={(event) => event.key === 'Escape' && fullMode === 'page' && leaveFull()} />

<section class="lc col-span-12">
	<header class="lc-head">
		<h1>{t('Livecam')}</h1>
		<p>{t('See what is happening in the hotel right now. You only watch: to join in, enter the hotel.')}</p>
	</header>

	<div class={['lc-screen', fullMode === 'page' && 'is-full']} bind:this={screen}>
		{#if watching}
			<p class="lc-wait" role="status">{t('Loading...')}</p>
			<iframe class="lc-frame" title={t('Livecam')} src="/game/livecam" allow="fullscreen"></iframe>
			{#if fullMode}
				<button type="button" class="lc-close" aria-label={t('Exit full screen')} title={t('Exit full screen')} onclick={leaveFull}>✕</button>
			{/if}
		{:else}
			<button type="button" class="lc-start" onclick={() => (watching = true)}>
				<span class="lc-play" aria-hidden="true"></span>
				{t('Start the livecam')}
			</button>
		{/if}
	</div>

	<div class="lc-bar">
		{#if watching}
			<button type="button" class="lc-btn" onclick={toggleFull}>{t('Full screen')}</button>
			<button type="button" class="lc-btn" onclick={stop}>{t('Stop the livecam')}</button>
		{/if}
		<a class="lc-btn lc-btn--go" href="/game/nitro" target="_blank" rel="noopener">{t('Enter the hotel')}</a>
	</div>
</section>

<style>
	.lc {
		min-width: 0;
		overflow: hidden;
		border: 2px solid #1d1d1d;
		border-radius: 10px;
		background: #f3f1ea;
		color: #1d1d1d;
		font-size: 14px;
	}
	.lc-head {
		padding: 14px 16px;
		background: linear-gradient(180deg, #2f7fc0, #174a7c);
		color: #fff;
	}
	.lc-head h1 {
		margin: 0;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font-size: 20px;
		font-weight: 900;
		line-height: 1.2;
		text-transform: none;
	}
	.lc-head p {
		margin: 4px 0 0;
		color: inherit;
	}
	.lc-screen {
		position: relative;
		width: 100%;
		height: clamp(260px, 62vh, 720px);
		background: #0b1622;
	}
	.lc-screen.is-full {
		position: fixed;
		inset: 0;
		z-index: 100000;
		height: auto;
	}
	.lc-screen:fullscreen {
		height: 100%;
	}
	.lc-frame {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		border: 0;
	}
	.lc-wait {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		margin: 0;
		color: #fff;
	}
	.lc-close {
		position: absolute;
		top: calc(8px + env(safe-area-inset-top));
		right: calc(8px + env(safe-area-inset-right));
		width: 44px;
		height: 44px;
		border: 2px solid #fff;
		border-radius: 8px;
		background: rgba(0, 0, 0, 0.7);
		color: #fff;
		font-size: 18px;
		cursor: pointer;
	}
	.lc-start {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 14px;
		width: 100%;
		border: 0;
		background: radial-gradient(circle at 50% 45%, #24557f, #0b1622 70%);
		color: #fff;
		font: inherit;
		font-size: 18px;
		font-weight: 700;
		cursor: pointer;
	}
	.lc-play {
		display: grid;
		place-items: center;
		width: 76px;
		height: 76px;
		border: 3px solid #fff;
		border-radius: 50%;
		background: #57a93b;
	}
	.lc-play::after {
		content: '';
		margin-left: 6px;
		border-style: solid;
		border-width: 15px 0 15px 25px;
		border-color: transparent transparent transparent #fff;
	}
	.lc-start:hover .lc-play {
		background: #68c348;
	}
	.lc-start:focus-visible,
	.lc-btn:focus-visible,
	.lc-close:focus-visible {
		outline: 3px solid #ffcc2e;
		outline-offset: -3px;
	}
	.lc-bar {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		padding: 12px 16px;
	}
	.lc-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: 44px;
		padding: 0 16px;
		border: 2px solid #1d1d1d;
		border-radius: 8px;
		background: #fff;
		color: #1d1d1d !important;
		font: inherit;
		font-weight: 700;
		text-decoration: none;
		cursor: pointer;
	}
	.lc-btn--go {
		margin-left: auto;
		background: #2f7d1f;
		color: #fff !important;
	}
</style>
