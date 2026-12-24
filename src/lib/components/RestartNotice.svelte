<script lang="ts">
	import { useTranslator } from '#lib/i18n.ts';

	/**
	 * On the games pages: a countdown when staff announced a restart of the website (housekeeping: System), so nobody
	 * loses a match by surprise. A popover: it shows over a game that is full screen too.
	 */
	const t = useTranslator();
	const ASK_MS = 15_000;

	let box: HTMLElement | undefined = $state();
	/** The restart by this computer's clock (null: none announced). */
	let at = $state<number | null>(null);
	let now = $state(0);
	const left = $derived(at === null ? 0 : Math.max(0, Math.ceil((at - now) / 1000)));
	const clock = $derived(`${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`);

	$effect(() => {
		let timer: ReturnType<typeof setTimeout>;
		let gone = false;
		const ask = async () => {
			if (!document.hidden) {
				try {
					const response = await fetch('/api/games/restart');
					if (response.ok) {
						const answer = (await response.json()) as { at: number | null; now: number };
						now = Date.now();
						at = answer.at === null ? null : now + answer.at - answer.now;
					}
				} catch {
					// The website is restarting, or the connection is gone: what is shown stays.
				}
			}
			if (!gone) timer = setTimeout(ask, ASK_MS);
		};
		void ask();
		return () => {
			gone = true;
			clearTimeout(timer);
		};
	});

	$effect(() => {
		if (at === null) return;
		const timer = setInterval(() => (now = Date.now()), 500);
		return () => clearInterval(timer);
	});

	$effect(() => {
		if (!box) return;
		// Opened again when a game goes full screen: what came last lies on top.
		const show = () => {
			if (box?.matches(':popover-open')) box.hidePopover();
			box?.showPopover?.();
		};
		show();
		document.addEventListener('fullscreenchange', show);
		return () => document.removeEventListener('fullscreenchange', show);
	});
</script>

{#if at !== null}
	<div class="restart-notice" popover="manual" role="status" bind:this={box}>
		{#if left > 0}
			<strong aria-hidden="true">{clock}</strong>
			<span>{t()('The website restarts soon. Finish your game: new games are closed.')}</span>
		{:else}
			<span>{t()('The website restarts any moment now.')}</span>
		{/if}
	</div>
{/if}

<style>
	.restart-notice {
		position: fixed;
		inset: calc(env(safe-area-inset-top, 0px) + 8px) 0 auto;
		width: fit-content;
		max-width: calc(100vw - 16px);
		margin: 0 auto;
		padding: 8px 14px;
		border: 2px solid #7a4a00;
		border-radius: 8px;
		background: #ffd75e;
		color: #3a2400;
		font-size: 14px;
		line-height: 1.35;
		box-shadow: 0 4px 14px rgb(0 0 0 / 0.35);
		/* A click goes to the game underneath. */
		pointer-events: none;
	}
	.restart-notice:popover-open {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	strong {
		font-size: 18px;
		font-variant-numeric: tabular-nums;
	}
</style>
