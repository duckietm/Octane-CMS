<script lang="ts">
	import { onMount } from 'svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { imageError } from '#lib/imageError.ts';
	import { SNOW, SNOW_ARENA_NAMES, SNOW_DEFAULT_RULES, SNOW_MINUTES, SNOW_REFUSALS, SNOW_SILENT, snowArena, snowWalkable, type SnowAction, type SnowArenaName, type SnowRules, type SnowThrow, type SnowTile, type SnowView } from './snowStorm';
	import { SNOW_TEAM_COLOURS, SnowStage } from './snowStormStage';
	import { enterFull, exitFull, touchScreen, type FullMode } from './fullscreen';
	import { playSound, preloadSounds, unlockSound } from './sound';

	/**
	 * SnowStorm: the snowball fight of the hotel, two teams of up to five. The server decides everything
	 * (/api/games/snowstorm); this asks how the match stands about nine times a second, draws it (snowStormStage.ts)
	 * and sends what the player wants: a click or tap on the snow walks there, on an opponent throws at them; Shift
	 * throws straight and Alt in a high curve at any place; Space makes a snowball. On a phone two buttons do what
	 * Shift and Alt do.
	 */
	let { avatarImager }: { avatarImager: string } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const API = '/api/games/snowstorm';
	const ASSETS = '/assets/games/snowstorm';
	/** How long the last number of the countdown bursts: 7 pictures. */
	const BURST_MS = 700;
	const ARENA_NAMES: Record<SnowArenaName, string> = { arctic: 'Arctic Island', dragon: 'Dragon Cave', fight: 'Fight Night' };
	const ARENA_THUMBS: Record<SnowArenaName, string> = { arctic: `${ASSETS}/arena_8_preview.png`, dragon: `${ASSETS}/arena_9_preview.png`, fight: `${ASSETS}/arena_11_preview.png` };
	const TEAM_NAMES = ['Blue', 'Red'] as const;
	const SOUNDS = Object.fromEntries(['get_snowball', 'hit1', 'hit2', 'hit3', 'make_snowball', 'miss', 'throw', 'walk'].map((name) => [name, `${ASSETS}/${name}.mp3`]));

	let view = $state.raw<SnowView | null>(null);
	let problem = $state('');
	let busy = $state(false);
	let minutes = $state(SNOW_DEFAULT_RULES.minutes);
	let arenaName = $state<SnowArenaName>(SNOW_DEFAULT_RULES.arena);
	let perTeam = $state(2);
	let helpOpen = $state(false);
	/** The server's clock, a few times a second for the time on the screen. */
	let clockNow = $state(0);
	let soundOn = $state(true);
	let shown = $state(true);
	let fullMode = $state<FullMode | null>(null);
	let touch = $state(false);
	/** The next taps throw this way instead of walking. */
	let aiming = $state<'quick' | 'long' | null>(null);
	let onOpponent = $state(false);
	let emptyAt = $state(0);
	let leaving = $state(false);
	let room: HTMLDivElement | undefined = $state();
	let canvas: HTMLCanvasElement | undefined = $state();

	let stage: SnowStage | null = null;
	/** How far the server's clock is ahead of the page's own. */
	let ahead = 0;
	let lastSeq = 0;
	let lastGame = 0;
	let polling = false;

	const game = $derived(view?.game ?? null);
	const me = $derived(game?.players.find((player) => player.id === view?.userId) ?? null);
	const live = $derived(game?.state === 'countdown' || game?.state === 'playing');
	const canPlay = $derived(game?.state === 'playing' && me !== null);
	const full = $derived(fullMode !== null);
	const menu = $derived(helpOpen || !game || game.state === 'waiting' || game.state === 'finished');
	const left = $derived(game?.endsAt ? Math.max(0, game.endsAt - clockNow) : 0);
	const clock = $derived(game?.state === 'countdown' ? `${game.rules.minutes}:00` : `${Math.floor(Math.ceil(left / 1000) / 60)}:${String(Math.ceil(left / 1000) % 60).padStart(2, '0')}`);
	/** The countdown's picture: 0-4 are the numbers 5 to 1, 5 is the last one bursting as the match starts; -1: none. */
	const counting = $derived.by(() => {
		if (!live || !game) return -1;
		const since = clockNow - (game.state === 'countdown' ? game.endsAt : game.endsAt - game.rules.minutes * 60_000);
		if (since >= BURST_MS) return -1;
		return since >= 0 ? 5 : Math.max(0, 5 + Math.floor(since / 1000));
	});
	const teams = $derived([0, 1].map((team) => ({ team, points: game?.points[team] ?? 0, yours: me?.team === team, players: (game?.players ?? []).filter((player) => player.team === team) })));
	const ranking = $derived([...(game?.players ?? [])].sort((one, other) => other.points - one.points));

	const sound = (name: string, volume = 1) => {
		if (soundOn) playSound(SOUNDS[name], 0.6 * volume);
	};
	const toggleSound = () => {
		soundOn = !soundOn;
		localStorage.setItem('snowstorm.sound', soundOn ? 'on' : 'off');
	};
	const toggleFull = async () => {
		if (fullMode) {
			exitFull(fullMode);
			fullMode = null;
		} else if (room) fullMode = await enterFull(room, true);
	};
	const head = (look: string) => `${avatarImager}${look}&headonly=1&direction=2&head_direction=3&gesture=sml&size=s`;

	// ---- talking to the server

	const take = (next: SnowView) => {
		// An answer that was overtaken by a later one.
		if (view && next.now < view.now) return;
		const current = next.game;
		ahead = Math.max(ahead - 2, next.now - performance.now());

		if ((current?.id ?? 0) !== lastGame) {
			lastGame = current?.id ?? 0;
			lastSeq = Math.max(0, ...(current?.log ?? []).map((event) => event.seq));
		} else if (current) {
			for (const event of current.log) {
				if (event.seq <= lastSeq) continue;
				lastSeq = event.seq;
				const mine = event.id === next.userId;
				const loud = mine ? 1 : 0.35;
				if (event.type === 'throw') sound('throw', loud);
				if (event.type === 'make' && mine) sound('make_snowball');
				if (event.type === 'pick' && mine) sound('get_snowball');
				if (event.type === 'splash') sound('miss', 0.3);
				if (event.type === 'hit') sound(`hit${1 + (event.seq % 2)}`, loud);
				if (event.type === 'stun') sound('hit3', loud);
				if (event.type === 'splash' || event.type === 'tree') stage?.burst(event.x, event.y, event.z, event.type === 'tree');
			}
		}
		if (current?.state === 'waiting') {
			minutes = current.rules.minutes;
			arenaName = current.rules.arena;
		}
		view = next;
		stage?.accept(current, next.userId);
	};

	const send = async (action: SnowAction | null, extra: Record<string, unknown> = {}): Promise<void> => {
		const response = await fetch(API, action ? { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ action, ...extra }) } : { headers: { accept: 'application/json' } });
		const answer = await response.json().catch(() => null);
		if (response.ok && answer) return take(answer);
		if (response.status === 401) problem = 'Your session has expired. Reload the page and try again.';
		else if (response.status === 409 && answer?.refused) {
			if (answer.refused === 'no_ball') emptyAt = performance.now();
			if (!SNOW_SILENT.includes(answer.refused)) problem = SNOW_REFUSALS[answer.refused] ?? 'Something went wrong, try again.';
		} else if (response.status !== 429) problem = 'Something went wrong, try again.';
	};

	const ask = async () => {
		if (busy || polling) return;
		polling = true;
		try {
			await send(null);
		} catch {
			// Asked again in a moment.
		} finally {
			polling = false;
		}
	};

	/** A lobby action: one at a time, the buttons wait for it. */
	const act = async (action: SnowAction, extra: Record<string, unknown> = {}) => {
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

	// ---- the moves

	const command = (action: 'walk' | 'throw' | 'make', extra: Record<string, unknown> = {}) => {
		if (canPlay) send(action, extra).catch(() => undefined);
	};

	const make = () => {
		if (me && me.balls < SNOW.maxBalls) command('make');
	};

	const throwAt = (extra: Record<string, unknown>, how: SnowThrow) => {
		if (!me || me.doing === 'stunned' || me.doing === 'making') return;
		if (me.balls <= 0) emptyAt = performance.now();
		else command('throw', { ...extra, how });
	};

	/** A click or a tap at a point of the page. */
	const play = (event: PointerEvent) => {
		if (!stage || !canPlay) return;
		const [x, y] = stage.placeAt(event.clientX, event.clientY);
		const tile: SnowTile = [Math.round(x), Math.round(y)];
		const opponent = stage.opponentAt(event.clientX, event.clientY, event.pointerType === 'mouse' ? 0 : 12);
		const how: SnowThrow | null = event.altKey ? (event.shiftKey ? 'short' : 'long') : event.shiftKey ? 'quick' : aiming;
		if (opponent) throwAt({ target: opponent.id }, how ?? 'auto');
		else if (how) {
			stage.point(tile, true);
			throwAt({ x, y }, how);
		} else {
			stage.point(tile, false);
			command('walk', { x: tile[0], y: tile[1] });
		}
	};

	/** The finger that is down: a tap is one that comes up where it went down. */
	let finger: { id: number; x: number; y: number } | null = null;
	const down = (event: PointerEvent) => {
		if (event.pointerType === 'mouse') {
			if (event.button === 0) play(event);
		} else finger = { id: event.pointerId, x: event.clientX, y: event.clientY };
	};
	const up = (event: PointerEvent) => {
		if (finger?.id === event.pointerId && Math.hypot(event.clientX - finger.x, event.clientY - finger.y) < 14) play(event);
		finger = null;
	};
	const move = (event: PointerEvent) => {
		if (!stage || event.pointerType !== 'mouse') return;
		onOpponent = canPlay && stage.opponentAt(event.clientX, event.clientY) !== null;
		const [x, y] = stage.placeAt(event.clientX, event.clientY);
		stage.hover = game && snowWalkable(snowArena(game.rules.arena), Math.round(x), Math.round(y)) ? [Math.round(x), Math.round(y)] : null;
	};

	const held = new Set<string>();
	let steered = '';
	/** The held arrow keys: walk a few tiles that way (up the screen is x and y less); let go: stop. */
	const steer = () => {
		if (!stage || !me || !canPlay) return;
		const at = stage.tileOf(me.id);
		if (!at) return;
		const sx = Number(held.has('right')) - Number(held.has('left'));
		const sy = Number(held.has('down')) - Number(held.has('up'));
		if (!sx && !sy) {
			if (steered) command('walk', { x: me.path[0]?.[0] ?? at[0], y: me.path[0]?.[1] ?? at[1] });
			steered = '';
			return;
		}
		const arena = snowArena(game!.rules.arena);
		const [wx, wy] = [Math.sign(sx + sy), Math.sign(sy - sx)];
		// Blocked that way: along it.
		const way = [[wx, wy], [wx, 0], [0, wy]].find(([dx, dy]) => (dx || dy) && snowWalkable(arena, at[0] + dx, at[1] + dy));
		if (!way) return;
		let far = 1;
		while (far < 5 && snowWalkable(arena, at[0] + way[0] * (far + 1), at[1] + way[1] * (far + 1))) far++;
		const goal = `${at[0] + way[0] * far},${at[1] + way[1] * far}`;
		if (goal === steered) return;
		steered = goal;
		command('walk', { x: at[0] + way[0] * far, y: at[1] + way[1] * far });
	};

	$effect(() => {
		if (live) return;
		held.clear();
		steered = '';
		aiming = null;
		leaving = false;
	});
	$effect(() => {
		if (!leaving) return;
		const timer = setTimeout(() => (leaving = false), 3000);
		return () => clearTimeout(timer);
	});
	$effect(() => {
		if (!problem) return;
		const timer = setTimeout(() => (problem = ''), 4000);
		return () => clearTimeout(timer);
	});
	$effect(() => {
		if (!emptyAt) return;
		const timer = setTimeout(() => (emptyAt = 0), 700);
		return () => clearTimeout(timer);
	});
	// A match starts on a phone: the arena comes into view.
	$effect(() => {
		if (live && touch && !full) room?.scrollIntoView({ block: 'center' });
	});

	onMount(() => {
		let stopped = false;
		let timer: ReturnType<typeof setTimeout>;
		let raf = 0;
		let ticked = 0;
		let stepped = 0;

		soundOn = localStorage.getItem('snowstorm.sound') !== 'off';
		touch = touchScreen();
		preloadSounds(Object.values(SOUNDS));
		stage = new SnowStage(canvas!, avatarImager);
		const stopUnlock = unlockSound();

		const loop = async () => {
			await ask();
			if (stopped) return;
			// Quick while a match runs, calm in the lobby, slow while nobody looks.
			timer = setTimeout(loop, !shown || document.hidden ? 15_000 : live ? 110 : game ? 1000 : 3000);
		};

		const frame = (at: number) => {
			raf = requestAnimationFrame(frame);
			const now = at + ahead;
			if (at - ticked > 100) {
				ticked = at;
				clockNow = now;
				if (held.size) steer();
			}
			// Your own steps in the snow.
			if (canPlay && me?.path.length && me.doing !== 'making' && at - stepped > 300) {
				stepped = at;
				sound('walk', 0.25);
			}
			if (game && game.state !== 'waiting') stage?.draw(now);
		};

		const KEYS: Record<string, string> = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
		const keyDown = (event: KeyboardEvent) => {
			if (event.code === 'Escape' && fullMode === 'page') {
				exitFull(fullMode);
				fullMode = null;
				return;
			}
			const target = event.target as HTMLElement | null;
			if (!canPlay || helpOpen || event.ctrlKey || event.metaKey || (target && (/^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName) || target.isContentEditable))) return;
			// Alt would open the browser's menu.
			if (event.key === 'Alt') event.preventDefault();
			if (event.code === 'Space') {
				event.preventDefault();
				if (!event.repeat) make();
				return;
			}
			const way = KEYS[event.code];
			if (!way || event.altKey) return;
			event.preventDefault();
			event.stopPropagation();
			if (held.has(way)) return;
			held.add(way);
			steer();
		};
		const keyUp = (event: KeyboardEvent) => {
			if (event.key === 'Alt' && canPlay) event.preventDefault();
			const way = KEYS[event.code];
			if (way && held.delete(way)) steer();
		};
		const blur = () => {
			if (!held.size) return;
			held.clear();
			steer();
		};

		// The game client's window says when it opens and closes (client-games.js).
		const message = (event: MessageEvent) => {
			if (event.origin !== window.location.origin || event.source !== window.parent || event.data?.type !== 'octane:games-window') return;
			shown = event.data.open === true;
			if (shown) wake();
		};
		const wake = () => {
			if (document.hidden) return;
			clearTimeout(timer);
			void loop();
		};
		const fullscreen = () => {
			if (fullMode === 'browser' && document.fullscreenElement !== room) {
				exitFull(fullMode);
				fullMode = null;
			}
		};

		void loop();
		raf = requestAnimationFrame(frame);
		window.addEventListener('keydown', keyDown, true);
		window.addEventListener('keyup', keyUp, true);
		window.addEventListener('blur', blur);
		window.addEventListener('message', message);
		document.addEventListener('visibilitychange', wake);
		document.addEventListener('fullscreenchange', fullscreen);
		return () => {
			stopped = true;
			clearTimeout(timer);
			cancelAnimationFrame(raf);
			stopUnlock();
			window.removeEventListener('keydown', keyDown, true);
			window.removeEventListener('keyup', keyUp, true);
			window.removeEventListener('blur', blur);
			window.removeEventListener('message', message);
			document.removeEventListener('visibilitychange', wake);
			document.removeEventListener('fullscreenchange', fullscreen);
			exitFull(fullMode);
		};
	});
</script>

{#snippet rules(editable: boolean, current: SnowRules, change: (rules: SnowRules) => void)}
	<div class="sn-arenas">
		{#each SNOW_ARENA_NAMES as name (name)}
			<button type="button" class={['sn-btn', name === current.arena && 'sn-btn--go']} aria-pressed={name === current.arena} disabled={!editable || busy} onclick={() => change({ ...current, arena: name })}><img src={ARENA_THUMBS[name]} alt="" draggable="false" />{ARENA_NAMES[name]}</button>
		{/each}
	</div>
	<div class="sn-row">
		<span>{t('Minutes')}</span>
		{#each SNOW_MINUTES as count (count)}
			<button type="button" class={['sn-btn', count === current.minutes && 'sn-btn--go']} aria-pressed={count === current.minutes} disabled={!editable || busy} onclick={() => change({ ...current, minutes: count })}>{count}</button>
		{/each}
	</div>
{/snippet}

{#snippet logo()}<img class="sn-logo" src={`${ASSETS}/logo.png`} alt="SnowStorm" width="308" height="83" draggable="false" />{/snippet}

{#snippet film(name: string, width: number, height: number, frames: number)}<span class="sn-film" style:width={`${width}px`} style:height={`${height}px`} style:--sheet={`url('${ASSETS}/${name}.png')`} style:--end={`${-width * frames}px`} style:animation-timing-function={`steps(${frames})`} style:animation-duration={`${frames * 0.45}s`}></span>{/snippet}

<div class={['sn', full && 'is-full', touch && 'is-touch', live && !menu && 'is-live']} bind:this={room}>
	<div class={['sn-stage', menu && 'is-menu']}>
		<canvas bind:this={canvas} class={[(onOpponent || aiming) && 'is-aiming']} aria-label="SnowStorm" onpointerdown={down} onpointerup={up} onpointercancel={() => (finger = null)} onpointermove={move} onpointerleave={() => stage && (stage.hover = null)} oncontextmenu={(event) => event.preventDefault()}></canvas>

		{#if game && live && !menu}
			<div class="sn-score" aria-label={`${t('Blue')} ${game.points[0]}, ${t('Red')} ${game.points[1]}`}>
				<b>{game.points[0]}</b><b>{game.points[1]}</b><time>{clock}</time>
			</div>
			{#if me}
				<div class="sn-me">
					<strong>{me.name}</strong><span>{me.points}</span>
					<img class="sn-me__health" src={`${ASSETS}/ui_me_health_${me.health}.png`} alt={`${t('Health')}: ${me.health}/${SNOW.health}`} draggable="false" />
					{#if me.look}<img class="sn-me__head" src={head(me.look)} alt="" draggable="false" {@attach imageError((event) => ((event.currentTarget as HTMLImageElement).style.display = 'none'))} />{/if}
				</div>
				<div class={['sn-balls', emptyAt && 'is-empty']} aria-label={`${t('Snowballs')}: ${me.balls}/${SNOW.maxBalls}`}>
					{#each { length: SNOW.maxBalls } as _, index (index)}{#if index >= SNOW.maxBalls - me.balls}<img src={`${ASSETS}/ui_ball.png`} alt="" style:top={`calc(${8.7 + index * 36.1}px * var(--s))`} draggable="false" />{/if}{/each}
				</div>
			{/if}

			{#if counting >= 0}
				<div class={['sn-count', counting === 5 && 'is-burst']} style:--at={counting} role="img" aria-label={counting === 5 ? t('Go!') : String(5 - counting)}></div>
			{/if}
			{#if game.state === 'countdown'}
				<div class="sn-banner">
					{#if me}<strong style:color={SNOW_TEAM_COLOURS[me.team]}>{t('You are :colour!', { colour: t(TEAM_NAMES[me.team]) })}</strong>{/if}
					<span>{t('Tap the snow to walk, tap an opponent to throw!')}</span>
				</div>
			{:else if me?.doing === 'stunned'}
				<div class="sn-banner sn-banner--low"><strong>{t('You are in the snow! Up again in :n...', { n: Math.max(1, Math.ceil((me.until - clockNow) / 1000)) })}</strong></div>
			{:else if me && me.balls === 0 && me.doing !== 'making'}
				<div class="sn-banner sn-banner--low"><strong>{t('No snowballs left: make one!')}</strong></div>
			{/if}
		{/if}

		{#if helpOpen}
			<div class="sn-layer">
				<section class="sn-panel sn-panel--wide" aria-label={t('How to play')}>
					<header class="sn-panel__head"><h3>{t('How to play')}</h3><button type="button" class="sn-close" onclick={() => (helpOpen = false)} aria-label={t('Close')}>×</button></header>
					<ul class="sn-help">
						<li>{@render film('help-walk', 106, 115, 4)}<span>{t('Click or tap the snow to walk there. The arrow keys work too.')}</span></li>
						<li>{@render film('help-throw1', 168, 73, 4)}<span>{t('Click or tap an opponent to throw a snowball at them.')}</span></li>
						<li>{@render film('help-throw2', 200, 130, 5)}<span>{touch ? t('Tap Straight and then a place: every tap throws a low, quick snowball there. Tap Straight again to walk.') : t('Hold Shift and click a place to throw a low, quick snowball there.')}</span></li>
						<li>{@render film('help-throw3', 200, 166, 5)}<span>{touch ? t('Tap High for a throw in a high curve: over the trees and blocks they hide behind.') : t('Hold Alt and click for a throw in a high curve: over the trees and blocks they hide behind.')}</span></li>
						<li>{@render film('help-balls', 142, 165, 5)}<span>{t('You carry up to 5 snowballs. Press Space or the big glove to make a new one: stand still for a second.')}</span></li>
						<li><img src={`${ASSETS}/help-machine.png`} alt="" draggable="false" /><span>{t('Stand at a snowball machine or a pile of snowballs to take them: that is quicker than making them.')}</span></li>
						<li class="is-text"><span>{t('A hit is 1 point for your team. After 5 hits a player lies in the snow for a moment: 5 points more!')} {t('Whoever gets up again can not be hit for 3 seconds. The team with the most points when the time is up wins.')}</span></li>
					</ul>
					<div class="sn-row"><button type="button" class="sn-btn sn-btn--go" onclick={() => (helpOpen = false)}>{t('Got it!')}</button></div>
				</section>
			</div>
		{:else if view && !game}
			<!-- The lobby: a match against robots at once, or a game for friends to join. -->
			<div class="sn-layer">
				<section class="sn-panel sn-panel--wide" aria-label="SnowStorm">
					{@render logo()}
					<p>{t('A snowball fight between two teams! Make snowballs, hide behind the trees and the ice and hit the others until they lie in the snow. The team with the most points wins.')}</p>
					{@render rules(true, { minutes, arena: arenaName }, (next) => ({ minutes, arena: arenaName } = next))}
					<div class="sn-row">
						<span>{t('Players per team')}</span>
						{#each { length: SNOW.perTeam } as _, index (index)}<button type="button" class={['sn-btn', index + 1 === perTeam && 'sn-btn--go']} aria-pressed={index + 1 === perTeam} onclick={() => (perTeam = index + 1)}>{index + 1}</button>{/each}
					</div>
					<div class="sn-row">
						<button type="button" class="sn-btn sn-btn--go" disabled={busy} onclick={() => act('robot', { rules: { minutes, arena: arenaName }, perTeam })}>🤖 {t('Play against robots')}</button>
						<button type="button" class="sn-btn" disabled={busy} onclick={() => act('create', { rules: { minutes, arena: arenaName } })}>{t('Create a game for friends')}</button>
						<button type="button" class="sn-btn" onclick={() => (helpOpen = true)}>{t('How to play')}</button>
					</div>
					<div class="sn-list">
						{#if view.games.length === 0}<p class="sn-quiet">{t('Nobody is waiting for a match right now.')}</p>{/if}
						{#each view.games as open (open.id)}
							<div class="sn-list__game">
								<span><strong>{t(":name's game", { name: open.host })}</strong><small>{ARENA_NAMES[open.rules.arena]} · {t(':n minutes', { n: open.rules.minutes })} · {open.players}/{SNOW.maxPlayers}</small></span>
								<button type="button" class="sn-btn sn-btn--go" disabled={busy} onclick={() => act('join', { gameId: open.id })}>{t('Join')}</button>
							</div>
						{/each}
					</div>
				</section>
			</div>
		{:else if game?.state === 'waiting'}
			<div class="sn-layer">
				<section class="sn-panel sn-panel--wide">
					{@render logo()}
					<h3>{t(":name's game", { name: game.host })}</h3>
					<div class="sn-teams">
						{#each teams as each (each.team)}
							<div class={['sn-team', each.yours && 'is-you']} style:--colour={SNOW_TEAM_COLOURS[each.team]}>
								<strong>{t(TEAM_NAMES[each.team])}<small>{each.players.length}/{SNOW.perTeam}</small></strong>
								{#each each.players as player (player.id)}<span class={[player.id === view?.userId && 'is-you']}>{#if player.look}<img src={head(player.look)} alt="" draggable="false" {@attach imageError((event) => ((event.currentTarget as HTMLImageElement).style.display = 'none'))} />{/if}{player.name}{player.bot ? ` (${t('robot')})` : ''}</span>{/each}
								{#if !each.yours && each.players.length < SNOW.perTeam}<button type="button" class="sn-btn" disabled={busy} onclick={() => act('team', { team: each.team })}>{t('Join this team')}</button>{/if}
							</div>
						{/each}
					</div>
					{@render rules(game.youAreHost, game.rules, (next) => act('rules', { rules: next }))}
					{#if game.youAreHost}
						<div class="sn-row">
							{#if game.players.length < SNOW.maxPlayers}<button type="button" class="sn-btn" disabled={busy} onclick={() => act('bot')}>{t('Add a robot')}</button>{/if}
							{#if game.players.some((player) => player.bot)}<button type="button" class="sn-btn" disabled={busy} onclick={() => act('bot-remove')}>{t('Remove a robot')}</button>{/if}
							<button type="button" class="sn-btn sn-btn--go" disabled={busy || teams.some((each) => !each.players.length)} onclick={() => act('start')}>{t('Start the match!')}</button>
						</div>
					{:else}<p class="sn-quiet">{t('The host starts the game.')}</p>{/if}
				</section>
			</div>
		{:else if game?.state === 'finished'}
			<div class="sn-layer">
				<section class="sn-panel">
					{@render logo()}
					<h3>{#if game.winner < 0}{t('A tie!')}{:else if me?.team === game.winner}🏆 {t('Your team wins!')}{:else}{t(':name wins!', { name: t(TEAM_NAMES[game.winner]) })}{/if}</h3>
					<div class="sn-final">
						{#each teams as each (each.team)}<div class={[game.winner === each.team && 'is-winner']} style:--colour={SNOW_TEAM_COLOURS[each.team]}><img src={`${ASSETS}/${each.team ? 'red' : 'blue'}_ball.png`} alt="" draggable="false" /><b>{each.points}</b><span>{t(TEAM_NAMES[each.team])}</span></div>{/each}
					</div>
					<table class="sn-ranking">
						<thead><tr><th>{t('Player')}</th><th>{t('Hits')}</th><th>{t('Knock-outs')}</th><th>{t('Points')}</th></tr></thead>
						<tbody>
							{#each ranking as player (player.id)}<tr class={[player.id === view?.userId && 'is-you']}><td><i style:background={SNOW_TEAM_COLOURS[player.team]}></i>{player.name}</td><td>{player.hits}</td><td>{player.stuns}</td><td>{player.points}</td></tr>{/each}
						</tbody>
					</table>
					<div class="sn-row">
						{#if game.youAreHost && teams.every((each) => each.players.length)}<button type="button" class="sn-btn sn-btn--go" disabled={busy} onclick={() => act('start')}>{t('Play again')}</button>{/if}
						<button type="button" class="sn-btn" disabled={busy} onclick={() => act('leave')}>{t('Back to the lobby')}</button>
					</div>
					{#if !game.youAreHost}<p class="sn-quiet">{t('Waiting for :name to start a new game...', { name: game.host })}</p>{/if}
				</section>
			</div>
		{:else if !view}
			<div class="sn-layer"><p class="sn-loading">{t('Loading...')}</p></div>
		{/if}
	</div>

	{#if game && live && me && !menu}
		<div class="sn-controls">
			<button type="button" class={['sn-throw', aiming === 'quick' && 'is-on']} aria-pressed={aiming === 'quick'} onclick={() => (aiming = aiming === 'quick' ? null : 'quick')}><svg viewBox="0 0 40 24" aria-hidden="true"><path d="M3 17h27m-6-6 7 6-7 6" /></svg><span>{t('Straight')}{touch ? '' : ' (Shift)'}</span></button>
			<button type="button" class={['sn-throw', aiming === 'long' && 'is-on']} aria-pressed={aiming === 'long'} onclick={() => (aiming = aiming === 'long' ? null : 'long')}><svg viewBox="0 0 40 24" aria-hidden="true"><path d="M3 21C9-2 27-2 33 18m-9-4 9 6 4-10" /></svg><span>{t('High')}{touch ? '' : ' (Alt)'}</span></button>
			<button type="button" class="sn-make" disabled={!canPlay || me.balls >= SNOW.maxBalls || me.doing !== 'normal'} onclick={(event) => { make(); event.currentTarget.blur(); }}><i></i><span>{t('Make a snowball')}{touch ? '' : ' (Space)'}</span></button>
		</div>
	{/if}

	<div class="sn-topbar">
		{#if touch && live && !menu}
			<!-- In a match on a phone: small, by their pictures. -->
			<button type="button" class="sn-btn" onclick={() => (helpOpen = true)} aria-label={t('How to play')}>?</button>
			<button type="button" class={['sn-btn', !soundOn && 'is-off']} onclick={toggleSound} aria-label={soundOn ? t('Sound off') : t('Sound on')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={soundOn ? 'M4 9v6h4l5 4V5L8 9zM16 9c2 2 2 4 0 6M19 6c4 4 4 8 0 12' : 'M4 9v6h4l5 4V5L8 9zM16 9l6 6M22 9l-6 6'} /></svg></button>
			<button type="button" class="sn-btn" onclick={toggleFull} aria-label={full ? t('Exit full screen') : t('Full screen')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={full ? 'M9 3v6H3M15 3v6h6M9 21v-6H3M15 21v-6h6' : 'M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6'} /></svg></button>
			<button type="button" class="sn-btn sn-btn--stop" disabled={busy} onclick={() => (leaving ? act('leave') : (leaving = true))} aria-label={t('Leave the game')}>{leaving ? t('Leave the game') : '✕'}</button>
		{:else}
			<button type="button" class="sn-btn" onclick={() => (helpOpen = true)}>{t('How to play')}</button>
			<button type="button" class="sn-btn" onclick={toggleSound}>{soundOn ? t('Sound off') : t('Sound on')}</button>
			<button type="button" class="sn-btn" onclick={toggleFull}>{full ? t('Exit full screen') : t('Full screen')}</button>
			{#if game}<button type="button" class="sn-btn sn-btn--stop" disabled={busy} onclick={() => act('leave')}>{t('Leave the game')}</button>{/if}
		{/if}
	</div>

	{#if problem}<div class="sn-toast" role="alert">{t(problem)}</div>{/if}
</div>

<style>
	.sn {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 10px;
		color: #12384f;
	}
	.sn.is-full {
		position: fixed;
		inset: 0;
		z-index: 1000;
		padding: 8px;
		background: #0f3a55;
		justify-content: safe center;
		overflow: auto;
		overscroll-behavior: contain;
	}
	.sn-stage {
		/* how large the pictures over the arena are */
		--s: 1;
		position: relative;
		flex: none;
		width: 100%;
		max-width: 1100px;
		margin: 0 auto;
		aspect-ratio: 16 / 9;
		border-radius: 12px;
		overflow: hidden;
		box-shadow: 0 4px 18px rgb(0 0 0 / 0.25);
		background: linear-gradient(#8cc8ec, #dff1fb);
		container-type: inline-size;
	}
	.is-full .sn-stage {
		max-width: min(100%, calc((100dvh - 150px) * 16 / 9));
	}
	.sn-stage.is-menu {
		aspect-ratio: auto;
		min-height: min(540px, 56.25vw);
	}
	.is-full .sn-stage.is-menu {
		max-width: 1100px;
	}
	.sn-stage canvas {
		position: absolute;
		inset: 0;
		display: block;
		width: 100%;
		height: 100%;
		user-select: none;
		-webkit-user-select: none;
		touch-action: manipulation;
		cursor: pointer;
	}
	.sn-stage canvas.is-aiming {
		cursor: crosshair;
	}

	/* ---- over the arena: the points, you and your snowballs, in the pictures of the original */
	.sn-score,
	.sn-me,
	.sn-balls {
		position: absolute;
		background-size: 100% 100%;
		pointer-events: none;
	}
	.sn-score {
		top: 6px;
		left: 50%;
		translate: -50%;
		width: calc(188px * var(--s));
		height: calc(147px * var(--s));
		background-image: url('/assets/games/snowstorm/ui_timer_and_points.png');
	}
	.sn-score b,
	.sn-score time {
		position: absolute;
		text-align: center;
		font-weight: 800;
		font-variant-numeric: tabular-nums;
	}
	.sn-score b {
		top: calc(36px * var(--s));
		width: calc(54px * var(--s));
		line-height: calc(34px * var(--s));
		font-size: calc(24px * var(--s));
		left: calc(30px * var(--s));
		color: #1c7bb0;
	}
	.sn-score b + b {
		left: calc(105px * var(--s));
		color: #c43a34;
	}
	.sn-score time {
		top: calc(88px * var(--s));
		inset-inline: 0;
		line-height: calc(58px * var(--s));
		font-size: calc(34px * var(--s));
	}
	.sn-me {
		top: 8px;
		left: 8px;
		width: calc(171px * var(--s));
		height: calc(73px * var(--s));
		background-image: url('/assets/games/snowstorm/ui_me_bg.png');
	}
	.sn-me strong,
	.sn-me > span {
		position: absolute;
		left: calc(8px * var(--s));
		width: calc(56px * var(--s));
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.sn-me strong {
		top: calc(12px * var(--s));
		font-size: max(10px, 12px * var(--s));
	}
	.sn-me > span {
		top: calc(30px * var(--s));
		font-size: calc(24px * var(--s));
		line-height: 1.2;
		font-weight: 800;
	}
	.sn-me__health {
		position: absolute;
		left: calc(72px * var(--s));
		top: calc(13px * var(--s));
		width: calc(8px * var(--s));
		height: calc(46px * var(--s));
	}
	.sn-me__head {
		position: absolute;
		left: calc(100px * var(--s));
		top: calc(8px * var(--s));
		width: calc(56px * var(--s));
		height: calc(56px * var(--s));
		object-fit: contain;
		image-rendering: pixelated;
	}
	.sn-balls {
		top: calc(8px + 80px * var(--s));
		left: 8px;
		width: calc(57px * var(--s));
		height: calc(202px * var(--s));
		background-image: url('/assets/games/snowstorm/ui_ball_indicator_bg.png');
	}
	.sn-balls img {
		position: absolute;
		left: calc(13.5px * var(--s));
		width: calc(29px * var(--s));
		height: calc(29px * var(--s));
	}
	.sn-balls.is-empty::after {
		content: '';
		position: absolute;
		left: calc(13.5px * var(--s));
		top: calc(14px * var(--s));
		width: calc(29px * var(--s));
		height: calc(173px * var(--s));
		background: url('/assets/games/snowstorm/ui-empty.png') 0 0 / 400% 100%;
		animation: sn-empty 0.6s steps(4) both;
	}
	@keyframes sn-empty {
		to {
			background-position-x: 133.33%;
		}
	}
	/* The numbers of the countdown, side by side on one picture of 12; the last one bursts. */
	.sn-count {
		--z: 1;
		position: absolute;
		left: 50%;
		top: 47%;
		width: calc(164px * var(--z));
		height: calc(164px * var(--z));
		translate: -50% -50%;
		background: url('/assets/games/snowstorm/countdown.png') calc(var(--at) * -164px * var(--z)) 0 / auto 100% no-repeat;
		image-rendering: pixelated;
		pointer-events: none;
	}
	.sn-count.is-burst {
		animation: sn-burst 0.7s steps(7) forwards;
	}
	@keyframes sn-burst {
		to {
			background-position-x: calc(12 * -164px * var(--z));
		}
	}
	@container (min-width: 900px) {
		.sn-count {
			--z: 2;
		}
	}
	.sn-banner {
		position: absolute;
		left: 50%;
		top: 76%;
		translate: -50% -50%;
		width: 92%;
		display: flex;
		flex-direction: column;
		align-items: center;
		color: #fff;
		text-align: center;
		text-shadow: 0 0 3px #12384f, 0 0 3px #12384f, 0 2px 6px #12384f;
		pointer-events: none;
	}
	.sn-banner strong {
		font-size: max(18px, 2.8cqw);
	}
	.sn-banner span {
		font-size: max(14px, 1.7cqw);
	}
	.sn-banner--low {
		top: auto;
		bottom: 5%;
		translate: -50%;
	}
	.sn-banner--low strong {
		font-size: max(14px, 1.8cqw);
	}

	/* ---- the panels */
	.sn-layer {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		padding: 2cqw;
		background: rgb(15 58 85 / 0.35);
		overflow: auto;
	}
	.is-menu .sn-layer {
		position: relative;
		min-height: inherit;
	}
	.sn-panel {
		box-sizing: border-box;
		width: min(460px, 100%);
		padding: 16px 18px;
		border-radius: 12px;
		background: #f4fafe;
		border: 3px solid #fff;
		box-shadow: 0 6px 24px rgb(0 40 70 / 0.35);
		font-size: 14px;
	}
	.sn-panel--wide {
		width: min(620px, 100%);
	}
	.sn-panel h3 {
		margin: 0 0 8px;
		font-size: 18px;
	}
	.sn-panel p {
		margin: 0 0 10px;
	}
	.sn-logo {
		display: block;
		max-width: 100%;
		height: auto;
		margin: 0 auto 10px;
	}
	.sn-panel__head {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	.sn-close {
		border: 0;
		background: none;
		font-size: 24px;
		line-height: 1;
		cursor: pointer;
		color: inherit;
	}
	.sn-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		margin: 10px 0;
	}
	.sn-row > span:first-child {
		min-width: 64px;
		font-weight: 700;
	}
	.sn-btn {
		padding: 7px 14px;
		border: 0;
		border-radius: 8px;
		background: #cfe6f4;
		color: #12384f;
		font: inherit;
		font-weight: 700;
		cursor: pointer;
	}
	.sn-btn:disabled {
		opacity: 0.55;
		cursor: default;
	}
	.sn-btn--go {
		background: #1f7fb6;
		color: #fff;
	}
	/* The rules as somebody sees them who does not host: the ones picked stay clear. */
	.sn-btn--go[aria-pressed='true']:disabled {
		opacity: 0.85;
	}
	.sn-btn--stop {
		background: #d0453d;
		color: #fff;
	}
	.sn-arenas {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 8px;
	}
	.sn-arenas .sn-btn {
		padding: 4px 4px 6px;
		font-size: 13px;
	}
	.sn-arenas img {
		display: block;
		width: 100%;
		aspect-ratio: 191 / 97;
		object-fit: cover;
		margin-bottom: 4px;
		border-radius: 6px;
	}
	.sn-list {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.sn-list__game {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
		padding: 8px 10px;
		border-radius: 8px;
		background: #dfeff9;
	}
	.sn-list__game small {
		display: block;
	}
	.sn-quiet {
		color: #3f6a83;
	}
	.sn-loading {
		color: #12384f;
		font-weight: 700;
	}
	.sn-teams {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 8px;
		margin-bottom: 10px;
	}
	.sn-team {
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding: 0 8px 8px;
		border-radius: 8px;
		background: #dfeff9;
		overflow: hidden;
		overflow-wrap: anywhere;
	}
	.sn-team.is-you {
		box-shadow: 0 0 0 2px #ffc93c;
	}
	.sn-team strong {
		display: flex;
		justify-content: space-between;
		margin: 0 -8px 2px;
		padding: 5px 8px;
		background: color-mix(in srgb, var(--colour), #000 28%);
		color: #fff;
	}
	.sn-team span {
		display: flex;
		align-items: center;
		gap: 6px;
		min-height: 30px;
	}
	.sn-team span.is-you {
		font-weight: 700;
	}
	.sn-team span img {
		width: 27px;
		height: 30px;
		object-fit: contain;
	}
	.sn-team .sn-btn {
		margin-top: auto;
		background: #fff;
	}
	.sn-final {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 8px;
		margin-bottom: 10px;
	}
	.sn-final div {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 6px 10px;
		border-radius: 10px;
		border: 3px solid var(--colour);
		background: #fff;
		opacity: 0.75;
	}
	.sn-final .is-winner {
		opacity: 1;
		background: #fff3c4;
	}
	.sn-final img {
		width: 40px;
	}
	.sn-final b {
		font-size: 26px;
	}
	.sn-ranking {
		width: 100%;
		border-collapse: collapse;
	}
	.sn-ranking th,
	.sn-ranking td {
		padding: 4px 6px;
		text-align: right;
	}
	.sn-ranking th:first-child,
	.sn-ranking td:first-child {
		text-align: left;
		overflow-wrap: anywhere;
	}
	.sn-ranking td {
		border-top: 1px solid #cfe6f4;
	}
	.sn-ranking i {
		display: inline-block;
		width: 11px;
		height: 11px;
		margin-right: 6px;
		border-radius: 50%;
	}
	.sn-ranking .is-you {
		background: #fff3c4;
		font-weight: 700;
	}

	/* How to play: the moving pictures of the original. */
	.sn-help {
		list-style: none;
		margin: 0 0 6px;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
		gap: 10px;
	}
	.sn-help li {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: flex-end;
		gap: 6px;
		padding: 8px;
		border-radius: 10px;
		background: #dcecf7;
		text-align: center;
	}
	.sn-help .is-text {
		grid-column: 1 / -1;
	}
	.sn-film {
		display: block;
		background: var(--sheet) 0 0 no-repeat;
		animation: sn-film 2s infinite;
	}
	@keyframes sn-film {
		to {
			background-position-x: var(--end);
		}
	}

	/* ---- the buttons under the arena */
	.sn-controls {
		display: flex;
		justify-content: center;
		gap: 10px;
		width: 100%;
		max-width: 1100px;
		margin: 0 auto;
	}
	.sn-throw,
	.sn-make {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		min-height: 56px;
		padding: 4px 16px;
		border: 3px solid #fff;
		border-radius: 12px;
		background: #b9dbf0;
		color: #12384f;
		font: inherit;
		font-weight: 800;
		line-height: 1.15;
		cursor: pointer;
		touch-action: manipulation;
		box-shadow: 0 3px 0 rgb(0 60 100 / 0.3);
	}
	.sn-throw svg {
		width: 40px;
		height: 24px;
		fill: none;
		stroke: currentColor;
		stroke-width: 3.5;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.sn-throw.is-on {
		background: #ffcf3f;
		box-shadow: 0 0 0 3px #e08a00;
	}
	.sn-make {
		background: #9be24c;
	}
	.sn-make i {
		flex: none;
		width: 45px;
		height: 42px;
		background: url('/assets/games/snowstorm/ui_make_balls_up.png') center 78% / 57px 58px;
	}
	.sn-make:active i {
		background-image: url('/assets/games/snowstorm/ui_make_balls_down.png');
	}
	.sn-make:disabled {
		filter: saturate(0.35);
		opacity: 0.8;
		cursor: default;
	}
	.sn-topbar {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		justify-content: center;
	}
	.sn-topbar svg {
		width: 22px;
		height: 22px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.6;
	}
	.sn-toast {
		position: absolute;
		left: 50%;
		top: 12px;
		translate: -50%;
		padding: 8px 14px;
		border-radius: 8px;
		background: #12384f;
		color: #fff;
		z-index: 5;
	}

	@media (max-width: 760px) {
		.sn-stage {
			--s: 0.7;
		}
	}
	@media (max-width: 480px) {
		.sn-stage {
			--s: 0.6;
		}
		.sn-panel {
			padding: 12px;
			font-size: 13px;
		}
	}

	/* A small phone: the points beside your own panel. */
	@media (max-width: 400px) {
		.sn-score {
			left: auto;
			right: 6px;
			translate: none;
		}
	}

	/* ---- a phone or tablet */
	.sn.is-touch {
		-webkit-tap-highlight-color: transparent;
	}
	.is-touch .sn-btn,
	.is-touch .sn-close {
		min-width: 44px;
		min-height: 44px;
		touch-action: manipulation;
	}
	.is-live.is-touch {
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
	}
	.is-live.is-touch .sn-topbar {
		flex-wrap: nowrap;
	}
	.is-live.is-touch .sn-topbar .sn-btn {
		display: grid;
		place-items: center;
		padding: 4px 8px;
		font-size: 17px;
		line-height: 1.1;
	}
	.is-live.is-touch .sn-throw,
	.is-live.is-touch .sn-make {
		flex: 1;
		flex-direction: column;
		gap: 0;
		min-width: 0;
		min-height: 76px;
		padding: 4px 6px;
		font-size: 13px;
	}
	/* Held upright: a high arena, the buttons under it. */
	@media (orientation: portrait) {
		.is-live.is-touch .sn-stage {
			aspect-ratio: 5 / 6;
			max-height: calc(100dvh - 170px);
		}
		.is-live.is-touch.is-full .sn-stage {
			aspect-ratio: auto;
			height: calc(100dvh - 166px);
			max-width: none;
		}
	}
	/* Held sideways: the arena fills the screen, the buttons lie over it. */
	@media (orientation: landscape) {
		.is-live.is-touch .sn-stage {
			max-width: none;
			max-height: calc(100dvh - 12px);
		}
		.is-live.is-touch.is-full {
			padding: 0;
		}
		.is-live.is-touch.is-full .sn-stage {
			aspect-ratio: auto;
			height: 100dvh;
			max-height: none;
			border-radius: 0;
		}
		.is-live.is-touch .sn-controls {
			position: absolute;
			right: 10px;
			bottom: 10px;
			width: auto;
			align-items: flex-end;
			pointer-events: none;
		}
		.is-live.is-touch .sn-controls button {
			flex: none;
			width: 78px;
			min-height: 78px;
			border-radius: 50%;
			font-size: 11px;
			pointer-events: auto;
		}
		.is-live.is-touch .sn-throw svg {
			height: 20px;
		}
		.is-live.is-touch .sn-make i {
			height: 36px;
		}
		.is-live.is-touch .sn-topbar {
			position: absolute;
			top: 8px;
			right: 10px;
			gap: 6px;
		}
		.is-live.is-touch .sn-topbar .sn-btn {
			opacity: 0.88;
		}
		.is-live.is-touch .sn-stage {
			--s: 0.7;
		}
	}
</style>
