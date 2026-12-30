<script lang="ts">
	import { onMount } from 'svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { imageError } from '#lib/imageError.ts';
	import { LIDO, LIDO_CHEERS, LIDO_CUTS, LIDO_ENTRY_NAMES, LIDO_JURY, LIDO_REFUSALS, LIDO_SUITS, LIDO_TRICKS, LIDO_TRICK_NAMES, lidoTrickOf, type LidoAction, type LidoCheer, type LidoCut, type LidoDive, type LidoGoal, type LidoTrick, type LidoView } from './lidoDiving';
	import { CHEER_HEIGHT, CHEER_WIDTH, cheerPixels } from './lidoDivingCheers';
	import { LidoMotion, LidoStage } from './lidoDivingStage';
	import { enterFull, exitFull, touchScreen, type FullMode } from './fullscreen';
	import { playSynth, unlockSound, type Synth } from './sound';

	/**
	 * Lido Diving in the browser: the public pool of the hotel, where you walk around, change into swimwear, queue for
	 * the high board, dive and rate the others. The server decides everything (/api/games/lidodiving); this asks how
	 * things stand a few times a second and draws them (lidoDivingStage.ts), and sends where you walk and the keys of
	 * your dive: hold A or D (or an arrow) to run, Space to jump, W E A S D Z X for the tricks. On a phone or tablet
	 * there are big buttons under the thumbs, and the picture follows you.
	 */
	let { avatarImager }: { avatarImager: string } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const API = '/api/games/lidodiving';
	const CUT_NAMES: Record<LidoCut, string> = { swimsuit: 'Swimsuit', trunks: 'Swimming trunks' };

	const CHEER_NAMES: Record<LidoCheer, string> = { clap: 'Clap', wave: 'Wave', wow: 'Wow!' };

	const SOUNDS: Record<string, Synth[]> = {
		clap: Array.from({ length: 5 }, (_, index) => ({ wave: 'noise' as const, from: 1500 + (index % 2) * 400, ms: 60, volume: 0.13, delayMs: index * 120 })),
		wow: [{ wave: 'triangle', from: 420, to: 760, ms: 180, volume: 0.13 }, { wave: 'triangle', from: 760, to: 520, ms: 240, volume: 0.13, delayMs: 180 }],
		lift: [{ wave: 'sine', from: 880, ms: 160, volume: 0.2 }, { wave: 'sine', from: 660, ms: 260, volume: 0.2, delayMs: 170 }],
		jump: [{ wave: 'triangle', from: 180, to: 520, ms: 260, volume: 0.35 }],
		trick: [{ wave: 'square', from: 520, to: 780, ms: 80, volume: 0.08 }],
		counted: [{ wave: 'triangle', from: 990, ms: 90, volume: 0.18 }, { wave: 'triangle', from: 1320, ms: 130, volume: 0.18, delayMs: 80 }],
		splash: [{ wave: 'noise', from: 900, to: 250, ms: 700, volume: 0.7 }, { wave: 'noise', from: 2600, to: 1200, ms: 900, volume: 0.25, delayMs: 90 }],
		hurry: [{ wave: 'square', from: 740, ms: 90, volume: 0.1 }],
		sign: [{ wave: 'triangle', from: 700, ms: 70, volume: 0.15 }],
		cheer: Array.from({ length: 14 }, (_, index) => ({ wave: 'noise' as const, from: 1500 + (index % 4) * 350, ms: 70, volume: 0.22 - index * 0.012, delayMs: index * 75 })),
		great: [523, 659, 784, 1047].map((from, index) => ({ wave: 'triangle' as const, from, ms: index === 3 ? 420 : 130, volume: 0.22, delayMs: index * 120 }))
	};

	let view = $state<LidoView | null>(null);
	let problem = $state('');
	let busy = $state(false);
	let helpOpen = $state(false);
	let soundOn = $state(true);
	let shown = $state(true);
	let fullMode = $state<FullMode | null>(null);
	let touch = $state(false);
	/** The server's clock now, moved on with every picture. */
	let now = $state(0);
	/** Your own dive at this moment, as the buttons need it. */
	let yours = $state<Pick<LidoDive, 'phase' | 'tricks' | 'action'> | null>(null);
	let suit = $state<string>(LIDO_SUITS[0]);
	let cut = $state<LidoCut>('swimsuit');
	let running = $state(false);
	/** The seconds left to jump, once they are few. */
	let hurry = $state(0);
	/** Just cheered: the next in a moment. */
	let cheering = $state(false);
	let room: HTMLDivElement | undefined = $state();
	let canvas: HTMLCanvasElement | undefined = $state();
	let controls: HTMLDivElement | undefined = $state();

	let stage: LidoStage | null = null;
	const motion = new LidoMotion();
	const held = new Set<string>();
	/** How far the server's clock is ahead of this page's. */
	let ahead = 0;
	let revision = 0;
	let polling = false;
	let lastDive = 0;
	let lastRun = 0;
	let signs = 0;
	/** The newest cheer heard, and when a cheer last made a sound: a full pool is no wall of noise. */
	let cheered = 0;
	let cheeredAt = 0;

	const pool = $derived(view?.pool ?? null);
	const me = $derived(pool?.players.find((player) => player.id === view?.userId) ?? null);
	const place = $derived(pool && view ? pool.queue.indexOf(view.userId) + 1 : 0);
	const waits = $derived(place === 1 ? t('You are next!') : t('You are number :n in the queue.', { n: place }));
	/** Who stands in the queue, the first first. */
	const waiting = $derived((pool?.queue ?? []).flatMap((id) => pool?.players.find((player) => player.id === id) ?? []));
	const last = $derived(pool?.last ?? null);
	/** The points are out once all of the jury hold up their sign. */
	const judged = $derived(last !== null && now >= last.at + 1000 + LIDO_JURY.length * 350);
	const mine = $derived(last !== null && last.userId === view?.userId);
	const diverName = $derived(pool?.dive ? (pool.players.find((player) => player.id === pool.dive?.userId)?.name ?? '') : '');
	const diving = $derived(yours !== null && yours.phase !== 'splash');
	/** A phone held sideways has no room for the buttons under the pool: a dive takes the whole screen there. */
	let sideways = $state(false);
	const full = $derived(fullMode !== null || (touch && sideways && diving));
	const menu = $derived(helpOpen || (view !== null && !pool));

	const clock = () => performance.now() + ahead;
	const sound = (name: keyof typeof SOUNDS) => soundOn && playSynth(SOUNDS[name]);
	const head = (look: string) => `${avatarImager}${look}&headonly=1&direction=2&head_direction=3&gesture=sml&size=s`;

	const toggleSound = () => {
		soundOn = !soundOn;
		localStorage.setItem('lidodiving.sound', soundOn ? 'on' : 'off');
	};

	const toggleFull = async () => {
		if (fullMode) {
			exitFull(fullMode);
			fullMode = null;
		} else if (room) fullMode = await enterFull(room);
	};

	// ---- talking to the server

	const take = (next: LidoView, sentAt: number) => {
		const received = performance.now();
		if (view && next.now < view.now) return;
		const measured = next.now + Math.min(500, (received - sentAt) / 2) - received;
		// Slides to a better guess of the server's clock, so nothing jumps.
		ahead = view && Math.abs(measured - ahead) < 1000 ? ahead + (measured - ahead) * 0.1 : measured;
		const before = pool;
		view = next;

		const dive = next.pool?.dive ?? null;
		if (dive && dive.id !== before?.dive?.id) {
			if (dive.userId === next.userId) {
				revision = 0;
				sound('lift');
			}
		}
		if (dive?.phase === 'splash' && dive.id !== lastDive) {
			lastDive = dive.id;
			signs = 0;
			if (next.pool?.players.some((player) => player.id === next.userId && player.area === 'diving')) sound('splash');
		}
		const here = next.pool?.players.find((player) => player.id === next.userId)?.area;
		const newest = (next.pool?.players ?? []).filter((player) => player.area === here && player.cheer && player.cheer.at > cheered).sort((one, other) => other.cheer!.at - one.cheer!.at)[0]?.cheer;
		if (newest) {
			cheered = newest.at;
			if (newest.kind !== 'wave' && performance.now() - cheeredAt > 700) {
				cheeredAt = performance.now();
				sound(newest.kind);
			}
		}
		const counted = before?.dive && dive?.id === before.dive.id && dive.userId === next.userId ? dive.tricks.length - before.dive.tricks.length : 0;
		if (counted > 0) sound('counted');
		motion.take(dive, next.pool?.tick ?? next.now, clock(), dive?.userId === next.userId);
	};

	const send = async (action: LidoAction | null, extra: Record<string, unknown> = {}): Promise<boolean> => {
		const sentAt = performance.now();
		const response = await fetch(API, action ? { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ action, ...extra }) } : { headers: { accept: 'application/json' } });
		const answer = await response.json().catch(() => null);
		if (response.ok && answer) {
			take(answer, sentAt);
			return true;
		}
		if (response.status === 401) problem = 'Your session has expired. Reload the page and try again.';
		else if (response.status === 409 && answer?.refused) problem = LIDO_REFUSALS[answer.refused] ?? 'Something went wrong, try again.';
		else if (response.status !== 429) problem = 'Something went wrong, try again.';
		return false;
	};

	const ask = async () => {
		if (polling) return;
		polling = true;
		try {
			await send(null);
		} catch {
			// Asked again in a moment.
		} finally {
			polling = false;
		}
	};

	/** A button: one at a time, the others wait for it. */
	const act = async (action: LidoAction, extra: Record<string, unknown> = {}) => {
		if (busy) return;
		busy = true;
		problem = '';
		try {
			await send(action, extra);
		} catch {
			problem = 'Something went wrong, try again.';
		} finally {
			busy = false;
		}
	};

	const go = (to: LidoGoal) => act('go', { to });

	/** Next to what else you do: it does not wait for a button, nor hold one up. */
	const cheer = (kind: LidoCheer) => {
		if (cheering) return;
		cheering = true;
		setTimeout(() => (cheering = false), LIDO.cheerEveryMs + 100);
		void send('cheer', { kind }).catch(() => undefined);
	};

	// ---- the keys of the dive

	/**
	 * The tricks are sent one after the other, so that they arrive in their order. Running (numbered, the newest counts)
	 * and the jump wait for nothing: on a slow connection the jump would come long after the end of the board.
	 */
	let line: Promise<unknown> = Promise.resolve();
	const tell = (action: 'run' | 'key', extra: Record<string, unknown>) => {
		if (action === 'run') void send(action, extra).catch(() => undefined);
		else line = (extra.key === 'space' ? send(action, extra) : line.then(() => send(action, extra))).catch(() => undefined);
	};

	const run = (pressed: boolean) => {
		if (motion.held === pressed) return;
		motion.hold(pressed, clock());
		running = pressed;
		if (!diving) return;
		lastRun = performance.now();
		tell('run', { pressed, revision: ++revision });
	};

	const letGo = () => {
		held.clear();
		run(false);
	};

	const press = (key: 'space' | LidoTrick) => {
		const dive = motion.now(clock());
		if (!yours || !dive || dive.userId !== view?.userId) return;
		const before = dive.action;
		motion.press(key, clock());
		if (motion.now(clock())?.action !== before) sound(key === 'space' ? 'jump' : 'trick');
		tell('key', { key });
	};

	/** A finger down on a button (a second finger beside a held one makes no click); a keyboard still clicks it. */
	const pushed = (event: PointerEvent, key: 'space' | LidoTrick) => {
		if (event.button !== 0) return;
		event.preventDefault();
		press(key);
	};
	const runDown = (event: PointerEvent) => {
		if (event.button !== 0) return;
		event.preventDefault();
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		held.add('finger');
		run(true);
	};
	const runUp = () => {
		held.delete('finger');
		if (!held.size) run(false);
	};

	// ---- walking

	const tap = (event: PointerEvent) => {
		if (event.button !== 0 || !stage || !me || diving) return;
		const spot = stage.tileAt(event.clientX, event.clientY);
		if (!spot) return;
		if (spot.door) void go('door');
		else if (spot.tile[0] === 26 && spot.tile[1] === 4 && me.area === 'diving') void go('dive');
		else void act('move', { x: spot.tile[0], y: spot.tile[1] });
	};
	const hover = (event: PointerEvent) => {
		if (stage && event.pointerType === 'mouse') stage.hover = me && !diving ? (stage.tileAt(event.clientX, event.clientY)?.tile ?? null) : null;
	};

	// ---- the swimmers on the buttons, drawn by the stage

	const portraits = new Map<HTMLCanvasElement, () => { action: string; up: boolean; suit: string; cut: LidoCut }>();
	const portrait = (of: () => { action: string; up?: boolean; suit?: string; cut?: LidoCut }) => (element: HTMLCanvasElement) => {
		portraits.set(element, () => ({ up: true, suit: me?.suit ?? suit, cut: me?.cut ?? cut, ...of() }));
		return () => void portraits.delete(element);
	};

	const pick = (colour: string, kind: LidoCut) => {
		suit = colour;
		cut = kind;
		localStorage.setItem('lidodiving.suit', JSON.stringify([suit, cut]));
	};

	$effect(() => {
		if (!problem) return;
		const timer = setTimeout(() => (problem = ''), 4000);
		return () => clearTimeout(timer);
	});

	// Your turn: the pool comes into view on a phone.
	$effect(() => {
		if (diving && touch && !full) room?.scrollIntoView({ block: 'center' });
	});
	// And after a dive that took the whole screen, the jury.
	let dived = false;
	$effect(() => {
		if (dived && !diving && touch && sideways && !full) canvas?.scrollIntoView({ block: 'center' });
		dived = diving;
	});

	onMount(() => {
		let stopped = false;
		let timer: ReturnType<typeof setTimeout>;
		let raf = 0;
		let painted = 0;

		soundOn = localStorage.getItem('lidodiving.sound') !== 'off';
		try {
			const [colour, kind] = JSON.parse(localStorage.getItem('lidodiving.suit') ?? '[]');
			if (LIDO_SUITS.includes(colour)) suit = colour;
			if (LIDO_CUTS.includes(kind)) cut = kind;
		} catch {
			// Not ours: the first of each.
		}
		touch = touchScreen();
		const flat = matchMedia('(orientation: landscape) and (max-height: 560px)');
		const turned = () => (sideways = flat.matches);
		turned();
		flat.addEventListener('change', turned);
		stage = new LidoStage(canvas!, avatarImager);

		const loop = async () => {
			await ask();
			if (stopped) return;
			// Quick while somebody dives, calm around the pool, slow while nobody looks.
			const wait = !shown || document.hidden ? 12_000 : pool?.dive ? 140 : pool ? 300 : 4000;
			timer = setTimeout(loop, wait);
		};

		const frame = () => {
			raf = requestAnimationFrame(frame);
			if (!view || !stage || document.hidden || !shown) return;
			const at = clock();
			now = at;
			const dive = motion.now(at);
			const own = dive?.userId === view.userId ? dive : null;
			if (yours?.phase !== own?.phase || yours?.action !== own?.action || yours?.tricks.length !== own?.tricks.length) yours = own && { phase: own.phase, tricks: own.tricks, action: own.action };
			const left = own?.phase === 'run' ? Math.ceil((own.boardedAt + LIDO.boardMs - at) / 1000) : Infinity;
			const few = left * 1000 <= LIDO.hurryMs ? Math.max(1, left) : 0;
			if (few !== hurry) {
				hurry = few;
				if (few) sound('hurry');
			}
			// Still held: the server hears so again and again, or it stops the run.
			if (own && motion.held && (own.phase === 'run' || own.phase === 'lift') && performance.now() - lastRun > 450) {
				lastRun = performance.now();
				tell('run', { pressed: true, revision: ++revision });
			}

			const over = full && controls && getComputedStyle(controls).position === 'absolute' ? controls.offsetHeight : 0;
			// The dive in the corner of a small screen comes under what is said there.
			const words = touch && !own ? room?.querySelector<HTMLElement>('.ld-note, .ld-result:not(.is-mine)') : null;
			stage.words = { record: t('Record of the hotel'), replay: t('Replay') };
			stage.draw(view, dive, at, { closest: touch ? 1.15 : 0, low: over, cover: menu || touch, below: words ? words.offsetTop + words.offsetHeight : 0 });

			if (last && at < last.until && me?.area === 'diving') {
				const up = LIDO_JURY.filter((_, index) => at >= last.at + stage!.juryAt(index)).length;
				if (up > signs) {
					// The spectators start with the first sign.
					if (!signs && at - last.at < 4000) sound('cheer');
					if (signs < up && at - last.at < 4000) sound(up === LIDO_JURY.length ? (last.score >= LIDO.greatScore ? 'great' : 'cheer') : 'sign');
					signs = up;
				}
			}
			if (at - painted > 120 && me) {
				painted = at;
				for (const [element, of] of portraits) {
					const { action, up, suit: colour, cut: kind } = of();
					stage.portrait(element, { look: me.look, suit: colour, cut: kind }, action, at, up);
				}
			}
		};

		const typing = (target: EventTarget | null) => {
			const element = target as HTMLElement | null;
			return !!element && (/^(INPUT|SELECT|TEXTAREA)$/.test(element.tagName) || element.isContentEditable);
		};

		/** The key by the letter on it, or by its place on a keyboard with other letters; the numbers are the tricks too. */
		const keyOf = (event: KeyboardEvent): string => {
			if (event.code === 'Space') return 'space';
			if (event.code === 'ArrowLeft' || event.code === 'ArrowRight' || event.code === 'ArrowDown') return 'arrow';
			if (/^(Digit|Numpad)[1-7]$/.test(event.code)) return LIDO_TRICKS[Number(event.code.at(-1)) - 1];
			const letter = event.key.toLowerCase();
			return /^[a-z]$/.test(letter) ? letter : (/^Key([A-Z])$/.exec(event.code)?.[1].toLowerCase() ?? '');
		};

		const keyDown = (event: KeyboardEvent) => {
			if (event.code === 'Escape' && fullMode === 'page') {
				exitFull(fullMode);
				fullMode = null;
				return;
			}
			if (!diving || event.ctrlKey || event.metaKey || event.altKey || typing(event.target)) return;
			const key = keyOf(event);
			const trick = LIDO_TRICKS.find((each) => each === key);
			if (key !== 'space' && key !== 'arrow' && !trick) return;
			event.preventDefault();
			event.stopPropagation();
			if (event.repeat) return;
			const onBoard = yours?.phase === 'run' || yours?.phase === 'lift';
			if (key === 'space') press('space');
			else if (onBoard && (key === 'arrow' || key === 'a' || key === 'd')) {
				held.add(event.code);
				run(true);
			} else if (trick && yours?.phase === 'air') press(trick);
		};

		const keyUp = (event: KeyboardEvent) => {
			if (held.delete(event.code) && !held.size) run(false);
		};

		// The game client's window says when it opens and closes (client-games.js).
		const message = (event: MessageEvent) => {
			if (event.origin !== window.location.origin || event.source !== window.parent || event.data?.type !== 'octane:games-window') return;
			shown = event.data.open === true;
			if (!shown) letGo();
		};

		const again = () => {
			if (document.hidden) return letGo();
			clearTimeout(timer);
			void loop();
		};

		const fullscreen = () => {
			if (fullMode === 'browser' && document.fullscreenElement !== room) {
				exitFull(fullMode);
				fullMode = null;
			}
		};

		const stopUnlock = unlockSound();
		void loop();
		raf = requestAnimationFrame(frame);
		window.addEventListener('keydown', keyDown, true);
		window.addEventListener('keyup', keyUp, true);
		window.addEventListener('blur', letGo);
		document.addEventListener('visibilitychange', again);
		window.addEventListener('message', message);
		document.addEventListener('fullscreenchange', fullscreen);

		return () => {
			stopped = true;
			clearTimeout(timer);
			cancelAnimationFrame(raf);
			stopUnlock();
			flat.removeEventListener('change', turned);
			window.removeEventListener('keydown', keyDown, true);
			window.removeEventListener('keyup', keyUp, true);
			window.removeEventListener('blur', letGo);
			document.removeEventListener('visibilitychange', again);
			window.removeEventListener('message', message);
			document.removeEventListener('fullscreenchange', fullscreen);
			exitFull(fullMode);
		};
	});

	/** Another page of the site: out of the Lido, so the queue does not wait for you. */
	onMount(() => () => {
		if (pool) void fetch(API, { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'leave' }) }).catch(() => undefined);
	});
</script>

{#snippet soundIcon()}<svg viewBox="0 0 24 24" aria-hidden="true"><path d={soundOn ? 'M4 9v6h4l5 4V5L8 9zM16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12' : 'M4 9v6h4l5 4V5L8 9zM16.5 9.5l5 5M21.5 9.5l-5 5'} /></svg>{/snippet}

<div class={['ld', full && 'is-full', touch && 'is-touch', diving && 'is-diving', (helpOpen || pool?.changing) && !diving && 'is-panel']} bind:this={room}>
	<div class={['ld-stage', (menu || (touch && pool?.changing && !diving)) && 'is-menu']}>
		<canvas bind:this={canvas} aria-label="Lido Diving" class={[!diving && 'is-walk']} onpointerdown={tap} onpointermove={hover} onpointerleave={() => stage && (stage.hover = null)}></canvas>

		{#if pool && !helpOpen}
			{#if diving}
				<div class={['ld-note', hurry > 0 && 'is-hurry']}>
					{#if yours?.phase === 'lift'}{t('Up you go! Get ready to run.')}
					{:else if hurry}<b>{t('Jump now, or you fall off!')}</b> <b class="ld-hurry">{hurry}</b>
					{:else if yours?.phase === 'run'}{touch ? t('Hold Run and tap Jump at the very end of the board!') : t('Hold A or D to run, press Space at the very end of the board!')}
					{:else}{touch ? t('Show your tricks! Then tap Somersault to turn upside down, and Dive to go in.') : t('Show your tricks! Then S to turn upside down and X to dive in.')}{/if}
				</div>
			{:else if last && judged && me?.area === 'diving'}
				<section class={['ld-result', mine && 'is-mine']} aria-live="polite">
					<strong>{mine ? t('Your dive') : t("The dive of :name", { name: last.name })}: <b class={[last.score >= LIDO.greatScore && 'is-great']}>{last.score.toFixed(1)}</b></strong>
					<span>{t(LIDO_ENTRY_NAMES[last.entry])} · {t('Jump')} {Math.round(last.jump * 100)}% · {t('Tricks')} {last.tricks.length}/{LIDO_TRICKS.length}</span>
					{#if last.record}<strong class="ld-record">★ {t('A new record of the hotel!')} ★</strong>{/if}
					{#if last.crowd !== null}<span>{t('The visitors give it')} <b>{last.crowd.toFixed(1)}</b> ({last.votes})</span>{/if}
				</section>
			{:else if pool.dive && pool.dive.phase !== 'splash' && me?.area === 'diving'}
				<div class="ld-note">{t(':name is diving! Watch the big screen.', { name: diverName })}{#if place > 0}<br /><b>{waits}</b>{/if}</div>
			{:else if place > 0}
				<div class="ld-note">{waits}</div>
			{/if}

			{#if waiting.length && !touch && !diving && me?.area === 'diving'}
				<section class="ld-queue" aria-label={t('Waiting queue')}>
					<strong>{t('Waiting queue')}</strong>
					<ol>{#each waiting.slice(0, 5) as player (player.id)}<li class={[player.id === view?.userId && 'is-you']}>{player.name}</li>{/each}</ol>
					{#if waiting.length > 5}<span>+{waiting.length - 5}</span>{/if}
				</section>
			{/if}

			{#if last && !mine && !diving && me?.area === 'diving' && !pool.changing}
				<div class="ld-votes" role="group" aria-label={t('Rate this dive')}>
					<span>{t('Rate this dive')}</span>
					{#each { length: 10 } as _, index (index)}<button type="button" class={[last.yours === index + 1 && 'is-on']} disabled={busy} onclick={() => act('vote', { dive: last.id, points: index + 1 })}>{index + 1}</button>{/each}
				</div>
			{/if}
		{/if}

		{#if helpOpen}
			<div class="ld-layer">
				<section class="ld-panel" aria-label={t('How to play')}>
					<header class="ld-panel__head"><h3>{t('Lido Diving: how to play')}</h3><button type="button" class="ld-close" onclick={() => (helpOpen = false)} aria-label={t('Close')}>×</button></header>
					<ul class="ld-help">
						<li><img src="/assets/games/lidodiving/lido-help-change.png" alt="" draggable="false" /><span>{t('Change into your swimwear in one of the stalls. Then walk to the diving pool and join the queue: the lift takes you up.')}</span></li>
						<li><img src="/assets/games/lidodiving/lido-help-run.png" alt="" draggable="false" /><span>{touch ? t('Hold Run to sprint down the board and tap Jump at the very end: the later, the higher you jump.') : t('Hold A or D to sprint down the board and press Space at the very end: the later, the higher you jump.')}</span></li>
						<li><img src="/assets/games/lidodiving/lido-help-tricks.png" alt="" draggable="false" /><span>{t('In the air, show as many different tricks as you can. Hold each for a moment: a trick shown too short does not count.')}</span></li>
						<li><img src="/assets/games/lidodiving/lido-help-dive.png" alt="" draggable="false" /><span>{touch ? t('Go into the water well: head first and stretched is the best (Somersault, then Dive), a cannonball makes a big splash. Still turning is a belly flop!') : t('Go into the water well: head first and stretched is the best (S, then X), a cannonball (D) makes a big splash. Still turning is a belly flop!')}</span></li>
						<li><img src="/assets/games/lidodiving/lido-help-jury.png" alt="" draggable="false" /><span>{t('The jury on the benches gives up to 10 points: 3 for the jump, 4 for the tricks, 3 for the entry. The other visitors can rate you too.')}</span></li>
						<li><img src="/assets/games/lidodiving/lido-help-walk.png" alt="" draggable="false" /><span>{t('Click or tap where you want to walk, swim or sit. In the water you need swimwear.')}</span></li>
					</ul>
					<h4>{t('Tricks')}</h4>
					<ul class="ld-tricklist">{#each LIDO_TRICKS as trick (trick)}<li>{#if !touch}<kbd>{trick.toUpperCase()}</kbd> {/if}{t(LIDO_TRICK_NAMES[trick])}</li>{/each}</ul>
					<div class="ld-row"><button type="button" class="ld-btn ld-btn--go" onclick={() => (helpOpen = false)}>{t('Got it!')}</button></div>
				</section>
			</div>
		{:else if view && !pool}
			<div class="ld-layer">
				<section class="ld-panel" aria-label="Lido Diving">
					<img class="ld-banner" src="/assets/games/lidodiving/lido-logo.png" alt="Lido Diving" draggable="false" />
					<p>{t("Change into your swimwear, take the lift to the high board and show the jury your best tricks. The hotel's oldest game, and it is free!")}</p>
					<div class="ld-row">
						<button type="button" class="ld-btn ld-btn--go ld-btn--big" disabled={busy} onclick={() => act('join')}>{t('Go to the pool')}</button>
						<button type="button" class="ld-btn" onclick={() => (helpOpen = true)}>{t('How to play')}</button>
					</div>
					<p class="ld-quiet">{view.inside === 0 ? t('Nobody is in the pool right now: the board is all yours.') : t('In the pool right now: :n', { n: view.inside })}</p>
					{#if view.record}<p class="ld-ever"><span aria-hidden="true">★</span> {t('Record of the hotel')}: <strong>{view.record.name}</strong> <b>{view.record.score.toFixed(1)}</b></p>{/if}
					{#if view.best.length}
						<h4>{t('Best dives of today')}</h4>
						<ol class="ld-best">{#each view.best as dive, index (dive.name)}<li><span>{index + 1}</span><img src={head(dive.look)} alt="" draggable="false" {@attach imageError((event) => ((event.currentTarget as HTMLImageElement).style.display = 'none'))} /><strong>{dive.name}</strong><b>{dive.score.toFixed(1)}</b></li>{/each}</ol>
					{/if}
				</section>
			</div>
		{:else if pool?.changing && !diving}
			<div class="ld-layer ld-layer--light">
				<section class="ld-panel ld-panel--small" aria-label={t('Choose your swimwear')}>
					<header class="ld-panel__head"><h3>{t('Choose your swimwear')}</h3><button type="button" class="ld-close" disabled={busy} onclick={() => act('stop')} aria-label={t('Close')}>×</button></header>
					<div class="ld-suits">
						<div class="ld-row">
							{#each LIDO_CUTS as kind (kind)}<button type="button" class={['ld-cut', kind === cut && 'is-on']} aria-pressed={kind === cut} onclick={() => pick(suit, kind)}><canvas width="104" height="124" {@attach portrait(() => ({ action: 'std', suit, cut: kind }))}></canvas>{t(CUT_NAMES[kind])}</button>{/each}
						</div>
						<div class="ld-colours">{#each LIDO_SUITS as colour, index (colour)}<button type="button" class={[colour === suit && 'is-on']} style:background={colour} aria-label={`${t('Colour')} ${index + 1}`} aria-pressed={colour === suit} onclick={() => pick(colour, cut)}></button>{/each}</div>
					</div>
					<div class="ld-row">
						<button type="button" class="ld-btn ld-btn--go" disabled={busy} onclick={() => act('suit', { suit, cut })}>{t('Put it on')}</button>
						{#if me?.suit}<button type="button" class="ld-btn" disabled={busy} onclick={() => act('clothes')}>{t('Back into my own clothes')}</button>{/if}
					</div>
				</section>
			</div>
		{:else if !view}
			<div class="ld-layer"><p class="ld-loading">{t('Loading...')}</p></div>
		{/if}
	</div>

	{#if pool && !helpOpen}
		<div class={['ld-controls', diving && 'is-dive', pool.changing && !diving && 'is-away']} bind:this={controls}>
			{#if diving && yours?.phase !== 'air'}
				<button type="button" class={['ld-run', running && 'is-on']} onpointerdown={runDown} onpointerup={runUp} onpointercancel={runUp} onlostpointercapture={runUp} oncontextmenu={(event) => event.preventDefault()}><canvas width="104" height="124" {@attach portrait(() => ({ action: 'std' }))}></canvas><span>{t('Run')}{#if !touch}<kbd>A</kbd><kbd>D</kbd>{/if}</span></button>
				<button type="button" class="ld-jump" disabled={yours?.phase !== 'run'} onpointerdown={(event) => pushed(event, 'space')} onclick={(event) => event.detail === 0 && press('space')}><canvas width="104" height="124" {@attach portrait(() => ({ action: 'juw' }))}></canvas><span>{t('Jump')}{#if !touch}<kbd>{t('Space')}</kbd>{/if}</span></button>
			{:else if diving}
				{#each LIDO_TRICKS as trick (trick)}
					<button type="button" class={['ld-trick', yours?.tricks.includes(trick) && 'is-done', lidoTrickOf(yours?.action ?? '') === trick && 'is-on']} onpointerdown={(event) => pushed(event, trick)} onclick={(event) => event.detail === 0 && press(trick)}>
						<canvas width="104" height="124" {@attach portrait(() => ({ action: trick === 'x' ? 'jdx' : `ju${trick}`, up: trick !== 'x' }))}></canvas>
						<span>{t(LIDO_TRICK_NAMES[trick])}{#if !touch}<kbd>{trick.toUpperCase()}</kbd>{/if}</span>
					</button>
				{/each}
			{:else}
				{#if place > 0 || pool.going}
					<button type="button" class="ld-btn" disabled={busy} onclick={() => act('stop')}>{t('Stop')}</button>
				{:else}
					<button type="button" class="ld-btn ld-btn--go ld-btn--big" disabled={busy} onclick={() => go('dive')}>{t('To the diving board!')}</button>
				{/if}
				<button type="button" class="ld-btn" disabled={busy || place > 0} onclick={() => go('change')}>{t('Change clothes')}</button>
				<button type="button" class="ld-btn" disabled={busy} onclick={() => go('door')}>{me?.area === 'diving' ? t('To the entrance') : t('To the diving pool')}</button>
				<div class="ld-cheers" role="group" aria-label={t('Cheer')}>
					{#each LIDO_CHEERS as kind (kind)}<button type="button" class="ld-btn" disabled={cheering} title={t(CHEER_NAMES[kind])} aria-label={t(CHEER_NAMES[kind])} onclick={() => cheer(kind)}><svg class="ld-cheer" viewBox="0 0 {CHEER_WIDTH} {CHEER_HEIGHT}" shape-rendering="crispEdges" aria-hidden="true">{#each cheerPixels(kind) as run (`${run.x},${run.y}`)}<rect x={run.x} y={run.y} width={run.width} height="1" fill={run.colour} />{/each}</svg></button>{/each}
				</div>
			{/if}
		</div>
	{/if}

	<div class="ld-topbar">
		<button type="button" class="ld-btn" onclick={() => (helpOpen = !helpOpen)}>{#if touch}?{:else}{t('How to play')}{/if}</button>
		<button type="button" class={['ld-btn', !soundOn && 'is-off']} onclick={toggleSound} aria-label={soundOn ? t('Sound off') : t('Sound on')}>{@render soundIcon()}{#if !touch}{soundOn ? t('Sound off') : t('Sound on')}{/if}</button>
		<button type="button" class="ld-btn" onclick={toggleFull} aria-label={fullMode ? t('Exit full screen') : t('Full screen')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={fullMode ? 'M9 3v6H3M15 3v6h6M9 21v-6H3M15 21v-6h6' : 'M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6'} /></svg>{#if !touch}{fullMode ? t('Exit full screen') : t('Full screen')}{/if}</button>
		{#if pool}<button type="button" class="ld-btn ld-btn--stop" disabled={busy} onclick={() => act('leave')}>{t('Leave the pool')}</button>{/if}
	</div>

	{#if problem}<div class="ld-toast" role="alert">{t(problem)}</div>{/if}
</div>

<style>
	.ld {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 10px;
		color: #123f52;
		font-family: inherit;
		/* Two quick taps are two taps, not a zoom. */
		touch-action: manipulation;
	}
	.ld,
	.ld :global(*) {
		box-sizing: border-box;
	}
	.ld-stage {
		position: relative;
		width: 100%;
		max-width: 960px;
		margin: 0 auto;
		aspect-ratio: 722 / 493;
		border-radius: 12px;
		overflow: hidden;
		background: #12323f;
		box-shadow: 0 4px 18px rgb(0 0 0 / 0.25);
	}
	.is-touch .ld-stage {
		aspect-ratio: auto;
		height: clamp(300px, 62svh, 600px);
	}
	.ld-stage > canvas {
		position: absolute;
		inset: 0;
		display: block;
		width: 100%;
		height: 100%;
		user-select: none;
		touch-action: manipulation;
	}
	.ld-stage > canvas.is-walk {
		cursor: pointer;
	}
	.ld-stage.is-menu {
		aspect-ratio: auto;
		height: auto;
		min-height: min(560px, 68vw);
	}
	.ld-stage.is-menu .ld-layer {
		position: relative;
		min-height: inherit;
	}

	/* what is said over the pool */
	.ld-note,
	.ld-result {
		position: absolute;
		top: 10px;
		left: 50%;
		transform: translateX(-50%);
		max-width: calc(100% - 20px);
		padding: 7px 16px;
		border-radius: 18px;
		background: rgb(11 58 78 / 0.86);
		color: #fff;
		font-size: 14px;
		font-weight: 700;
		line-height: 1.3;
		text-align: center;
		pointer-events: none;
	}
	.ld-note,
	.ld-result {
		width: max-content;
	}
	.ld-result {
		display: flex;
		flex-direction: column;
		font-weight: 400;
	}
	.is-touch .ld-result.is-mine {
		top: auto;
		bottom: 10px;
	}
	.ld-result strong {
		font-size: 17px;
	}
	.ld-result b {
		color: #ffe45c;
	}
	.ld-result strong b {
		font-size: 24px;
	}
	.ld-result b.is-great {
		color: #8dff9c;
	}
	.ld-note b {
		color: #ffe45c;
	}
	.ld-note.is-hurry {
		background: rgb(169 42 32 / 0.92);
	}
	.ld-note .ld-hurry {
		display: inline-block;
		min-width: 1.2em;
		color: #fff;
		font-size: 24px;
		line-height: 1;
		vertical-align: -3px;
	}
	.ld-result .ld-record {
		color: #ffe45c;
		font-size: 15px;
	}
	.ld-panel p.ld-ever {
		width: fit-content;
		margin: 10px auto 0;
		padding: 5px 14px;
		border-radius: 16px;
		background: #ffe9a3;
	}
	.ld-queue {
		position: absolute;
		top: 10px;
		left: 10px;
		width: 150px;
		padding: 7px 12px;
		border-radius: 12px;
		background: rgb(11 58 78 / 0.86);
		color: #fff;
		font-size: 13px;
		line-height: 1.4;
		pointer-events: none;
	}
	.ld-queue ol {
		margin: 2px 0 0;
		padding-left: 18px;
		list-style: decimal;
	}
	.ld-queue li {
		overflow-wrap: anywhere;
	}
	.ld-queue li.is-you {
		color: #ffe45c;
		font-weight: 700;
	}
	.ld-votes {
		position: absolute;
		bottom: 8px;
		left: 50%;
		transform: translateX(-50%);
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		align-items: center;
		gap: 4px;
		width: max-content;
		max-width: calc(100% - 12px);
		padding: 6px 10px;
		border-radius: 12px;
		background: rgb(11 58 78 / 0.86);
		color: #fff;
		font-size: 13px;
		font-weight: 700;
	}
	.ld-votes span {
		padding-right: 4px;
	}
	.ld-votes button {
		min-width: 32px;
		height: 34px;
		padding: 0;
		border: 2px solid #12323f;
		border-radius: 6px;
		background: #fff;
		color: #12323f;
		font: inherit;
		cursor: pointer;
	}
	.ld-votes button.is-on,
	.ld-votes button:hover {
		background: #ffe45c;
	}
	.is-touch .ld-votes span {
		flex-basis: 100%;
		text-align: center;
	}
	.is-touch .ld-votes {
		width: 252px;
	}
	.is-touch .ld-votes button {
		width: 42px;
		height: 44px;
	}

	/* the panels */
	.ld-layer {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: safe center;
		justify-content: center;
		padding: 12px;
		overflow-y: auto;
		background: rgb(8 50 68 / 0.45);
	}
	.ld-layer--light {
		background: none;
	}
	.ld-panel {
		width: min(100%, 560px);
		padding: 16px 18px;
		border: 3px solid #0f5a78;
		border-radius: 14px;
		background: #f2fbff;
		box-shadow: 0 6px 24px rgb(0 0 0 / 0.35);
		text-align: center;
	}
	.ld-panel--small {
		width: min(100%, 360px);
		padding: 12px 14px;
	}
	.ld-panel__head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		margin-bottom: 8px;
	}
	.ld-panel h3 {
		margin: 0;
		font-size: 18px;
		font-weight: 800;
	}
	.ld-panel h4 {
		margin: 14px 0 6px;
		font-size: 14px;
		font-weight: 800;
	}
	.ld-panel p {
		margin: 8px 0;
		font-size: 14px;
		line-height: 1.45;
	}
	.ld-panel p.ld-quiet {
		font-size: 13px;
		color: #3f7388;
	}
	.ld-banner {
		display: block;
		width: 270px;
		max-width: 100%;
		height: auto;
		margin: 0 auto 4px;
	}
	.ld-loading {
		color: #fff;
	}
	.ld-close {
		width: 44px;
		height: 44px;
		flex: none;
		border: 0;
		border-radius: 10px;
		background: #d8eef7;
		color: #0f5a78;
		font-size: 24px;
		line-height: 1;
		cursor: pointer;
	}
	.ld-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 8px;
		margin-top: 12px;
	}
	.ld-help {
		display: grid;
		gap: 10px;
		margin: 0;
		padding: 0;
		list-style: none;
		text-align: left;
		font-size: 14px;
		line-height: 1.4;
	}
	.ld-help li {
		display: flex;
		align-items: center;
		gap: 12px;
	}
	.ld-help img {
		width: 84px;
		height: 64px;
		flex: none;
		border-radius: 8px;
		border: 2px solid #0f5a78;
	}
	.ld-tricklist {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 6px 14px;
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: 14px;
	}
	kbd {
		display: inline-block;
		min-width: 20px;
		padding: 1px 5px;
		border: 1px solid #0f5a78;
		border-bottom-width: 3px;
		border-radius: 5px;
		background: #fff;
		color: #0f5a78;
		font: 700 12px/1.3 inherit;
		font-family: inherit;
		text-align: center;
	}
	.ld-best {
		display: grid;
		gap: 4px;
		max-width: 320px;
		margin: 0 auto;
		padding: 0;
		list-style: none;
		font-size: 14px;
		text-align: left;
	}
	.ld-best li {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 2px 10px;
		border-radius: 8px;
		background: #dff2fa;
	}
	.ld-best img {
		width: 27px;
		height: 30px;
		object-fit: contain;
	}
	.ld-best strong {
		flex: 1;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	/* the choice of swimwear */
	.ld-cut {
		display: flex;
		flex-direction: column;
		align-items: center;
		flex: 0 1 132px;
		min-width: 0;
		padding: 6px;
		border: 3px solid transparent;
		border-radius: 10px;
		background: #d8eef7;
		color: inherit;
		font: inherit;
		font-size: 13px;
		font-weight: 700;
		cursor: pointer;
	}
	.ld-cut.is-on {
		border-color: #1b9ac4;
		background: #fff;
	}
	.ld-cut canvas {
		width: 104px;
		max-width: 100%;
		height: auto;
		image-rendering: pixelated;
	}
	.ld-suits .ld-row {
		flex-wrap: nowrap;
	}
	.ld-colours {
		display: grid;
		grid-template-columns: repeat(4, 44px);
		justify-content: center;
		gap: 8px;
		margin-top: 10px;
	}
	.ld-colours button {
		height: 44px;
		border: 3px solid #fff;
		border-radius: 10px;
		box-shadow: 0 0 0 1px #0f5a78;
		cursor: pointer;
	}
	.ld-colours button.is-on {
		box-shadow: 0 0 0 3px #0f5a78;
	}

	/* the buttons under the pool */
	.ld-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		min-height: 38px;
		padding: 6px 14px;
		border: 2px solid #0f5a78;
		border-radius: 10px;
		background: #fff;
		color: #0f5a78;
		font: inherit;
		font-size: 14px;
		font-weight: 700;
		cursor: pointer;
	}
	.ld-btn:hover:not(:disabled) {
		background: #e1f4fb;
	}
	.ld-btn:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.ld-btn--go {
		border-color: #2f7d10;
		background: #57b52a;
		color: #fff;
	}
	.ld-btn--go:hover:not(:disabled) {
		background: #66c936;
	}
	.ld-btn--big {
		min-height: 46px;
		padding-inline: 22px;
		font-size: 16px;
	}
	.ld-btn--stop {
		border-color: #a92a20;
		color: #a92a20;
	}
	.ld-btn.is-off {
		opacity: 0.65;
	}
	.is-touch .ld-btn {
		min-width: 44px;
		min-height: 44px;
	}
	.ld svg {
		width: 18px;
		height: 18px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.ld svg.ld-cheer {
		width: 26px;
		height: 24px;
		stroke: none;
	}
	.ld-cheers {
		display: flex;
		gap: 6px;
	}
	.ld-cheers .ld-btn {
		padding: 4px 8px;
	}
	.ld-controls,
	.ld-topbar {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		align-items: center;
		gap: 8px;
	}
	.ld-controls {
		min-height: 88px;
	}
	.ld-controls.is-away {
		visibility: hidden;
	}
	.ld-controls.is-dive {
		flex-wrap: nowrap;
		width: 100%;
		max-width: 760px;
		margin: 0 auto;
		align-items: stretch;
		gap: 6px;
		touch-action: none;
		user-select: none;
		-webkit-touch-callout: none;
	}
	.ld-run,
	.ld-jump,
	.ld-trick {
		display: flex;
		flex: 1 1 0;
		flex-direction: column;
		align-items: center;
		justify-content: flex-end;
		min-width: 0;
		height: 88px;
		padding: 2px 2px 5px;
		border: 2px solid #0f5a78;
		border-radius: 12px;
		background: #e8f7fd;
		color: #0f5a78;
		font: inherit;
		font-size: 12px;
		font-weight: 700;
		line-height: 1.2;
		cursor: pointer;
		touch-action: none;
		user-select: none;
	}
	.ld-run,
	.ld-jump {
		flex-direction: row;
		justify-content: center;
		gap: 10px;
		font-size: 18px;
	}
	.ld-run {
		border-color: #2f7d10;
		background: #57b52a;
		color: #fff;
	}
	.ld-jump {
		border-color: #a34a08;
		background: #f08a2c;
		color: #fff;
	}
	.ld-run.is-on {
		background: #3f9318;
		translate: 0 2px;
	}
	.ld-jump:disabled {
		opacity: 0.6;
	}
	.ld-run kbd,
	.ld-jump kbd,
	.ld-trick kbd {
		margin-left: 4px;
	}
	.ld-controls canvas {
		width: 52px;
		height: 62px;
		flex: none;
		image-rendering: pixelated;
		pointer-events: none;
	}
	.ld-trick span {
		white-space: nowrap;
	}
	.ld-trick.is-on {
		background: #ffe45c;
	}
	.ld-trick.is-done {
		border-color: #2f7d10;
		background: #c9f2b4;
		color: #235c0c;
	}
	.is-touch .ld-controls {
		min-height: 128px;
	}
	.is-touch .ld-run,
	.is-touch .ld-jump {
		height: 128px;
	}
	.is-touch .ld-controls.is-dive:has(.ld-trick) {
		flex-wrap: wrap;
		justify-content: center;
	}
	.is-touch .ld-trick {
		flex: 0 1 calc(25% - 6px);
		height: 61px;
		padding: 0 0 3px;
		overflow: hidden;
		font-size: 11px;
	}
	.is-touch .ld-trick canvas {
		width: 42px;
		height: 50px;
		margin-bottom: -3px;
	}

	/* full screen: the pool as large as fits; on a phone held sideways the buttons lie over it */
	.ld.is-full {
		position: fixed;
		inset: 0;
		z-index: 1000;
		justify-content: center;
		padding: 8px;
		background: #0b2a37;
	}
	.is-full .ld-stage {
		flex: 1 1 0;
		min-height: 0;
		height: auto;
		max-width: none;
		aspect-ratio: auto;
	}
	.is-full .ld-stage.is-menu {
		overflow-y: auto;
	}
	.is-full .ld-stage.is-menu .ld-layer {
		overflow: visible;
	}
	.is-full .ld-controls,
	.is-full .ld-topbar {
		flex: none;
	}
	@media (orientation: landscape) and (max-height: 560px) {
		.is-touch .ld-stage:not(.is-menu) {
			height: calc(100svh - 24px);
		}
		.is-touch .ld-stage.is-menu {
			min-height: 0;
		}
		.ld.is-touch.is-full {
			padding: 0;
			gap: 0;
		}
		.ld.is-touch.is-full .ld-stage {
			height: 100%;
			border-radius: 0;
		}
		.ld.is-touch.is-full .ld-topbar {
			position: absolute;
			top: 6px;
			right: 6px;
			gap: 6px;
		}
		.ld.is-touch.is-full .ld-controls {
			position: absolute;
			right: 0;
			bottom: 0;
			left: 0;
			min-height: 0;
			padding: 6px 10px;
			pointer-events: none;
		}
		.ld.is-touch.is-full .ld-controls:not(.is-away) > :global(*) {
			pointer-events: auto;
		}
		.ld.is-touch.is-full .ld-controls.is-dive {
			max-width: none;
			justify-content: space-between;
		}
		.ld.is-touch.is-full .ld-run,
		.ld.is-touch.is-full .ld-jump {
			flex: 0 0 190px;
			height: 92px;
		}
		.ld.is-touch.is-full .ld-trick {
			flex: 1 1 0;
			height: 72px;
			opacity: 0.93;
		}
		.ld.is-touch.is-full .ld-controls.is-dive:has(.ld-trick) {
			flex-wrap: nowrap;
		}
		.ld.is-touch.is-full .ld-note,
		.ld.is-touch.is-full .ld-result {
			left: 10px;
			transform: none;
			max-width: calc(100% - 330px);
		}
		.ld.is-touch.is-full .ld-votes {
			bottom: 62px;
			width: max-content;
		}
		.ld.is-touch.is-full .ld-result.is-mine {
			top: 10px;
			bottom: auto;
		}
		.ld-panel--small {
			width: min(100%, 560px);
		}
		.ld-suits {
			display: flex;
			align-items: center;
			justify-content: center;
			gap: 16px;
		}
		.ld-suits > * {
			flex: none;
			margin-top: 0;
		}
		.ld.is-touch.is-full.is-panel .ld-topbar,
		.ld.is-touch.is-full.is-diving .ld-topbar :global(.ld-btn--stop) {
			display: none;
		}
	}

	.ld-toast {
		position: absolute;
		left: 50%;
		bottom: 60px;
		z-index: 5;
		transform: translateX(-50%);
		width: max-content;
		max-width: calc(100% - 24px);
		padding: 9px 16px;
		border-radius: 10px;
		background: #a92a20;
		color: #fff;
		font-size: 14px;
		font-weight: 700;
		text-align: center;
	}
	.ld button:focus-visible {
		outline: 3px solid #ffb700;
		outline-offset: 2px;
	}
</style>
