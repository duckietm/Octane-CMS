<script lang="ts">
	import { onMount } from 'svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { imageError } from '#lib/imageError.ts';
	import {
		AIR,
		SPLATARENA,
		SPLATARENA_ARENA_NAMES,
		SPLATARENA_COLOURS,
		SPLATARENA_DEFAULT_RULES,
		SPLATARENA_POWERS,
		SPLATARENA_REFUSALS,
		SPLATARENA_SILENT,
		STAIRS,
		arenaHeight,
		arenaSize,
		blankBoard,
		tileLevel,
		tileOwner,
		type Scenery,
		type SplatArenaAction,
		type SplatArenaEvent,
		type SplatArenaGameView,
		type SplatArenaName,
		type SplatArenaPlayerView,
		type SplatArenaPower,
		type SplatArenaView
	} from './splatArena';
	import { GARDEN_ORIGIN, GARDEN_SCENERY } from './splatArenaGarden';
	import { enterFull, exitFull, touchScreen, type FullMode } from './fullscreen';
	import { playSynth, unlockSound, type Synth } from './sound';

	/**
	 * Splat Arena in the browser: the floating arena drawn on a 960x540 canvas that scales with the page, the players
	 * as their own avatars. The server decides everything (/api/games/splatarena); this asks how the match stands about
	 * eight times a second, bounces the players on smoothly in between and sends where the player heads: the arrow keys
	 * or WASD (held: that way, let go: on the spot), a click or tap on a tile (there), Space to use the power-up held.
	 */
	let { avatarImager }: { avatarImager: string } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const API = '/api/games/splatarena';

	// ---- the stage
	const WIDTH = 960;
	const HEIGHT = 540;
	const SCALE = 2;
	const EDGE = 16;
	const HOP_HEIGHT = 26;

	/** How an arena lies on the canvas. */
	interface Stage {
		/** Half a tile's width and height, and the middle of tile (0, 0). */
		hw: number;
		hh: number;
		ox: number;
		oy: number;
		/** How far up the screen one step of height is. */
		rise: number;
		/** The size of the players and power-ups, 1 on tiles of 64x32. */
		unit: number;
		/** The arena's own picture, which has the blank tiles on it, and where it is drawn. */
		art?: { src: string; x: number; y: number; width: number; height: number; scale: number; scenery: Scenery[]; beside: string };
	}

	const PLAIN: Stage = { hw: 32, hh: 16, ox: WIDTH / 2, oy: 92, rise: 8, unit: 1 };

	/** A picture drawn `scale` times its size at the bottom of the canvas; tile (0, 0) of 32x16, not raised, has its middle at (x, y) on it, a step of height is `rise` on it. `beside` is the colour left and right of it. */
	const artStage = (src: string, width: number, height: number, x: number, y: number, scale: number, rise = 8, scenery: Scenery[] = [], beside = '#000'): Stage => {
		const left = Math.round((WIDTH - width * scale) / 2);
		const top = Math.round(HEIGHT - height * scale);
		return { hw: 16 * scale, hh: 8 * scale, ox: left + x * scale, oy: top + y * scale, rise: rise * scale, unit: scale / 2, art: { src, x: left, y: top, width: width * scale, height: height * scale, scale, scenery, beside } };
	};

	const FOAM = ['/assets/games/splatarena/bb2_arena_2_foam_1.png', '/assets/games/splatarena/bb2_arena_2_foam_2.png', '/assets/games/splatarena/bb2_arena_2_foam_3.png', '/assets/games/splatarena/bb2_arena_2_foam_4.png'];
	const GLIMMER = ['/assets/games/splatarena/bb2_arena_2_glimmer_1.png', '/assets/games/splatarena/bb2_arena_2_glimmer_2.png', '/assets/games/splatarena/bb2_arena_2_glimmer_3.png', '/assets/games/splatarena/bb2_arena_2_glimmer_4.png'];
	const PALM = ['/assets/games/splatarena/bb2_arena_2_palm1.png', '/assets/games/splatarena/bb2_arena_2_palm2.png', '/assets/games/splatarena/bb2_arena_2_palm3.png', '/assets/games/splatarena/bb2_arena_2_palm2.png'];
	const TRUNK = ['/assets/games/splatarena/bb2_arena_2_f.png'];

	/** The arenas with a picture of their own; the others are drawn in the sky. */
	const STAGES: Partial<Record<SplatArenaName, Stage>> = {
		classic: artStage('/assets/games/splatarena/bb_arena.png', 636, 392, 317.5, 52, 1.25),
		// As wide as the canvas: only clouds fall off the top.
		summit: artStage('/assets/games/splatarena/bb_arena_1.png', 720, 488, 357.5, 96, 4 / 3),
		beach: artStage('/assets/games/splatarena/bb2_arena_2.png', 720, 488, 237.5, 118, 4 / 3, 16, [
			// The waterfall and the small one downstream, whose foam goes behind the corner of the wall.
			{ pictures: GLIMMER, x: 493, y: 149, ms: 140 },
			{ pictures: GLIMMER, x: 516, y: 160, ms: 170 },
			{ pictures: FOAM, x: 485, y: 225, ms: 160 },
			{ pictures: GLIMMER, x: 136, y: 416, ms: 150 },
			{ pictures: FOAM, x: 126, y: 435, ms: 180 },
			{ pictures: ['/assets/games/splatarena/bb2_arena_2_foammask.png'], x: 159, y: 428 },
			// Two palms on the sand.
			{ pictures: TRUNK, x: 390, y: 155 },
			{ pictures: PALM, x: 374, y: 122, ms: 420 },
			{ pictures: TRUNK, x: 36, y: 399 },
			{ pictures: PALM, x: 20, y: 366, ms: 510 }
		]),
		// Smaller than as wide as the canvas: the maze goes all the way down, the duck all the way up.
		garden: artStage('/assets/games/splatarena/bb_arena_3.png', 720, 488, GARDEN_ORIGIN.x, GARDEN_ORIGIN.y, 1.2, 16, GARDEN_SCENERY, '#2c5a1e')
	};

	const POWER_NAMES: Record<SplatArenaPower, string> = { bomb: 'Paint bomb', turbo: 'Turbo shoes', gust: 'Gust', shield: 'Shield', freeze: 'Freeze' };
	const POWER_TEXTS: Record<SplatArenaPower, string> = {
		bomb: 'Paints the tiles all around you at once.',
		turbo: 'Bounce much quicker for a few seconds.',
		gust: 'Blows the players near you a tile away and leaves them dizzy.',
		shield: 'Nobody can paint over your tiles for a few seconds.',
		freeze: 'The players near you can not move or paint for a moment.'
	};
	const ARENA_NAMES: Record<SplatArenaName, string> = { park: 'Park', pond: 'Pond', cross: 'Cross', classic: 'Classic', summit: 'Sky Summit', beach: 'Pirate Beach', garden: 'Statue Garden' };
	const COLOUR_NAMES = ['Coral', 'Sky', 'Lime', 'Violet'];

	const SOUNDS: Record<string, Synth[]> = {
		lock: [
			{ wave: 'triangle', from: 660, ms: 90, volume: 0.22 },
			{ wave: 'triangle', from: 990, ms: 140, volume: 0.22, delayMs: 80 }
		],
		pickup: [{ wave: 'sine', from: 520, to: 1040, ms: 220, volume: 0.25 }],
		bomb: [
			{ wave: 'noise', from: 900, to: 200, ms: 380, volume: 0.5 },
			{ wave: 'sine', from: 160, to: 60, ms: 300, volume: 0.35 }
		],
		turbo: [{ wave: 'square', from: 300, to: 900, ms: 260, volume: 0.12 }],
		gust: [{ wave: 'noise', from: 400, to: 2200, ms: 420, volume: 0.3 }],
		shield: [{ wave: 'sine', from: 440, to: 660, ms: 320, volume: 0.22 }],
		freeze: [
			{ wave: 'triangle', from: 1800, to: 1200, ms: 300, volume: 0.15 },
			{ wave: 'triangle', from: 2400, to: 1600, ms: 300, volume: 0.1, delayMs: 60 }
		],
		count: [{ wave: 'triangle', from: 660, ms: 140, volume: 0.25 }],
		go: [{ wave: 'triangle', from: 880, to: 1320, ms: 320, volume: 0.3 }],
		won: [
			{ wave: 'triangle', from: 523, ms: 160, volume: 0.3 },
			{ wave: 'triangle', from: 659, ms: 160, volume: 0.3, delayMs: 150 },
			{ wave: 'triangle', from: 784, ms: 320, volume: 0.3, delayMs: 300 }
		]
	};

	let view = $state<SplatArenaView | null>(null);
	let problem = $state('');
	let busy = $state(false);
	let minutes = $state(SPLATARENA_DEFAULT_RULES.minutes);
	let arenaName = $state<SplatArenaName>(SPLATARENA_DEFAULT_RULES.arena);
	let robots = $state(1);
	let helpOpen = $state(false);
	let now = $state(0);
	let receivedAt = $state(0);
	let soundOn = $state(true);
	let shown = $state(true);
	let fullMode = $state<FullMode | null>(null);
	let touch = $state(false);
	let room: HTMLDivElement | undefined = $state();
	let canvas: HTMLCanvasElement | undefined = $state();

	let lastSeq = 0;
	let lastGame = 0;
	let lastCount = 0;
	let polling = false;
	/** The way the held keys point (sent when it changes). */
	let heading = '0,0';
	const held = new Set<string>();

	const game = $derived(view?.game ?? null);
	const you = $derived(view?.userId ?? 0);
	/** The arena shown: the game's, or the one picked in the lobby. */
	const shownArena = $derived(game?.rules.arena ?? arenaName);
	const size = $derived(arenaSize(shownArena));
	/** A tile's place in the board. */
	const placeAt = (x: number, y: number) => y * size.width + x;
	const stage = $derived(STAGES[shownArena] ?? PLAIN);
	const me = $derived(game?.players.find((player) => player.you) ?? null);
	const live = $derived(game?.state === 'countdown' || game?.state === 'playing');
	const since = $derived(Math.max(0, now - receivedAt));
	const full = $derived(fullMode !== null);
	/** A panel over the arena (the lobby, the help, the end of a match): the stage grows to fit it on a small screen. */
	const menu = $derived(helpOpen || !game || game.state === 'waiting' || game.state === 'finished');
	const left = $derived(Math.max(0, (game?.timeLeft ?? 0) - since));

	const sound = (name: keyof typeof SOUNDS, volume = 1) => {
		if (soundOn) playSynth(SOUNDS[name].map((part) => ({ ...part, volume: (part.volume ?? 0.3) * volume })));
	};

	const toggleSound = () => {
		soundOn = !soundOn;
		localStorage.setItem('splatarena.sound', soundOn ? 'on' : 'off');
	};

	const toggleFull = async () => {
		if (fullMode) {
			exitFull(fullMode);
			fullMode = null;
		} else if (room) fullMode = await enterFull(room, true);
	};

	const head = (look: string) => `${avatarImager}${look}&headonly=1&direction=2&head_direction=3&gesture=sml&size=s`;
	const nameOf = (userId: number) => game?.players.find((player) => player.userId === userId)?.name ?? '';

	// ---- talking to the server

	const take = (next: SplatArenaView) => {
		const current = next.game;

		if ((current?.id ?? 0) !== lastGame) {
			lastGame = current?.id ?? 0;
			lastSeq = Math.max(0, ...(current?.log ?? []).map((event) => event.seq));
		} else if (current) {
			for (const event of current.log) {
				if (event.seq <= lastSeq) continue;
				lastSeq = event.seq;
				const mine = event.userId === next.userId;
				if (event.type === 'lock' && mine) sound('lock');
				if (event.type === 'pickup' && mine) sound('pickup');
				if (event.type === 'use') sound(SPLATARENA_POWERS[event.a] ?? 'pickup', mine ? 1 : 0.6);
				if (event.type === 'go') sound('go');
				if (event.type === 'end' && current.winners.includes(next.userId)) sound('won');
			}
		}

		if (current?.state === 'waiting') {
			minutes = current.rules.minutes;
			arenaName = current.rules.arena;
		}
		if (current?.state !== 'playing') heading = '0,0';
		receivedAt = performance.now();
		now = receivedAt;
		view = next;
	};

	const refusedText = (code: string): string | null => (SPLATARENA_SILENT.includes(code) ? null : (SPLATARENA_REFUSALS[code] ?? 'Something went wrong, try again.'));

	const send = async (action: SplatArenaAction | null, extra: Record<string, unknown> = {}): Promise<void> => {
		const response = await fetch(API, action ? { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ action, ...extra }) } : { headers: { accept: 'application/json' } });
		const answer = await response.json().catch(() => null);
		if (response.ok && answer) return take(answer);
		if (response.status === 401) problem = 'Your session has expired. Reload the page and try again.';
		else if (response.status === 409 && answer?.refused) {
			const text = refusedText(answer.refused);
			if (text) problem = text;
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
	const act = async (action: SplatArenaAction, extra: Record<string, unknown> = {}) => {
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

	const canMove = $derived(game?.state === 'playing' && me !== null);
	const frozen = $derived(me !== null && me.frozenLeft - since > 0);

	const command = (action: 'move' | 'goto' | 'use', extra: Record<string, unknown> = {}) => {
		if (!canMove) return;
		send(action, extra).catch(() => undefined);
	};

	/** The held keys as a way on the arena: up is up the screen (both x and y less), right is right (x more, y less). */
	const steer = () => {
		let sx = 0;
		let sy = 0;
		if (held.has('up')) sy--;
		if (held.has('down')) sy++;
		if (held.has('left')) sx--;
		if (held.has('right')) sx++;
		const dx = Math.sign(sx + sy);
		const dy = Math.sign(sy - sx);
		const next = `${dx},${dy}`;
		if (next === heading) return;
		heading = next;
		command('move', { dx, dy });
	};

	/** The tile under a point of the canvas (in its own 960x540 numbers). */
	const tileAt = (cx: number, cy: number, board: number[]) => {
		// The front one first: a tile lies where its height puts it.
		for (let place = board.length - 1; place >= 0; place--) {
			if (board[place] === AIR) continue;
			const x = place % size.width;
			const y = Math.floor(place / size.width);
			const { sx, sy } = screen(x, y, arenaHeight(shownArena, x, y));
			if (Math.abs(cx - sx) / stage.hw + Math.abs(cy - sy) / stage.hh <= 1) return { x, y };
		}
		return null;
	};

	const tap = (event: PointerEvent) => {
		if (!canMove || !canvas || !game) return;
		const box = canvas.getBoundingClientRect();
		// The canvas is drawn "cover" into its box: the same scale both ways, centred.
		const scale = Math.max(box.width / WIDTH, box.height / HEIGHT);
		const cx = (event.clientX - box.left - (box.width - WIDTH * scale) / 2) / scale;
		const cy = (event.clientY - box.top - (box.height - HEIGHT * scale) / 2) / scale;
		const tile = tileAt(cx, cy, game.board);
		if (!tile) return;
		const { x, y } = tile;
		heading = '0,0';
		marker = { x, y, at: performance.now() };
		command('goto', { x, y });
	};

	let marker: { x: number; y: number; at: number } | null = null;

	// ---- what is drawn

	const recent = (type: SplatArenaEvent['type'], within: number) => (game ? game.log.filter((event) => event.type === type && event.ago + since <= within) : []);

	const countdown = $derived(game?.state === 'countdown' ? Math.max(1, Math.ceil(left / 1000)) : 0);
	const goShown = $derived(game?.state === 'playing' && recent('go', 700).length > 0);
	const clock = $derived(`${Math.floor(left / 60_000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`);
	const ranking = $derived(game ? [...game.players].sort((a, b) => b.points - a.points) : []);
	const lastUse = $derived.by(() => {
		const used = recent('use', 1600).at(-1);
		if (!used) return null;
		const kind = SPLATARENA_POWERS[used.a];
		return kind ? { kind, name: used.userId === you ? t('You') : nameOf(used.userId) } : null;
	});

	$effect(() => {
		if (countdown && countdown !== lastCount) sound('count');
		lastCount = countdown;
	});

	/** Each look's picture, each way it faces, and the arenas' own: loaded once, drawn on the canvas once it is there. */
	const pictures = new Map<string, HTMLImageElement | null>();
	const avatar = (look: string, facing: number, small: boolean) => picture(`${avatarImager}${look}&direction=${facing}&head_direction=${facing}&gesture=sml${small ? '&size=s' : ''}`);
	const picture = (url: string): HTMLImageElement | null => {
		if (!pictures.has(url)) {
			const image = new Image();
			pictures.set(url, null);
			image.onload = () => pictures.set(url, image);
			image.src = url;
		}
		return pictures.get(url) ?? null;
	};

	const screen = (x: number, y: number, height: number) => ({ sx: stage.ox + (x - y) * stage.hw, sy: stage.oy + (x + y) * stage.hh - height * stage.rise });

	const diamond = (ctx: CanvasRenderingContext2D, sx: number, sy: number, hw = stage.hw, hh = stage.hh) => {
		ctx.beginPath();
		ctx.moveTo(sx, sy - hh);
		ctx.lineTo(sx + hw, sy);
		ctx.lineTo(sx, sy + hh);
		ctx.lineTo(sx - hw, sy);
		ctx.closePath();
	};

	const tileColour = (tile: number, x: number, y: number): string => {
		if (tile === STAIRS) return '#c9b48f';
		const owner = tileOwner(tile);
		if (owner < 0) return (x + y) % 2 ? '#e3dcf2' : '#ece7f7';
		const colour = SPLATARENA_COLOURS[owner];
		const level = tileLevel(tile);
		return level >= SPLATARENA.lockAt ? colour.full : level === 2 ? colour.mid : colour.light;
	};

	/** The sky behind the arena: dusk, some stars, the moon. Drawn once. */
	let backdrop: HTMLCanvasElement | null = null;
	const sky = (): HTMLCanvasElement => {
		if (backdrop) return backdrop;
		backdrop = document.createElement('canvas');
		backdrop.width = WIDTH * SCALE;
		backdrop.height = HEIGHT * SCALE;
		const ctx = backdrop.getContext('2d')!;
		ctx.scale(SCALE, SCALE);
		const gradient = ctx.createLinearGradient(0, 0, 0, HEIGHT);
		gradient.addColorStop(0, '#231c45');
		gradient.addColorStop(0.65, '#5b3786');
		gradient.addColorStop(1, '#f2876b');
		ctx.fillStyle = gradient;
		ctx.fillRect(0, 0, WIDTH, HEIGHT);
		let seed = 11;
		const random = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
		for (let star = 0; star < 90; star++) {
			ctx.globalAlpha = 0.3 + random() * 0.6;
			ctx.fillStyle = '#fff';
			ctx.beginPath();
			ctx.arc(random() * WIDTH, random() * HEIGHT * 0.6, random() < 0.85 ? 1 : 1.8, 0, Math.PI * 2);
			ctx.fill();
		}
		ctx.globalAlpha = 0.9;
		ctx.fillStyle = '#fff4d6';
		ctx.beginPath();
		ctx.arc(110, 90, 34, 0, Math.PI * 2);
		ctx.fill();
		ctx.globalAlpha = 1;
		return backdrop;
	};

	const drawPower = (ctx: CanvasRenderingContext2D, kind: SplatArenaPower, sx: number, sy: number, at: number) => {
		const bob = Math.sin(at / 260 + sx) * 3;
		ctx.save();
		ctx.translate(sx, sy);
		ctx.scale(stage.unit, stage.unit);
		ctx.fillStyle = 'rgb(0 0 0 / 0.22)';
		ctx.beginPath();
		ctx.ellipse(0, 2, 11, 5, 0, 0, Math.PI * 2);
		ctx.fill();
		ctx.translate(0, bob - 18);
		ctx.lineJoin = 'round';
		ctx.lineCap = 'round';
		// A glowing bubble around each.
		ctx.fillStyle = 'rgb(255 255 255 / 0.35)';
		ctx.beginPath();
		ctx.arc(0, 0, 15, 0, Math.PI * 2);
		ctx.fill();
		ctx.lineWidth = 2;
		ctx.strokeStyle = '#2b2350';
		if (kind === 'bomb') {
			ctx.fillStyle = '#ff5ec4';
			ctx.beginPath();
			ctx.arc(0, 2, 9, 0, Math.PI * 2);
			ctx.fill();
			ctx.stroke();
			ctx.beginPath();
			ctx.moveTo(4, -6);
			ctx.quadraticCurveTo(9, -14, 13, -10);
			ctx.stroke();
			ctx.fillStyle = '#ffd23f';
			ctx.beginPath();
			ctx.arc(13, -10, 3 + Math.sin(at / 80), 0, Math.PI * 2);
			ctx.fill();
		} else if (kind === 'turbo') {
			ctx.fillStyle = '#ffd23f';
			ctx.beginPath();
			ctx.moveTo(3, -12);
			ctx.lineTo(-7, 2);
			ctx.lineTo(0, 2);
			ctx.lineTo(-3, 12);
			ctx.lineTo(8, -3);
			ctx.lineTo(1, -3);
			ctx.closePath();
			ctx.fill();
			ctx.stroke();
		} else if (kind === 'gust') {
			ctx.strokeStyle = '#ffffff';
			ctx.lineWidth = 3;
			for (const [y0, w] of [
				[-6, 10],
				[0, 13],
				[6, 8]
			]) {
				ctx.beginPath();
				ctx.moveTo(-11, y0);
				ctx.lineTo(-11 + w, y0);
				ctx.arc(-11 + w, y0 - 3, 3, Math.PI / 2, -Math.PI / 2, true);
				ctx.stroke();
			}
		} else if (kind === 'shield') {
			ctx.fillStyle = '#3ee08f';
			ctx.beginPath();
			ctx.moveTo(0, -11);
			ctx.lineTo(9, -7);
			ctx.quadraticCurveTo(9, 6, 0, 12);
			ctx.quadraticCurveTo(-9, 6, -9, -7);
			ctx.closePath();
			ctx.fill();
			ctx.stroke();
		} else {
			ctx.strokeStyle = '#bfe9ff';
			ctx.lineWidth = 2.5;
			for (let arm = 0; arm < 6; arm++) {
				ctx.rotate(Math.PI / 3);
				ctx.beginPath();
				ctx.moveTo(0, 0);
				ctx.lineTo(0, -11);
				ctx.moveTo(-3, -7);
				ctx.lineTo(0, -4);
				ctx.lineTo(3, -7);
				ctx.stroke();
			}
		}
		ctx.restore();
	};

	/** Where a player is drawn now: between the tile it bounced from and the one it lands on, up in the air midway. */
	const placeOf = (player: SplatArenaPlayerView, current: SplatArenaGameView) => {
		const hopLeft = current.state === 'playing' ? player.hopLeft - since : 0;
		const progress = current.state === 'playing' && player.hopMs > 0 ? Math.min(1, Math.max(0, 1 - hopLeft / player.hopMs)) : 1;
		const x = player.fromX + (player.toX - player.fromX) * progress;
		const y = player.fromY + (player.toY - player.fromY) * progress;
		const from = arenaHeight(shownArena, player.fromX, player.fromY);
		const height = from + (arenaHeight(shownArena, player.toX, player.toY) - from) * progress;
		const lift = current.state === 'playing' && player.frozenLeft - since <= 0 ? Math.sin(Math.PI * progress) * HOP_HEIGHT : 0;
		return { x, y, height, lift };
	};

	const drawPlayer = (ctx: CanvasRenderingContext2D, player: SplatArenaPlayerView, current: SplatArenaGameView, at: number) => {
		const colour = SPLATARENA_COLOURS[player.seat];
		const { x, y, height, lift } = placeOf(player, current);
		const spot = screen(x, y, height);
		const { unit } = stage;

		// Drawn around the middle of its tile, as large as the arena's tiles ask for.
		ctx.save();
		ctx.translate(Math.round(spot.sx), spot.sy);
		ctx.scale(unit, unit);
		const sx = 0;
		const sy = 0;

		// The ring on the tile under the player, smaller as the player goes up.
		const ring = 1 - lift / HOP_HEIGHT / 3;
		ctx.fillStyle = 'rgb(0 0 0 / 0.25)';
		ctx.beginPath();
		ctx.ellipse(sx, sy, 17 * ring, 8.5 * ring, 0, 0, Math.PI * 2);
		ctx.fill();
		ctx.lineWidth = 3;
		ctx.strokeStyle = colour.full;
		ctx.beginPath();
		ctx.ellipse(sx, sy, 19 * ring, 9.5 * ring, 0, 0, Math.PI * 2);
		ctx.stroke();

		const feet = sy - lift + 4;
		// On small tiles the imager's small avatar (half the size) is the sharper one.
		const small = unit < 1;
		const image = player.look ? avatar(player.look, player.facing, small) : null;
		const tall = (image?.naturalHeight ?? 0) * (small ? 2 : 1);
		if (image) {
			const wide = image.naturalWidth * (small ? 2 : 1);
			ctx.drawImage(image, Math.round(sx - wide / 2), Math.round(feet - tall + 8), wide, tall);
		} else {
			// No avatar (yet): a ball in the player's colour.
			ctx.fillStyle = colour.full;
			ctx.strokeStyle = colour.dark;
			ctx.beginPath();
			ctx.arc(sx, feet - 22, 18, 0, Math.PI * 2);
			ctx.fill();
			ctx.stroke();
		}

		const top = feet - (tall || 50) + 4;
		if (player.frozenLeft - since > 0) {
			ctx.fillStyle = 'rgb(180 230 255 / 0.45)';
			ctx.strokeStyle = 'rgb(255 255 255 / 0.8)';
			ctx.lineWidth = 2;
			ctx.beginPath();
			ctx.roundRect(sx - 24, top, 48, feet - top + 4, 8);
			ctx.fill();
			ctx.stroke();
		}
		if (player.shieldLeft - since > 0) {
			ctx.strokeStyle = `rgb(62 224 143 / ${0.5 + Math.sin(at / 120) * 0.3})`;
			ctx.lineWidth = 3;
			ctx.beginPath();
			ctx.ellipse(sx, (top + feet) / 2, 30, (feet - top) / 2 + 6, 0, 0, Math.PI * 2);
			ctx.stroke();
		}
		if (player.dazedLeft - since > 0) {
			ctx.fillStyle = '#ffd23f';
			for (let star = 0; star < 3; star++) {
				const turn = at / 200 + (star * Math.PI * 2) / 3;
				ctx.beginPath();
				ctx.arc(sx + Math.cos(turn) * 14, top + 4 + Math.sin(turn) * 4, 3, 0, Math.PI * 2);
				ctx.fill();
			}
		}
		if (player.turboLeft - since > 0 && lift > 2) {
			ctx.strokeStyle = 'rgb(255 210 63 / 0.8)';
			ctx.lineWidth = 2;
			for (const offset of [-8, 0, 8]) {
				ctx.beginPath();
				ctx.moveTo(sx - 26, feet - 30 + offset);
				ctx.lineTo(sx - 38, feet - 30 + offset);
				ctx.stroke();
			}
		}

		ctx.restore();

		// The name over the head (as large on every arena), in the player's colour (yours with a gold edge).
		ctx.font = '700 12px sans-serif';
		const label = player.you ? `▼ ${player.name}` : player.name;
		const width = ctx.measureText(label).width + 12;
		ctx.fillStyle = colour.full;
		ctx.strokeStyle = player.you ? '#ffd23f' : 'rgb(255 255 255 / 0.7)';
		ctx.lineWidth = 2;
		ctx.beginPath();
		const above = spot.sy + top * unit;
		ctx.roundRect(spot.sx - width / 2, above - 20, width, 17, 8);
		ctx.fill();
		ctx.stroke();
		ctx.fillStyle = '#fff';
		ctx.textAlign = 'center';
		ctx.fillText(label, spot.sx, above - 7);
	};

	/** A burst for a power-up used: a ring growing out from the player. */
	const drawBursts = (ctx: CanvasRenderingContext2D, current: SplatArenaGameView) => {
		for (const event of current.log) {
			if (event.type !== 'use') continue;
			const ago = event.ago + since;
			if (ago > 700) continue;
			const player = current.players.find((each) => each.userId === event.userId);
			if (!player) continue;
			const kind = SPLATARENA_POWERS[event.a];
			const reach = kind === 'freeze' ? SPLATARENA.freezeReach : kind === 'gust' ? SPLATARENA.gustReach : 1.5;
			const { sx, sy } = screen(player.toX, player.toY, arenaHeight(shownArena, player.toX, player.toY));
			const grow = ago / 700;
			ctx.globalAlpha = 1 - grow;
			ctx.strokeStyle = kind === 'freeze' ? '#bfe9ff' : kind === 'bomb' ? SPLATARENA_COLOURS[player.seat].full : kind === 'shield' ? '#3ee08f' : kind === 'turbo' ? '#ffd23f' : '#ffffff';
			ctx.lineWidth = 5;
			diamond(ctx, sx, sy, stage.hw * reach * 2 * grow + 4, stage.hh * reach * 2 * grow + 2);
			ctx.stroke();
			ctx.globalAlpha = 1;
		}
	};

	const drawScenery = (ctx: CanvasRenderingContext2D, piece: Scenery, art: NonNullable<Stage['art']>, at: number) => {
		// Every picture of a film is asked for at once, so it does not flicker the first time round.
		const film = piece.pictures.map(picture);
		const image = film[Math.floor(at / (piece.ms ?? 1000)) % film.length];
		if (!image) return;
		const width = image.naturalWidth * art.scale;
		ctx.save();
		// Never past the edge of the arena's picture.
		ctx.beginPath();
		ctx.rect(art.x, art.y, art.width, art.height);
		ctx.clip();
		ctx.translate(art.x + piece.x * art.scale + (piece.flip ? width : 0), art.y + piece.y * art.scale);
		if (piece.flip) ctx.scale(-1, 1);
		ctx.drawImage(image, 0, 0, width, image.naturalHeight * art.scale);
		ctx.restore();
	};

	const draw = (at: number) => {
		const ctx = canvas?.getContext('2d');
		if (!ctx) return;
		ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
		ctx.imageSmoothingEnabled = false;
		const { hw: HW, hh: HH, ox: OX, oy: OY } = stage;
		// The arena's own picture; until it is there (or without one) the arena is drawn in the sky.
		const art = stage.art ? picture(stage.art.src) : null;
		if (stage.art && art) {
			ctx.fillStyle = stage.art.beside;
			ctx.fillRect(0, 0, WIDTH, HEIGHT);
			ctx.drawImage(art, stage.art.x, stage.art.y, stage.art.width, stage.art.height);
			for (const piece of stage.art.scenery) if (piece.depth === undefined) drawScenery(ctx, piece, stage.art, at);
		} else ctx.drawImage(sky(), 0, 0, WIDTH, HEIGHT);

		const current = game && game.state !== 'waiting' ? game : null;
		const board = current?.board ?? game?.board ?? blankBoard(arenaName);
		const walk = (x: number, y: number) => x >= 0 && y >= 0 && x < size.width && y < size.height && board[placeAt(x, y)] !== AIR;

		// The arena's shadow far below, then its tiles, back to front, each with its edges where the arena ends.
		if (!art) {
			ctx.fillStyle = 'rgb(20 10 40 / 0.25)';
			ctx.beginPath();
			ctx.ellipse(OX, OY + ((size.width + size.height) / 2) * HH + 40, ((size.width + size.height) / 2) * HW * 0.8, 26, 0, 0, Math.PI * 2);
			ctx.fill();
		}
		const locks = new Set(recent('lock', 500).map((event) => event.a));
		for (let sum = 0; sum <= size.width + size.height - 2; sum++) {
			for (let x = Math.max(0, sum - size.height + 1); x <= Math.min(size.width - 1, sum); x++) {
				const y = sum - x;
				const tile = board[placeAt(x, y)];
				// Blank tiles and edges are on the arena's own picture.
				if (tile === AIR || (art && tileOwner(tile) < 0)) continue;
				const { sx, sy } = screen(x, y, arenaHeight(shownArena, x, y));
				if (!art && !walk(x, y + 1)) {
					ctx.fillStyle = '#6b5aa6';
					ctx.beginPath();
					ctx.moveTo(sx - HW, sy);
					ctx.lineTo(sx, sy + HH);
					ctx.lineTo(sx, sy + HH + EDGE);
					ctx.lineTo(sx - HW, sy + EDGE);
					ctx.closePath();
					ctx.fill();
				}
				if (!art && !walk(x + 1, y)) {
					ctx.fillStyle = '#4a3d80';
					ctx.beginPath();
					ctx.moveTo(sx, sy + HH);
					ctx.lineTo(sx + HW, sy);
					ctx.lineTo(sx + HW, sy + EDGE);
					ctx.lineTo(sx, sy + HH + EDGE);
					ctx.closePath();
					ctx.fill();
				}
				diamond(ctx, sx, sy);
				ctx.fillStyle = tileColour(tile, x, y);
				ctx.fill();
				ctx.strokeStyle = 'rgb(43 35 80 / 0.22)';
				ctx.lineWidth = 1;
				ctx.stroke();
				const owner = tileOwner(tile);
				if (owner >= 0 && tileLevel(tile) >= SPLATARENA.lockAt) {
					// Locked: a small diamond on it, and a flash as it locks.
					diamond(ctx, sx, sy, HW * 0.34, HH * 0.34);
					ctx.fillStyle = 'rgb(255 255 255 / 0.55)';
					ctx.fill();
					if (locks.has(placeAt(x, y))) {
						diamond(ctx, sx, sy, HW * 0.95, HH * 0.95);
						ctx.fillStyle = 'rgb(255 255 255 / 0.6)';
						ctx.fill();
					}
				} else if (owner >= 0 && current) {
					const holder = current.players.find((player) => player.seat === owner);
					if (holder && holder.shieldLeft - since > 0) {
						diamond(ctx, sx, sy, HW * 0.8, HH * 0.8);
						ctx.strokeStyle = 'rgb(62 224 143 / 0.9)';
						ctx.lineWidth = 2;
						ctx.stroke();
					}
				}
			}
		}

		if (marker && at - marker.at < 900 && current) {
			const { sx, sy } = screen(marker.x, marker.y, arenaHeight(shownArena, marker.x, marker.y));
			ctx.globalAlpha = 1 - (at - marker.at) / 900;
			diamond(ctx, sx, sy, HW * 0.9, HH * 0.9);
			ctx.strokeStyle = '#ffd23f';
			ctx.lineWidth = 3;
			ctx.stroke();
			ctx.globalAlpha = 1;
		}

		// What stands on the arena, the power-ups and the players, back to front.
		const things: { depth: number; paint: () => void }[] = [];
		const { art: own } = stage;
		if (own && art) for (const piece of own.scenery) if (piece.depth !== undefined) things.push({ depth: piece.depth, paint: () => drawScenery(ctx, piece, own, at) });
		for (const power of current?.powers ?? []) {
			const { sx, sy } = screen(power.x, power.y, arenaHeight(shownArena, power.x, power.y));
			things.push({ depth: power.x + power.y, paint: () => drawPower(ctx, power.kind, sx, sy, at) });
		}
		for (const player of current?.players ?? []) {
			if (!current) break;
			const { x, y } = placeOf(player, current);
			things.push({ depth: x + y + 0.01, paint: () => drawPlayer(ctx, player, current, at) });
		}
		for (const thing of things.sort((a, b) => a.depth - b.depth)) thing.paint();
		if (current) drawBursts(ctx, current);
	};

	onMount(() => {
		let stopped = false;
		let timer: ReturnType<typeof setTimeout>;
		let raf = 0;

		soundOn = localStorage.getItem('splatarena.sound') !== 'off';

		const loop = async () => {
			await ask();
			if (stopped) return;
			// Quick while a match runs, calm in the lobby, slow while nobody looks.
			const wait = !shown || document.hidden ? 15_000 : live ? 120 : game ? 1000 : 3000;
			timer = setTimeout(loop, wait);
		};

		const frame = (at: number) => {
			now = at;
			draw(at);
			raf = requestAnimationFrame(frame);
		};

		const KEYS: Record<string, string> = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };

		const typing = (target: EventTarget | null) => {
			const element = target as HTMLElement | null;
			return !!element && (/^(INPUT|SELECT|TEXTAREA)$/.test(element.tagName) || element.isContentEditable);
		};

		const keyDown = (event: KeyboardEvent) => {
			if (event.code === 'Escape' && fullMode === 'page') {
				exitFull(fullMode);
				fullMode = null;
				return;
			}
			if (!canMove || typing(event.target)) return;
			if (event.code === 'Space') {
				event.preventDefault();
				if (!event.repeat && me?.power) command('use');
				return;
			}
			const way = KEYS[event.code];
			if (!way) return;
			event.preventDefault();
			event.stopPropagation();
			held.add(way);
			steer();
		};

		const keyUp = (event: KeyboardEvent) => {
			const way = KEYS[event.code];
			if (!way || !held.delete(way)) return;
			steer();
		};

		// Away from the page: the keys held are let go.
		const blur = () => {
			if (!held.size) return;
			held.clear();
			steer();
		};

		// The game client's window says when it opens and closes (client-games.js).
		const message = (event: MessageEvent) => {
			if (event.origin !== window.location.origin || event.source !== window.parent || event.data?.type !== 'octane:games-window') return;
			shown = event.data.open === true;
			if (shown) {
				clearTimeout(timer);
				void loop();
			}
		};

		const fullscreen = () => {
			if (fullMode === 'browser' && document.fullscreenElement !== room) {
				exitFull(fullMode);
				fullMode = null;
			}
		};

		touch = touchScreen();
		const stopUnlock = unlockSound();

		void loop();
		raf = requestAnimationFrame(frame);
		window.addEventListener('keydown', keyDown, true);
		window.addEventListener('keyup', keyUp, true);
		window.addEventListener('blur', blur);
		window.addEventListener('message', message);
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
			document.removeEventListener('fullscreenchange', fullscreen);
			exitFull(fullMode);
		};
	});

	$effect(() => {
		if (!problem) return;
		const timer = setTimeout(() => (problem = ''), 4000);
		return () => clearTimeout(timer);
	});
</script>

{#snippet powerIcon(kind: SplatArenaPower)}
	<span class={['sa-power', `is-${kind}`]} aria-hidden="true">{kind === 'bomb' ? '💣' : kind === 'turbo' ? '⚡' : kind === 'gust' ? '💨' : kind === 'shield' ? '🛡' : '❄'}</span>
{/snippet}

{#snippet rules(editable: boolean, current: { minutes: number; arena: SplatArenaName })}
	<div class="sa-row">
		<span>{t('Arena')}</span>
		{#each SPLATARENA_ARENA_NAMES as name (name)}
			<button type="button" class={['sa-btn', name === current.arena && 'sa-btn--go']} disabled={!editable || busy} onclick={() => (game ? act('rules', { rules: { minutes: current.minutes, arena: name } }) : (arenaName = name))}>{t(ARENA_NAMES[name])}</button>
		{/each}
	</div>
	<div class="sa-row">
		<span>{t('Minutes')}</span>
		{#each [1, 2, 3] as count (count)}
			<button type="button" class={['sa-btn', count === current.minutes && 'sa-btn--go']} disabled={!editable || busy} onclick={() => (game ? act('rules', { rules: { minutes: count, arena: current.arena } }) : (minutes = count))}>{count}</button>
		{/each}
	</div>
{/snippet}

<div class={['sa', full && 'is-full']} bind:this={room}>
	<div class={['sa-stage', menu && 'is-menu']}>
		<canvas bind:this={canvas} width={WIDTH * SCALE} height={HEIGHT * SCALE} aria-label="Splat Arena" onpointerdown={tap}></canvas>

		{#if game && game.state !== 'waiting'}
			<!-- the players' points and the time -->
			<div class="sa-hud">
				{#each game.players as player (player.userId)}
					{@const colour = SPLATARENA_COLOURS[player.seat]}
					<div class={['sa-card', player.you && 'is-you']} style:--colour={colour.full}>
						{#if player.look}<img src={head(player.look)} alt="" draggable="false" {@attach imageError((event) => ((event.currentTarget as HTMLImageElement).style.display = 'none'))} />{/if}
						<strong>{player.name}</strong>
						<span class="sa-card__points">{player.points}</span>
						{#if player.power}{@render powerIcon(player.power)}{/if}
					</div>
				{/each}
				<div class="sa-clock">{clock}</div>
			</div>

			{#if game.state === 'countdown'}
				<div class="sa-banner">
					<span class="sa-banner__big">{countdown}</span>
					{#if me}<span class="sa-banner__title" style:color={SPLATARENA_COLOURS[me.seat].light}>{t('You are :colour!', { colour: t(COLOUR_NAMES[me.seat]) })}</span>{/if}
					<span class="sa-banner__hint">{touch ? t('Tap a tile to bounce there. Paint the most tiles!') : t('Arrow keys to bounce, Space for a power-up. Paint the most tiles!')}</span>
				</div>
			{:else if goShown}
				<div class="sa-banner"><span class="sa-banner__big">{t('Go!')}</span></div>
			{:else if lastUse && game.state === 'playing'}
				<div class="sa-used">{lastUse.name}: {t(POWER_NAMES[lastUse.kind])}!</div>
			{/if}

			{#if game.state === 'finished'}
				<div class="sa-layer">
					<section class="sa-panel">
						<h3>
							{#if game.winners.length === 0}{t('Nobody wins this time.')}{:else if game.winners.includes(you) && game.winners.length === 1}🏆 {t('You win!')}{:else if game.winners.length > 1}{t('A tie!')}{:else}{t(':name wins!', { name: nameOf(game.winners[0]) })}{/if}
						</h3>
						<ol class="sa-ranking">
							{#each ranking as player (player.userId)}
								<li class={[game.winners.includes(player.userId) && 'is-winner', player.you && 'is-you']}><i class="sa-dot" style:background={SPLATARENA_COLOURS[player.seat].full}></i><span>{player.name}{player.bot ? ` (${t('robot')})` : ''}</span><b>{player.points}</b></li>
							{/each}
						</ol>
						<div class="sa-row">
							{#if game.youAreHost && game.players.length >= 2}<button type="button" class="sa-btn sa-btn--go" disabled={busy} onclick={() => act('start')}>{t('Play again')}</button>{/if}
							<button type="button" class="sa-btn" disabled={busy} onclick={() => act('leave')}>{t('Back to the lobby')}</button>
						</div>
						{#if !game.youAreHost && game.players.length >= 2}<p class="sa-quiet">{t('Waiting for :name to start a new game...', { name: game.host })}</p>{/if}
					</section>
				</div>
			{/if}
		{/if}

		{#if helpOpen}
			<div class="sa-layer">
				<section class="sa-panel sa-panel--wide" aria-label={t('How to play')}>
					<header class="sa-panel__head"><h3>{t('Splat Arena: how to play')}</h3><button type="button" class="sa-close" onclick={() => (helpOpen = false)} aria-label={t('Close')}>×</button></header>
					<ul class="sa-help">
						<li><b>🎨</b><span>{t('Every tile you land on turns your colour. Land on your own tile again to paint it deeper: the third time locks it for good.')}</span></li>
						<li><b>⇄</b><span>{t("A tile that is not locked can be painted over by anyone. Steal the others' tiles before they lock them!")}</span></li>
						<li><b>⌨</b><span>{t('Hold the arrow keys (or WASD) to bounce that way; let go to bounce on the spot. Or click or tap the tile to bounce to.')}</span></li>
						<li><b>🏆</b><span>{t('When the time is up, a tile of yours is worth 1 point and a locked one 3. The most points wins.')}</span></li>
					</ul>
					<h4>{t('Power-ups')}</h4>
					<ul class="sa-help">
						{#each SPLATARENA_POWERS as kind (kind)}<li><b>{@render powerIcon(kind)}</b><span><strong>{t(POWER_NAMES[kind])}</strong>: {t(POWER_TEXTS[kind])}</span></li>{/each}
					</ul>
					<p class="sa-quiet">{t('Bounce onto a power-up to take it (one at a time), then press Space or the button under the arena to use it.')}</p>
					<div class="sa-row"><button type="button" class="sa-btn sa-btn--go" onclick={() => (helpOpen = false)}>{t('Got it!')}</button></div>
				</section>
			</div>
		{:else if view && !game}
			<!-- The lobby: a match against robots at once, or a game for friends to join. -->
			<div class="sa-layer">
				<section class="sa-panel sa-panel--wide" aria-label="Splat Arena">
					<header class="sa-panel__head"><h3>Splat Arena</h3></header>
					<p>{t('Bounce over the floating arena and paint every tile you land on in your colour! Land three times to lock a tile for good, grab the power-ups and own the most of the arena when the time is up.')}</p>
					{@render rules(true, { minutes, arena: arenaName })}
					<div class="sa-row">
						<span>{t('Robots')}</span>
						{#each [1, 2, 3] as count (count)}<button type="button" class={['sa-btn', count === robots && 'sa-btn--go']} onclick={() => (robots = count)}>{count}</button>{/each}
					</div>
					<div class="sa-row">
						<button type="button" class="sa-btn sa-btn--go" disabled={busy} onclick={() => act('robot', { rules: { minutes, arena: arenaName }, robots })}>🤖 {t('Play against robots')}</button>
						<button type="button" class="sa-btn" disabled={busy} onclick={() => act('create', { rules: { minutes, arena: arenaName } })}>{t('Create a game for friends')}</button>
						<button type="button" class="sa-btn" onclick={() => (helpOpen = true)}>{t('How to play')}</button>
					</div>
					<div class="sa-list">
						{#if view.games.length === 0}<p class="sa-quiet">{t('Nobody is waiting for a match right now.')}</p>{/if}
						{#each view.games as open (open.id)}
							<div class="sa-list__game">
								<span><strong>{t(":name's game", { name: open.host })}</strong><small>{t(ARENA_NAMES[open.rules.arena])} · {t(':n minutes', { n: open.rules.minutes })} · {open.players}/{SPLATARENA.maxPlayers}</small></span>
								<button type="button" class="sa-btn sa-btn--go" disabled={busy || open.players >= SPLATARENA.maxPlayers} onclick={() => act('join', { gameId: open.id })}>{t('Join')}</button>
							</div>
						{/each}
					</div>
				</section>
			</div>
		{:else if game?.state === 'waiting'}
			<!-- On the arena: waiting for more players. -->
			<div class="sa-layer">
				<section class="sa-panel">
					<header class="sa-panel__head"><h3>{t(":name's game", { name: game.host })}</h3></header>
					<div class="sa-list">
						{#each { length: SPLATARENA.maxPlayers } as _, seat (seat)}
							{@const player = game.players.find((each) => each.seat === seat)}
							<div class={['sa-list__game', player?.you && 'is-you']}>
								<span><i class="sa-dot" style:background={SPLATARENA_COLOURS[seat].full}></i>{player ? `${player.name}${player.bot ? ` (${t('robot')})` : ''}` : t('Waiting for a player...')}</span>
							</div>
						{/each}
					</div>
					{@render rules(game.youAreHost, game.rules)}
					{#if game.youAreHost}
						<div class="sa-row">
							{#if game.players.length < SPLATARENA.maxPlayers}<button type="button" class="sa-btn" disabled={busy} onclick={() => act('bot')}>{t('Add a robot')}</button>{/if}
							{#if game.players.some((player) => player.bot)}<button type="button" class="sa-btn" disabled={busy} onclick={() => act('bot-remove')}>{t('Remove a robot')}</button>{/if}
							<button type="button" class="sa-btn sa-btn--go" disabled={busy || game.players.length < 2} onclick={() => act('start')}>{t('Start the match!')}</button>
						</div>
					{:else}
						<p class="sa-quiet">{t('The host starts the game.')}</p>
					{/if}
				</section>
			</div>
		{:else if !view}
			<div class="sa-layer"><p class="sa-quiet">{t('Loading...')}</p></div>
		{/if}
	</div>

	{#if game && live && me}
		<!-- The power-up held, and its button: big enough for a thumb. -->
		<div class="sa-controls">
			<div class="sa-held" style:--colour={SPLATARENA_COLOURS[me.seat].full}>
				{#if me.power}{@render powerIcon(me.power)}<span><strong>{t(POWER_NAMES[me.power])}</strong><small>{t(POWER_TEXTS[me.power])}</small></span>{:else}<span class="sa-quiet">{t('No power-up: bounce onto one to take it.')}</span>{/if}
			</div>
			<button type="button" class="sa-use" disabled={!canMove || !me.power || frozen} onclick={() => command('use')}>{t('Use')}{touch ? '' : ' (Space)'}</button>
		</div>
	{/if}

	<div class="sa-topbar">
		<button type="button" class="sa-btn" onclick={() => (helpOpen = true)}>{t('How to play')}</button>
		<button type="button" class="sa-btn" onclick={toggleSound}>{soundOn ? `🔊 ${t('Sound off')}` : `🔇 ${t('Sound on')}`}</button>
		<button type="button" class="sa-btn" onclick={toggleFull}>{full ? t('Exit full screen') : t('Full screen')}</button>
		{#if game}<button type="button" class="sa-btn sa-btn--stop" disabled={busy} onclick={() => act('leave')}>{t('Leave the game')}</button>{/if}
	</div>

	{#if problem}<div class="sa-toast" role="alert">{t(problem)}</div>{/if}
</div>

<style>
	.sa {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 10px;
		font-family: inherit;
		color: #231c45;
	}
	.sa.is-full {
		position: fixed;
		inset: 0;
		z-index: 1000;
		padding: 8px;
		background: #1a1433;
		justify-content: center;
	}
	.sa-stage {
		position: relative;
		width: 100%;
		max-width: 960px;
		margin: 0 auto;
		aspect-ratio: 16 / 9;
		border-radius: 12px;
		overflow: hidden;
		box-shadow: 0 4px 18px rgb(0 0 0 / 0.25);
		container-type: inline-size;
		background: #231c45;
	}
	.is-full .sa-stage {
		max-width: min(100%, calc((100dvh - 150px) * 16 / 9));
	}
	.sa-stage.is-menu {
		aspect-ratio: auto;
		min-height: min(540px, 56.25vw);
	}
	.sa-stage canvas {
		position: absolute;
		inset: 0;
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		user-select: none;
		touch-action: manipulation;
		cursor: pointer;
	}
	.sa-stage.is-menu .sa-layer {
		position: relative;
		min-height: inherit;
	}

	/* the points and the time */
	.sa-hud {
		position: absolute;
		inset: 0 0 auto;
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.8cqw;
		padding: 1cqw;
		pointer-events: none;
	}
	.sa-card {
		display: flex;
		align-items: center;
		gap: 0.6cqw;
		max-width: 22cqw;
		padding: 0.4cqw 1cqw 0.4cqw 0.4cqw;
		border-radius: 2cqw;
		background: rgb(255 255 255 / 0.88);
		border: 0.3cqw solid var(--colour);
		font-size: max(11px, 1.5cqw);
	}
	.sa-card.is-you {
		box-shadow: 0 0 0 0.3cqw #ffd23f;
	}
	.sa-card img {
		width: 3cqw;
		height: 3cqw;
		object-fit: contain;
	}
	.sa-card strong {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.sa-card__points {
		min-width: 3.4cqw;
		padding: 0 0.6cqw;
		border-radius: 1cqw;
		background: var(--colour);
		color: #fff;
		font-weight: 800;
		text-align: center;
	}
	.sa-clock {
		align-self: center;
		padding: 0.4cqw 1.4cqw;
		border-radius: 2cqw;
		background: rgb(35 28 69 / 0.8);
		color: #fff;
		font-size: max(12px, 2cqw);
		font-weight: 800;
		font-variant-numeric: tabular-nums;
	}
	.sa-power {
		display: inline-grid;
		place-items: center;
		width: 1.6em;
		height: 1.6em;
		border-radius: 50%;
		background: #fff3c4;
		line-height: 1;
	}
	.sa-banner {
		position: absolute;
		left: 50%;
		top: 46%;
		transform: translate(-50%, -50%);
		display: flex;
		flex-direction: column;
		align-items: center;
		color: #fff;
		text-shadow: 0 0.3cqw 0 #231c45, 0 0 1cqw rgb(0 0 0 / 0.5);
		pointer-events: none;
		text-align: center;
	}
	.sa-banner__big {
		font-size: 9cqw;
		font-weight: 900;
		line-height: 1;
	}
	.sa-banner__title {
		font-size: 3.4cqw;
		font-weight: 800;
	}
	.sa-banner__hint {
		margin-top: 1cqw;
		font-size: max(11px, 1.8cqw);
	}
	.sa-used {
		position: absolute;
		left: 50%;
		bottom: 2cqw;
		transform: translateX(-50%);
		padding: 0.5cqw 1.6cqw;
		border-radius: 2cqw;
		background: rgb(35 28 69 / 0.8);
		color: #fff;
		font-weight: 800;
		font-size: max(12px, 1.8cqw);
		pointer-events: none;
		white-space: nowrap;
	}

	/* the lobby and the end of a match */
	.sa-layer {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		padding: 2cqw;
		background: rgb(26 20 51 / 0.45);
		overflow: auto;
	}
	.sa-panel {
		width: min(460px, 100%);
		max-height: 100%;
		overflow: auto;
		padding: 16px 18px;
		border-radius: 12px;
		background: #fff;
		box-shadow: 0 6px 24px rgb(0 0 0 / 0.3);
		font-size: 14px;
	}
	.sa-panel--wide {
		width: min(580px, 100%);
	}
	.sa-panel h3 {
		margin: 0 0 8px;
		font-size: 18px;
	}
	.sa-panel h4 {
		margin: 12px 0 6px;
		font-size: 15px;
	}
	.sa-panel p {
		margin: 0 0 10px;
	}
	.sa-panel__head {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	.sa-close {
		border: 0;
		background: none;
		font-size: 24px;
		line-height: 1;
		cursor: pointer;
		color: inherit;
	}
	.sa-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		margin: 10px 0;
	}
	.sa-row > span:first-child {
		min-width: 64px;
		font-weight: 700;
	}
	.sa-list {
		display: flex;
		flex-direction: column;
		gap: 6px;
		margin-top: 8px;
	}
	.sa-list__game {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
		padding: 8px 10px;
		border-radius: 8px;
		background: #f1edfa;
	}
	.sa-list__game.is-you {
		box-shadow: 0 0 0 2px #ffc93c inset;
	}
	.sa-list__game small {
		display: block;
		color: #6a5f8c;
	}
	.sa-dot {
		display: inline-block;
		width: 12px;
		height: 12px;
		margin-right: 8px;
		border-radius: 50%;
		vertical-align: -1px;
	}
	.sa-quiet {
		color: #6a5f8c;
	}
	.sa-ranking {
		margin: 6px 0;
		padding: 0;
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 4px;
		counter-reset: place;
	}
	.sa-ranking li {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 6px 10px;
		border-radius: 8px;
		background: #f1edfa;
		counter-increment: place;
	}
	.sa-ranking li::before {
		content: counter(place) '.';
		width: 20px;
		font-weight: 700;
	}
	.sa-ranking li span {
		flex: 1;
	}
	.sa-ranking li.is-winner {
		background: #fff3c4;
		font-weight: 800;
	}
	.sa-ranking li.is-you {
		box-shadow: 0 0 0 2px #ffc93c inset;
	}
	.sa-help {
		list-style: none;
		margin: 0 0 6px;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.sa-help li {
		display: flex;
		gap: 10px;
		align-items: flex-start;
	}
	.sa-help b {
		flex: 0 0 40px;
		text-align: center;
		padding: 2px 0;
		border-radius: 6px;
		background: #231c45;
		color: #fff;
	}
	.sa-help b .sa-power {
		background: transparent;
	}
	.sa-btn {
		padding: 7px 14px;
		border: 0;
		border-radius: 8px;
		background: #e6e0f5;
		color: #231c45;
		font: inherit;
		font-weight: 700;
		cursor: pointer;
	}
	.sa-btn:disabled {
		opacity: 0.55;
		cursor: default;
	}
	.sa-btn--go {
		background: #2fa85d;
		color: #fff;
	}
	.sa-btn--stop {
		background: #d9463b;
		color: #fff;
	}

	/* the power-up held */
	.sa-controls {
		display: flex;
		gap: 8px;
		width: 100%;
		max-width: 960px;
		margin: 0 auto;
	}
	.sa-held {
		flex: 1;
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 56px;
		padding: 6px 12px;
		border-radius: 12px;
		background: #f1edfa;
		border: 3px solid var(--colour);
	}
	.sa-held .sa-power {
		font-size: 22px;
	}
	.sa-held small {
		display: block;
		color: #6a5f8c;
	}
	.sa-use {
		min-width: 120px;
		padding: 8px 16px;
		border: 0;
		border-radius: 12px;
		background: #ff5ec4;
		color: #fff;
		font: inherit;
		font-weight: 800;
		font-size: 16px;
		cursor: pointer;
		touch-action: manipulation;
		box-shadow: 0 4px 0 rgb(0 0 0 / 0.25);
	}
	.sa-use:active:not(:disabled) {
		transform: translateY(3px);
		box-shadow: 0 1px 0 rgb(0 0 0 / 0.25);
	}
	.sa-use:disabled {
		filter: saturate(0.3);
		opacity: 0.7;
		cursor: default;
	}
	.sa-topbar {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		justify-content: center;
	}
	.sa-toast {
		position: absolute;
		left: 50%;
		top: 12px;
		transform: translateX(-50%);
		padding: 8px 14px;
		border-radius: 8px;
		background: #231c45;
		color: #fff;
		z-index: 5;
	}
	@media (max-width: 560px) {
		.sa-panel {
			font-size: 13px;
			padding: 12px;
		}
		.sa-held small {
			display: none;
		}
	}
</style>
