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
		SPLATARENA_TEAM_COUNTS,
		STAIRS,
		arenaHeight,
		arenaSize,
		blankBoard,
		boardPoints,
		teamSize,
		tileLevel,
		tileOwner,
		type Scenery,
		type SplatArenaAction,
		type SplatArenaEvent,
		type SplatArenaGameView,
		type SplatArenaName,
		type SplatArenaPlayerView,
		type SplatArenaPower,
		type SplatArenaRules,
		type SplatArenaView
	} from './splatArena';
	import { apngFrames } from './apng';
	import { GARDEN_ORIGIN, GARDEN_SCENERY } from './splatArenaGarden';
	import { enterFull, exitFull, touchScreen, type FullMode } from './fullscreen';
	import { loopSound, playSound, playSynth, preloadSounds, unlockSound, type Synth } from './sound';

	/**
	 * Splat Arena (players see it as Battle Ball) in the browser: the floating arena drawn on a 960x540 canvas that scales with the page, the players
	 * as their own avatars, on the bouncing ball of their team (an avatar effect). The server decides everything (/api/games/splatarena); this asks how the match stands about
	 * eight times a second, moves the players on smoothly in between and sends where the player heads: the arrow keys
	 * or WASD (held: that way, let go: on the spot), a click or tap on a tile (there), Space to use the power-up held.
	 * On a phone or tablet: a round pad under the thumb, a big button for the power-up, and a camera that follows you.
	 */
	let { avatarImager }: { avatarImager: string } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const API = '/api/games/splatarena';
	const TOUCH_HELP = 'On a phone or tablet: push the round pad to bounce that way, let go to bounce on the spot. Or tap the tile to bounce to. The big pink button uses your power-up.';

	// ---- the stage
	const WIDTH = 960;
	const HEIGHT = 540;
	const SCALE = 2;
	const EDGE = 16;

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
		art: { src: string; x: number; y: number; width: number; height: number; scale: number; scenery: Scenery[]; beside: string };
	}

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

	const STAGES: Record<SplatArenaName, Stage> = {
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
		garden: artStage('/assets/games/splatarena/bb_arena_3.png', 720, 488, GARDEN_ORIGIN.x, GARDEN_ORIGIN.y, 1.2, 16, GARDEN_SCENERY, '#2c5a1e'),
		castle: artStage('/assets/games/splatarena/bb2_arena_4.png', 720, 488, 303.5, 124, 4 / 3, 16)
	};

	const POWER_NAMES: Record<SplatArenaPower, string> = { bomb: 'Paint bomb', turbo: 'Turbo shoes', gust: 'Gust', shield: 'Shield', freeze: 'Freeze' };
	const POWER_TEXTS: Record<SplatArenaPower, string> = {
		bomb: 'Paints the tiles all around you at once.',
		turbo: 'Bounce much quicker for a few seconds.',
		gust: 'Blows the players near you a tile away and leaves them dizzy.',
		shield: 'Nobody can paint over your tiles for a few seconds.',
		freeze: 'The players near you can not move or paint for a moment.'
	};
	const ARENA_NAMES: Record<SplatArenaName, string> = { classic: 'Classic', summit: 'Sky Summit', beach: 'Pirate Beach', garden: 'Statue Garden', castle: 'Castle Hall' };
	const COLOUR_NAMES = SPLATARENA_COLOURS.map((colour) => colour.name);

	const ARENA_THUMBS: Record<SplatArenaName, string> = {
		classic: '/assets/games/splatarena/sa-arena-classic.png',
		summit: '/assets/games/splatarena/sa-arena-summit.png',
		beach: '/assets/games/splatarena/sa-arena-beach.png',
		garden: '/assets/games/splatarena/sa-arena-garden.png',
		castle: '/assets/games/splatarena/sa-arena-castle.png'
	};

	/** The game's sounds: a file, or made on the spot. */
	const SOUNDS: Record<string, string | Synth[]> = {
		lock: '/assets/games/splatarena/sounds/SFX-2.mp3',
		pickup: '/assets/games/splatarena/sounds/SFX-18-poweruppickup.mp3',
		bomb: '/assets/games/splatarena/sounds/SFX-7.mp3',
		turbo: '/assets/games/splatarena/sounds/SFX-4.mp3',
		gust: '/assets/games/splatarena/sounds/SFX-3.mp3',
		shield: '/assets/games/splatarena/sounds/SFX-6.mp3',
		freeze: '/assets/games/splatarena/sounds/SFX-5.mp3',
		// As long as the turbo shoes last: only who wears them hears it.
		turboOn: '/assets/games/splatarena/sounds/5sec-powerup-activation-v1.mp3',
		stunned: '/assets/games/splatarena/sounds/SFX-10-stunned.mp3',
		won: '/assets/games/splatarena/sounds/LS-C64-win-1.mp3',
		lost: '/assets/games/splatarena/sounds/LS-C64-loose-1.mp3',
		count: [{ wave: 'triangle', from: 660, ms: 140, volume: 0.25 }],
		go: [{ wave: 'triangle', from: 880, to: 1320, ms: 320, volume: 0.3 }]
	};
	const MUSIC = '/assets/games/splatarena/sounds/BB2-musicloop.mp3';

	/** The power-ups on the arena, as films, and on their buttons. */
	const POWER_FILMS: Record<SplatArenaPower, { src: string; frames: number }> = {
		bomb: { src: '/assets/games/splatarena/sa-power-bomb.png', frames: 8 },
		turbo: { src: '/assets/games/splatarena/sa-power-turbo.png', frames: 8 },
		gust: { src: '/assets/games/splatarena/sa-power-gust.png', frames: 8 },
		shield: { src: '/assets/games/splatarena/sa-power-shield.png', frames: 8 },
		freeze: { src: '/assets/games/splatarena/sa-power-freeze.png', frames: 8 }
	};
	const POWER_BUTTONS: Record<SplatArenaPower, string> = {
		bomb: '/assets/games/splatarena/bb2_button_pwrup_7.png',
		turbo: '/assets/games/splatarena/bb2_button_pwrup_2.png',
		gust: '/assets/games/splatarena/bb2_button_pwrup_4.png',
		shield: '/assets/games/splatarena/bb2_button_pwrup_5.png',
		freeze: '/assets/games/splatarena/bb2_button_pwrup_1.png'
	};
	const PICKUP = { src: '/assets/games/splatarena/sa-pickup.png', frames: 8 };
	const FLASH = { src: '/assets/games/splatarena/sa-flash.png', frames: 4 };
	const SPRING = { src: '/assets/games/splatarena/sa-spring.png', frames: 4 };
	const STUNNED = { src: '/assets/games/splatarena/sa-stunned.png', frames: 4 };
	/** The painted tiles: a row for each team, painted once, twice and locked; 30x15 each. */
	const TILES = '/assets/games/splatarena/sa-tiles.png';
	const COUNT = ['/assets/games/splatarena/bb2_timer_pwrup_1.png', '/assets/games/splatarena/bb2_timer_pwrup_2.png', '/assets/games/splatarena/bb2_timer_pwrup_3.png'];
	const MEDALS = ['/assets/games/splatarena/ig_icon_medal_1.png', '/assets/games/splatarena/ig_icon_medal_2.png', '/assets/games/splatarena/ig_icon_medal_3.png', '/assets/games/splatarena/ig_icon_medal_4.png'];

	let view = $state<SplatArenaView | null>(null);
	let problem = $state('');
	let busy = $state(false);
	let minutes = $state(SPLATARENA_DEFAULT_RULES.minutes);
	let arenaName = $state<SplatArenaName>(SPLATARENA_DEFAULT_RULES.arena);
	let teams = $state(SPLATARENA_DEFAULT_RULES.teams);
	let perTeam = $state(1);
	let helpOpen = $state(false);
	let now = $state(0);
	let receivedAt = $state(0);
	let soundOn = $state(true);
	let musicOn = $state(true);
	let hidden = $state(false);
	let shown = $state(true);
	let fullMode = $state<FullMode | null>(null);
	let touch = $state(false);
	let room: HTMLDivElement | undefined = $state();
	let canvas: HTMLCanvasElement | undefined = $state();
	/** Where the pad's knob is, from its middle (-1 to 1). */
	let knob = $state({ x: 0, y: 0 });
	/** On a phone the red cross asks once more before it leaves the match. */
	let leaving = $state(false);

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
	const stage = $derived(STAGES[shownArena]);
	const me = $derived(game?.players.find((player) => player.you) ?? null);
	const live = $derived(game?.state === 'countdown' || game?.state === 'playing');
	const since = $derived(Math.max(0, now - receivedAt));
	const full = $derived(fullMode !== null);
	/** A panel over the arena (the lobby, the help, the end of a match): the stage grows to fit it on a small screen. */
	const menu = $derived(helpOpen || !game || game.state === 'waiting' || game.state === 'finished');
	const left = $derived(Math.max(0, (game?.timeLeft ?? 0) - since));

	const sound = (name: keyof typeof SOUNDS, volume = 1) => {
		if (!soundOn) return;
		const made = SOUNDS[name];
		if (typeof made === 'string') playSound(made, 0.6 * volume);
		else playSynth(made.map((part) => ({ ...part, volume: (part.volume ?? 0.3) * volume })));
	};

	// The music plays with the match, while somebody looks.
	const musicPlays = $derived(live && musicOn && shown && !hidden);
	$effect(() => {
		if (!musicPlays) return;
		const music = loopSound(MUSIC, 0.22);
		return () => music.stop();
	});

	const toggleMusic = () => {
		musicOn = !musicOn;
		localStorage.setItem('splatarena.music', musicOn ? 'on' : 'off');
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
				if (event.type === 'use' && mine && SPLATARENA_POWERS[event.a] === 'turbo') sound('turboOn', 1.6);
				if (event.type === 'end') sound(current.players.some((player) => player.you && current.winners.includes(player.team)) ? 'won' : 'lost');
			}
			const stuck = (player?: SplatArenaPlayerView | null) => !!player && player.frozenLeft + player.dazedLeft > 0;
			if (stuck(current.players.find((player) => player.you)) && !stuck(me)) sound('stunned');
		}

		if (current?.state === 'waiting') {
			minutes = current.rules.minutes;
			arenaName = current.rules.arena;
			teams = current.rules.teams;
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
		if (!canMove) return;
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

	/** The finger on the pad: the same as holding the arrow keys of that way; in the middle: on the spot. */
	let padFinger: number | null = null;

	const pushPad = (event: PointerEvent) => {
		const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
		const x = ((event.clientX - box.left) / box.width) * 2 - 1;
		const y = ((event.clientY - box.top) / box.height) * 2 - 1;
		const far = Math.hypot(x, y);
		const most = Math.min(1, 0.62 / (far || 1));
		knob = { x: x * most, y: y * most };
		held.clear();
		if (far >= 0.22) {
			// The arena is seen from the side: its slanted ways lie flatter than 45 degrees.
			const part = (Math.round(Math.atan2(y * 1.5, x) / (Math.PI / 4)) + 8) % 8;
			if (part === 7 || part <= 1) held.add('right');
			if (part >= 1 && part <= 3) held.add('down');
			if (part >= 3 && part <= 5) held.add('left');
			if (part >= 5) held.add('up');
		}
		steer();
	};

	const padDown = (event: PointerEvent) => {
		if (padFinger !== null) return;
		padFinger = event.pointerId;
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		pushPad(event);
	};
	const padMove = (event: PointerEvent) => {
		if (event.pointerId === padFinger) pushPad(event);
	};
	const letGo = () => {
		padFinger = null;
		knob = { x: 0, y: 0 };
		held.clear();
		steer();
	};
	const padUp = (event: PointerEvent) => {
		if (event.pointerId === padFinger) letGo();
	};

	$effect(() => {
		// A thumb already on the pad at "Go!" counts; the end of a match lets go.
		if (canMove && held.size) steer();
		if (!live) {
			letGo();
			leaving = false;
		}
	});

	$effect(() => {
		if (!leaving) return;
		const timer = setTimeout(() => (leaving = false), 3000);
		return () => clearTimeout(timer);
	});

	// A match starts on a phone: the arena comes into view.
	$effect(() => {
		if (live && touch && !full) room?.scrollIntoView({ block: 'center' });
	});

	/** The part of the stage in view: all of it, or on a phone the part around you, as large as fills the screen. */
	const camera = { x: 0, y: 0, width: WIDTH, height: HEIGHT, zoom: 1, game: 0 };

	const aim = () => {
		if (!canvas) return;
		const wide = canvas.clientWidth;
		const high = canvas.clientHeight;
		if (!touch || !wide || !high) return;
		const zoom = Math.max(wide / WIDTH, high / HEIGHT);
		const width = wide / zoom;
		const height = high / zoom;
		let x = (WIDTH - width) / 2;
		let y = (HEIGHT - height) / 2;
		if (live && me && game) {
			const at = placeOf(me, game);
			const spot = screen(at.x, at.y, at.height);
			x = Math.min(WIDTH - width, Math.max(0, spot.sx - width / 2));
			// Held sideways the buttons lie over the bottom: the last tiles come up from under them.
			const under = wide > high && innerWidth > innerHeight ? 80 / zoom : 0;
			y = Math.min(HEIGHT - height + under, Math.max(0, spot.sy - height / 2));
			// Smoothly after you; at once when a match starts or the phone is turned.
			if (camera.game === game.id && camera.width === width && camera.height === height) {
				x = camera.x + (x - camera.x) * 0.12;
				y = camera.y + (y - camera.y) * 0.12;
			}
		}
		Object.assign(camera, { x, y, width, height, zoom, game: live && game ? game.id : 0 });
		const across = Math.round(width * SCALE);
		const down = Math.round(height * SCALE);
		if (canvas.width !== across) canvas.width = across;
		if (canvas.height !== down) canvas.height = down;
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

	let touched: { id: number; x: number; y: number } | null = null;

	const tap = (event: PointerEvent) => {
		if (!canMove || !canvas || !game) return;
		// A finger that scrolls the page is no tap: a touch counts when it comes up where it went down.
		if (event.pointerType === 'touch') {
			if (event.type === 'pointerdown') {
				touched = { id: event.pointerId, x: event.clientX, y: event.clientY };
				return;
			}
			if (touched?.id !== event.pointerId || Math.hypot(event.clientX - touched.x, event.clientY - touched.y) > 12) return;
		} else if (event.type !== 'pointerdown') return;
		const box = canvas.getBoundingClientRect();
		// The canvas is drawn "cover" into its box: the same scale both ways, centred.
		const scale = Math.max(box.width / WIDTH, box.height / HEIGHT);
		const cx = touch ? camera.x + (event.clientX - box.left) / camera.zoom : (event.clientX - box.left - (box.width - WIDTH * scale) / 2) / scale;
		const cy = touch ? camera.y + (event.clientY - box.top) / camera.zoom : (event.clientY - box.top - (box.height - HEIGHT * scale) / 2) / scale;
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
	/** The teams that play, with their players and points; `ranking`: the best first. */
	const teamList = $derived.by(() => {
		if (!game) return [];
		const points = boardPoints(game.board);
		return Array.from({ length: game.rules.teams }, (_, team) => {
			const players = game.players.filter((player) => player.team === team);
			return { team, players, points: points[team], yours: players.some((player) => player.you) };
		});
	});
	const ranking = $derived(teamList.filter((each) => each.players.length > 0).sort((a, b) => b.points - a.points));
	/** What a team is called: by its colour, or its only player. */
	const teamName = (team: number) => {
		const players = teamList[team]?.players ?? [];
		return players.length === 1 ? players[0].name : t('Team :colour', { colour: t(COLOUR_NAMES[team]) });
	};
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
	const picture = (url: string): HTMLImageElement | null => {
		if (!pictures.has(url)) {
			const image = new Image();
			pictures.set(url, null);
			image.onload = () => pictures.set(url, image);
			image.src = url;
		}
		return pictures.get(url) ?? null;
	};

	/** An avatar on its ball: the pictures of its bounce, and where on them it stands. */
	interface Figure {
		frames: CanvasImageSource[];
		width: number;
		height: number;
		/** The middle of the ball, the ground under it and the top of the head at its highest. */
		x: number;
		ground: number;
		top: number;
	}

	const figures = new Map<string, { figure: Figure | null; retryAt: number }>();

	/** Where the avatar is on its pictures: the imager makes them larger for some clothes, so it is read from the pixels. */
	const measure = (frames: CanvasImageSource[], width: number, height: number): Figure => {
		const sheet = document.createElement('canvas');
		sheet.width = width;
		sheet.height = height * frames.length;
		const ctx = sheet.getContext('2d', { willReadFrequently: true })!;
		frames.forEach((frame, index) => ctx.drawImage(frame, 0, index * height));
		const { data } = ctx.getImageData(0, 0, sheet.width, sheet.height);
		let top = height;
		let ground = 0;
		for (let at = 3; at < data.length; at += 4) {
			if (!data[at]) continue;
			const y = Math.floor(at / 4 / width) % height;
			top = Math.min(top, y);
			ground = Math.max(ground, y + 1);
		}
		// The ball is the widest thing in the lower half.
		let left = width;
		let right = 0;
		for (let y = Math.floor((top + ground) / 2); y < ground; y++) {
			for (let x = 0; x < width; x++) {
				if (!data[(y * width + x) * 4 + 3]) continue;
				left = Math.min(left, x);
				right = Math.max(right, x + 1);
			}
		}
		return { frames, width, height, x: right > left ? (left + right) / 2 : width / 2, ground: ground || height, top: ground ? top : 0 };
	};

	const loadFigure = async (url: string): Promise<Figure> => {
		try {
			const response = await fetch(url);
			if (!response.ok) throw new Error(String(response.status));
			const parts = apngFrames(new Uint8Array(await response.arrayBuffer()));
			const frames = await Promise.all(parts.map((part) => createImageBitmap(new Blob([part], { type: 'image/png' }))));
			return measure(frames, frames[0].width, frames[0].height);
		} catch {
			// An imager on another site may not let its pictures be read: then only drawn, without the bounce.
			const image = new Image();
			image.src = url;
			await image.decode();
			return { frames: [image], width: image.naturalWidth, height: image.naturalHeight, x: image.naturalWidth / 2, ground: image.naturalHeight - 8, top: 8 };
		}
	};

	/** A look on its team's ball, facing that way; until that is there, the way it was last seen, or null. */
	const avatar = (look: string, team: number, facing: number): Figure | null => {
		const url = (way: number) => `${avatarImager}${look}&direction=${way}&head_direction=${way}&gesture=sml&effect=${SPLATARENA_COLOURS[team].effect}`;
		const key = url(facing);
		const known = figures.get(key);
		if (!known || (!known.figure && performance.now() > known.retryAt)) {
			// The imager draws only so many new avatars a minute: what it refuses is asked again later.
			const entry = { figure: null as Figure | null, retryAt: Infinity };
			figures.set(key, entry);
			loadFigure(key)
				.then((figure) => (entry.figure = figure))
				.catch(() => (entry.retryAt = performance.now() + 8000));
		}
		if (known?.figure) return known.figure;
		for (const turn of [1, 7, 2, 6, 3, 5, 4]) {
			const other = figures.get(url((facing + turn) % 8))?.figure;
			if (other) return other;
		}
		return null;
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

	/** One frame of a film strip (`frames` side by side), `scale` times its size, its middle at (cx, cy); or standing on cy. */
	const drawFrame = (ctx: CanvasRenderingContext2D, strip: { src: string; frames: number }, frame: number, cx: number, cy: number, scale: number, standing = false) => {
		const image = picture(strip.src);
		if (!image) return;
		const width = image.naturalWidth / strip.frames;
		const height = image.naturalHeight;
		ctx.drawImage(image, (Math.floor(frame) % strip.frames) * width, 0, width, height, cx - (width * scale) / 2, cy - (height * scale) / (standing ? 1 : 2), width * scale, height * scale);
	};

	const drawPower = (ctx: CanvasRenderingContext2D, kind: SplatArenaPower, sx: number, sy: number, at: number) => {
		// The artwork is made for tiles of 32x16.
		const scale = stage.hw / 16;
		ctx.fillStyle = 'rgb(0 0 0 / 0.3)';
		ctx.beginPath();
		ctx.ellipse(sx, sy, 10 * scale, 5 * scale, 0, 0, Math.PI * 2);
		ctx.fill();
		drawFrame(ctx, POWER_FILMS[kind], at / 100 + sx, sx, sy + scale, scale, true);
	};

	/** Where a player is drawn now: between the tile it comes from and the one it goes to. */
	const placeOf = (player: SplatArenaPlayerView, current: SplatArenaGameView) => {
		const hopLeft = current.state === 'playing' ? player.hopLeft - since : 0;
		const progress = current.state === 'playing' && player.hopMs > 0 ? Math.min(1, Math.max(0, 1 - hopLeft / player.hopMs)) : 1;
		const x = player.fromX + (player.toX - player.fromX) * progress;
		const y = player.fromY + (player.toY - player.fromY) * progress;
		const from = arenaHeight(shownArena, player.fromX, player.fromY);
		const height = from + (arenaHeight(shownArena, player.toX, player.toY) - from) * progress;
		return { x, y, height, progress };
	};

	const drawPlayer = (ctx: CanvasRenderingContext2D, player: SplatArenaPlayerView, current: SplatArenaGameView, at: number) => {
		const colour = SPLATARENA_COLOURS[player.team];
		const { x, y, height, progress } = placeOf(player, current);
		const spot = screen(x, y, height);
		const { unit } = stage;

		// Turbo shoes: a ring springs from the tile bounced off.
		if (player.turboLeft - since > 0 && progress < 0.6) {
			const from = screen(player.fromX, player.fromY, arenaHeight(shownArena, player.fromX, player.fromY));
			drawFrame(ctx, SPRING, (progress / 0.6) * 4, from.sx, from.sy, stage.hw / 16);
		}

		// Drawn around the middle of its tile, as large as the arena's tiles ask for.
		ctx.save();
		ctx.translate(Math.round(spot.sx), spot.sy);
		ctx.scale(unit, unit);
		const sx = 0;
		const sy = 0;

		const figure = player.look ? avatar(player.look, player.team, player.facing) : null;
		const bouncing = figure !== null && figure.frames.length > 1;
		const still = player.frozenLeft - since > 0;

		// The shadow on the tile; without the effect (an imager that has none) a ring in the team's colour too.
		ctx.fillStyle = 'rgb(0 0 0 / 0.25)';
		ctx.beginPath();
		ctx.ellipse(sx, sy, 17, 8.5, 0, 0, Math.PI * 2);
		ctx.fill();
		if (!bouncing) {
			ctx.lineWidth = 3;
			ctx.strokeStyle = colour.full;
			ctx.beginPath();
			ctx.ellipse(sx, sy, 19, 9.5, 0, 0, Math.PI * 2);
			ctx.stroke();
		}

		const feet = sy + 5;
		let tall = 50;
		if (figure) {
			// The ball is pressed in on its second picture: that one as it lands, the others on the way to the next tile.
			const count = figure.frames.length;
			const beat = still ? 1 : current.state === 'playing' ? 1 + progress * count : at / 100 + player.userId;
			const frame = figure.frames[((Math.floor(beat) % count) + count) % count];
			tall = figure.ground - figure.top;
			ctx.imageSmoothingEnabled = true;
			ctx.imageSmoothingQuality = 'high';
			ctx.drawImage(frame, sx - figure.x, feet - figure.ground, figure.width, figure.height);
			ctx.imageSmoothingEnabled = false;
		} else {
			// No avatar (yet): a ball in the team's colour.
			ctx.fillStyle = colour.full;
			ctx.strokeStyle = colour.dark;
			ctx.beginPath();
			ctx.arc(sx, feet - 22, 18, 0, Math.PI * 2);
			ctx.fill();
			ctx.stroke();
		}

		const top = feet - tall;
		if (still) {
			ctx.fillStyle = 'rgb(180 230 255 / 0.45)';
			ctx.strokeStyle = 'rgb(255 255 255 / 0.8)';
			ctx.lineWidth = 2;
			ctx.beginPath();
			ctx.roundRect(sx - 27, top, 54, feet - top + 4, 8);
			ctx.fill();
			ctx.stroke();
		}
		if (player.shieldLeft - since > 0) {
			ctx.strokeStyle = `rgb(62 224 143 / ${0.5 + Math.sin(at / 120) * 0.3})`;
			ctx.lineWidth = 3;
			ctx.beginPath();
			ctx.ellipse(sx, (top + feet) / 2, 30, (feet - top) / 2 + 4, 0, 0, Math.PI * 2);
			ctx.stroke();
		}
		if (player.dazedLeft - since > 0) {
			drawFrame(ctx, STUNNED, at / 120, sx, top + 4, 2);
		}
		if (player.turboLeft - since > 0 && progress > 0.1 && progress < 0.9) {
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

		// The name over the head: drawn later, over everybody.
		return { x: spot.sx, y: spot.sy + top * unit };
	};

	/** A player's name (as large on every arena), in the team's colour (yours with a gold edge). */
	const drawName = (ctx: CanvasRenderingContext2D, player: SplatArenaPlayerView, x: number, above: number) => {
		const colour = SPLATARENA_COLOURS[player.team];
		// Never too small to read on a phone.
		const large = Math.max(1, 0.9 / camera.zoom);
		ctx.save();
		ctx.translate(x, above);
		ctx.scale(large, large);
		ctx.font = '700 12px sans-serif';
		const label = player.you ? `▼ ${player.name}` : player.name;
		const width = ctx.measureText(label).width + 12;
		ctx.fillStyle = colour.full;
		ctx.strokeStyle = player.you ? '#ffd23f' : 'rgb(255 255 255 / 0.7)';
		ctx.lineWidth = 2;
		ctx.beginPath();
		ctx.roundRect(-width / 2, -20, width, 17, 8);
		ctx.fill();
		ctx.stroke();
		ctx.fillStyle = '#fff';
		ctx.textAlign = 'center';
		ctx.fillText(label, 0, -7);
		ctx.restore();
	};

	/** The way to a power-up out of view: a golden arrow at the edge. */
	const drawPointer = (ctx: CanvasRenderingContext2D, sx: number, sy: number) => {
		const edge = 20 / camera.zoom;
		const x = Math.min(camera.x + camera.width - edge, Math.max(camera.x + edge, sx));
		const y = Math.min(camera.y + camera.height - edge, Math.max(camera.y + edge * 2, sy));
		if (Math.abs(sx - x) < edge && Math.abs(sy - y) < edge) return;
		ctx.save();
		ctx.translate(x, y);
		ctx.rotate(Math.atan2(sy - y, sx - x));
		ctx.scale(1 / camera.zoom, 1 / camera.zoom);
		ctx.beginPath();
		ctx.moveTo(14, 0);
		ctx.lineTo(-8, -11);
		ctx.lineTo(-3, 0);
		ctx.lineTo(-8, 11);
		ctx.closePath();
		ctx.fillStyle = '#ffd23f';
		ctx.strokeStyle = '#231c45';
		ctx.lineWidth = 3;
		ctx.stroke();
		ctx.fill();
		ctx.restore();
	};

	/** A burst for a power-up taken or used: a ring growing out from the player. */
	const drawBursts = (ctx: CanvasRenderingContext2D, current: SplatArenaGameView) => {
		for (const event of current.log) {
			if (event.type !== 'use' && event.type !== 'pickup') continue;
			const ago = event.ago + since;
			if (ago >= 700) continue;
			const player = current.players.find((each) => each.userId === event.userId);
			if (!player) continue;
			const scale = stage.hw / 16;
			const kind = SPLATARENA_POWERS[event.a];
			const reach = kind === 'gust' ? SPLATARENA.gustReach : 1.5;
			const { sx, sy } = screen(player.toX, player.toY, arenaHeight(shownArena, player.toX, player.toY));
			const grow = ago / 700;
			if (event.type === 'pickup') {
				drawFrame(ctx, PICKUP, grow * PICKUP.frames, sx, sy - 16 * scale, scale);
				continue;
			}
			if (kind === 'freeze') {
				drawFrame(ctx, FLASH, grow * FLASH.frames, sx, sy, scale);
				continue;
			}
			ctx.globalAlpha = 1 - grow;
			ctx.strokeStyle = kind === 'bomb' ? SPLATARENA_COLOURS[player.team].full : kind === 'shield' ? '#3ee08f' : kind === 'turbo' ? '#ffd23f' : '#ffffff';
			ctx.lineWidth = 5;
			diamond(ctx, sx, sy, stage.hw * reach * 2 * grow + 4, stage.hh * reach * 2 * grow + 2);
			ctx.stroke();
			ctx.globalAlpha = 1;
		}
	};

	const drawScenery = (ctx: CanvasRenderingContext2D, piece: Scenery, art: Stage['art'], at: number) => {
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
		aim();
		ctx.setTransform(SCALE, 0, 0, SCALE, -camera.x * SCALE, -camera.y * SCALE);
		ctx.imageSmoothingEnabled = false;
		// Under the arena's picture (a phone held sideways sees a little of it).
		ctx.fillStyle = stage.art.beside;
		ctx.fillRect(0, HEIGHT, WIDTH, HEIGHT);
		const { hw: HW, hh: HH, ox: OX, oy: OY } = stage;
		// The arena's own picture; until it is there the arena is drawn in the sky.
		const art = picture(stage.art.src);
		if (art) {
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
		const tiles = art ? picture(TILES) : null;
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
				const owner = tileOwner(tile);
				if (tiles) {
					const scale = HW / 16;
					ctx.drawImage(tiles, (tileLevel(tile) - 1) * 30, owner * 15, 30, 15, sx - 14.5 * scale, sy - 7 * scale, 30 * scale, 15 * scale);
				} else {
					diamond(ctx, sx, sy);
					ctx.fillStyle = tileColour(tile, x, y);
					ctx.fill();
					ctx.strokeStyle = 'rgb(43 35 80 / 0.22)';
					ctx.lineWidth = 1;
					ctx.stroke();
				}
				if (owner >= 0 && tileLevel(tile) >= SPLATARENA.lockAt) {
					// Locked: a small diamond on it (the artwork's tile shines by itself), and a flash as it locks.
					if (!tiles) {
						diamond(ctx, sx, sy, HW * 0.34, HH * 0.34);
						ctx.fillStyle = 'rgb(255 255 255 / 0.55)';
						ctx.fill();
					}
					if (locks.has(placeAt(x, y))) {
						diamond(ctx, sx, sy, HW * 0.95, HH * 0.95);
						ctx.fillStyle = 'rgb(255 255 255 / 0.6)';
						ctx.fill();
					}
				} else if (owner >= 0 && current) {
					if (current.players.some((player) => player.team === owner && player.shieldLeft - since > 0)) {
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
		if (art) for (const piece of own.scenery) if (piece.depth !== undefined) things.push({ depth: piece.depth, paint: () => drawScenery(ctx, piece, own, at) });
		for (const power of current?.powers ?? []) {
			const { sx, sy } = screen(power.x, power.y, arenaHeight(shownArena, power.x, power.y));
			things.push({ depth: power.x + power.y, paint: () => drawPower(ctx, power.kind, sx, sy, at) });
		}
		const names: { player: SplatArenaPlayerView; x: number; y: number }[] = [];
		for (const player of current?.players ?? []) {
			if (!current) break;
			const { x, y } = placeOf(player, current);
			things.push({ depth: x + y + 0.01, paint: () => names.push({ player, ...drawPlayer(ctx, player, current, at) }) });
		}
		for (const thing of things.sort((a, b) => a.depth - b.depth)) thing.paint();
		// Yours on top.
		for (const { player, x, y } of names.sort((a, b) => Number(a.player.you) - Number(b.player.you))) drawName(ctx, player, x, y);
		if (current) drawBursts(ctx, current);
		if (touch && live) {
			for (const power of current?.powers ?? []) {
				const { sx, sy } = screen(power.x, power.y, arenaHeight(shownArena, power.x, power.y));
				drawPointer(ctx, sx, sy);
			}
		}
	};

	onMount(() => {
		let stopped = false;
		let timer: ReturnType<typeof setTimeout>;
		let raf = 0;

		soundOn = localStorage.getItem('splatarena.sound') !== 'off';
		musicOn = localStorage.getItem('splatarena.music') !== 'off';
		preloadSounds([MUSIC, ...Object.values(SOUNDS).filter((made) => typeof made === 'string')]);
		const visible = () => (hidden = document.hidden);
		visible();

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
		document.addEventListener('visibilitychange', visible);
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
			document.removeEventListener('visibilitychange', visible);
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
	<img class="sa-power" src={POWER_BUTTONS[kind]} alt="" draggable="false" />
{/snippet}

{#snippet soundIcon()}<img src={soundOn ? '/assets/games/splatarena/bb2_soundon.svg' : '/assets/games/splatarena/bb2_soundoff.svg'} alt="" />{/snippet}
{#snippet musicIcon()}<img src={musicOn ? '/assets/games/splatarena/bb2_musicon.svg' : '/assets/games/splatarena/bb2_musicoff.svg'} alt="" />{/snippet}

{#snippet dot(team: number)}<i class="sa-dot" style:background={SPLATARENA_COLOURS[team].full}></i>{/snippet}

{#snippet rules(editable: boolean, current: SplatArenaRules, change: (rules: SplatArenaRules) => void)}
	<div class="sa-row">
		<span>{t('Arena')}</span>
	</div>
	<div class="sa-arenas">
		{#each SPLATARENA_ARENA_NAMES as name (name)}
			<button type="button" class={['sa-btn', name === current.arena && 'sa-btn--go']} aria-pressed={name === current.arena} disabled={!editable || busy} onclick={() => change({ ...current, arena: name })}><img src={ARENA_THUMBS[name]} alt="" loading="lazy" draggable="false" />{t(ARENA_NAMES[name])}</button>
		{/each}
	</div>
	<div class="sa-row">
		<span>{t('Minutes')}</span>
		{#each [1, 2, 3] as count (count)}
			<button type="button" class={['sa-btn', count === current.minutes && 'sa-btn--go']} disabled={!editable || busy} onclick={() => change({ ...current, minutes: count })}>{count}</button>
		{/each}
	</div>
	<div class="sa-row">
		<span>{t('Teams')}</span>
		{#each SPLATARENA_TEAM_COUNTS as count (count)}
			<button type="button" class={['sa-btn', count === current.teams && 'sa-btn--go']} disabled={!editable || busy} onclick={() => change({ ...current, teams: count })}>{count}</button>
		{/each}
	</div>
{/snippet}

<div class={['sa', full && 'is-full', touch && 'is-touch', live && !menu && 'is-live']} bind:this={room}>
	<div class={['sa-stage', menu && 'is-menu']}>
		<canvas bind:this={canvas} width={WIDTH * SCALE} height={HEIGHT * SCALE} aria-label="Battle Ball" onpointerdown={tap} onpointerup={tap}></canvas>

		{#if game && game.state !== 'waiting'}
			<!-- the players' points and the time -->
			<div class="sa-hud">
				{#each teamList as each (each.team)}
					{#if each.players.length}
						<div class={['sa-card', each.yours && 'is-you']} style:--colour={SPLATARENA_COLOURS[each.team].full}>
							{#if each.players.length <= 3}<span class="sa-card__heads">{#each each.players as player (player.userId)}{#if player.look}<img src={head(player.look)} alt="" title={player.name} draggable="false" {@attach imageError((event) => ((event.currentTarget as HTMLImageElement).style.display = 'none'))} />{/if}{/each}</span>{/if}
							<strong>{each.players.length === 1 ? each.players[0].name : t(COLOUR_NAMES[each.team])}</strong>
							<span class="sa-card__points">{each.points}</span>
							{#if each.players.length === 1 && each.players[0].power}{@render powerIcon(each.players[0].power)}{/if}
						</div>
					{/if}
				{/each}
				<div class="sa-clock">{clock}</div>
			</div>

			{#if game.state === 'countdown'}
				<div class="sa-banner">
					<img class="sa-banner__count" src={COUNT[Math.min(countdown, COUNT.length) - 1]} alt={String(countdown)} draggable="false" />
					{#if me}<span class="sa-banner__title" style:color={SPLATARENA_COLOURS[me.team].light}>{t('You are :colour!', { colour: t(COLOUR_NAMES[me.team]) })}</span>{/if}
					<span class="sa-banner__hint">{touch ? t('Push the round pad to bounce that way, or tap a tile. Paint the most tiles!') : t('Arrow keys to bounce, Space for a power-up. Paint the most tiles!')}</span>
				</div>
			{:else if goShown}
				<div class="sa-banner"><span class="sa-banner__big">{t('Go!')}</span></div>
			{:else if lastUse && game.state === 'playing'}
				<div class="sa-used">{lastUse.name}: {t(POWER_NAMES[lastUse.kind])}!</div>
			{/if}

			{#if game.state === 'finished'}
				<div class="sa-layer">
					<section class="sa-panel">
						<img class="sa-over" src="/assets/games/splatarena/ig_gameover.png" alt="" draggable="false" />
						<h3>
							{#if game.winners.length === 0}{t('Nobody wins this time.')}{:else if game.winners.length > 1}{t('A tie!')}{:else if me?.team === game.winners[0]}🏆 {teamList[me.team].players.length > 1 ? t('Your team wins!') : t('You win!')}{:else}{t(':name wins!', { name: teamName(game.winners[0]) })}{/if}
						</h3>
						<ol class="sa-ranking">
							{#each ranking as each (each.team)}
								{const place = $derived(ranking.filter((other) => other.points > each.points).length)}
								<li class={[game.winners.includes(each.team) && 'is-winner', each.yours && 'is-you']}><img src={MEDALS[place]} alt={String(place + 1)} draggable="false" />{@render dot(each.team)}<span>{teamName(each.team)}{#if each.players.length > 1}<small>{each.players.map((player) => player.name).join(', ')}</small>{:else if each.players[0].bot}&nbsp;({t('robot')}){/if}</span><b>{each.points}</b></li>
							{/each}
						</ol>
						<div class="sa-row">
							{#if game.youAreHost && ranking.length >= 2}<button type="button" class="sa-btn sa-btn--go" disabled={busy} onclick={() => act('start')}>{t('Play again')}</button>{/if}
							<button type="button" class="sa-btn" disabled={busy} onclick={() => act('leave')}>{t('Back to the lobby')}</button>
						</div>
						{#if !game.youAreHost && ranking.length >= 2}<p class="sa-quiet">{t('Waiting for :name to start a new game...', { name: game.host })}</p>{/if}
					</section>
				</div>
			{/if}
		{/if}

		{#if helpOpen}
			<div class="sa-layer">
				<section class="sa-panel sa-panel--wide" aria-label={t('How to play')}>
					<header class="sa-panel__head"><h3>{t('Battle Ball: how to play')}</h3><button type="button" class="sa-close" onclick={() => (helpOpen = false)} aria-label={t('Close')}>×</button></header>
					<ul class="sa-help">
						<li><img src="/assets/games/splatarena/sa-help-teams.png" alt="" draggable="false" /><span>{t('Play with 2, 3 or 4 teams and up to 12 players: friends, robots or both. A team shares its colour and its points.')}</span></li>
						<li><img src="/assets/games/splatarena/sa-help-paint.png" alt="" draggable="false" /><span>{t('Every tile you land on turns your colour. Land on your own tile again to paint it deeper: the third time locks it for good.')}</span></li>
						<li><img src="/assets/games/splatarena/sa-help-steal.png" alt="" draggable="false" /><span>{t("A tile that is not locked can be painted over by anyone. Steal the others' tiles before they lock them!")}</span></li>
						{#if touch}<li><img src="/assets/games/splatarena/sa-help-touch.png" alt="" draggable="false" /><span>{t(TOUCH_HELP)}</span></li>{/if}
						<li><img src="/assets/games/splatarena/sa-help-keys.png" alt="" draggable="false" /><span>{t('Hold the arrow keys (or WASD) to bounce that way; let go to bounce on the spot. Or click or tap the tile to bounce to.')}</span></li>
						<li><img src="/assets/games/splatarena/sa-help-win.png" alt="" draggable="false" /><span>{t('When the time is up, a tile of yours is worth 1 point and a locked one 3. The most points wins.')}</span></li>
					</ul>
					<h4>{t('Power-ups')}</h4>
					<ul class="sa-help">
						{#each SPLATARENA_POWERS as kind (kind)}<li>{@render powerIcon(kind)}<span><strong>{t(POWER_NAMES[kind])}</strong>: {t(POWER_TEXTS[kind])}</span></li>{/each}
					</ul>
					<p class="sa-quiet">{t('Bounce onto a power-up to take it (one at a time), then press Space or the button under the arena to use it.')}</p>
					<div class="sa-row"><button type="button" class="sa-btn sa-btn--go" onclick={() => (helpOpen = false)}>{t('Got it!')}</button></div>
				</section>
			</div>
		{:else if view && !game}
			<!-- The lobby: a match against robots at once, or a game for friends to join. -->
			<div class="sa-layer">
				<section class="sa-panel sa-panel--wide" aria-label="Battle Ball">
					<header class="sa-panel__head"><h3>Battle Ball</h3></header>
					<p>{t('Bounce over the floating arena and paint every tile you land on in your colour! Land three times to lock a tile for good, grab the power-ups and own the most of the arena when the time is up.')}</p>
					{@render rules(true, { minutes, arena: arenaName, teams }, (next) => {
						({ minutes, arena: arenaName, teams } = next);
						perTeam = Math.min(perTeam, teamSize(teams));
					})}
					<div class="sa-row">
						<span>{t('Players per team')}</span>
						{#each { length: teamSize(teams) } as _, index (index)}<button type="button" class={['sa-btn', index + 1 === perTeam && 'sa-btn--go']} onclick={() => (perTeam = index + 1)}>{index + 1}</button>{/each}
					</div>
					<div class="sa-row">
						<button type="button" class="sa-btn sa-btn--go" disabled={busy} onclick={() => act('robot', { rules: { minutes, arena: arenaName, teams }, perTeam })}>🤖 {t('Play against robots')}</button>
						<button type="button" class="sa-btn" disabled={busy} onclick={() => act('create', { rules: { minutes, arena: arenaName, teams } })}>{t('Create a game for friends')}</button>
						<button type="button" class="sa-btn" onclick={() => (helpOpen = true)}>{t('How to play')}</button>
					</div>
					<div class="sa-list">
						{#if view.games.length === 0}<p class="sa-quiet">{t('Nobody is waiting for a match right now.')}</p>{/if}
						{#each view.games as open (open.id)}
							<div class="sa-list__game">
								<span><strong>{t(":name's game", { name: open.host })}</strong><small>{t(ARENA_NAMES[open.rules.arena])} · {t(':n minutes', { n: open.rules.minutes })} · {t(':n teams', { n: open.rules.teams })} · {open.players}/{SPLATARENA.maxPlayers}</small></span>
								<button type="button" class="sa-btn sa-btn--go" disabled={busy || open.players >= SPLATARENA.maxPlayers} onclick={() => act('join', { gameId: open.id })}>{t('Join')}</button>
							</div>
						{/each}
					</div>
				</section>
			</div>
		{:else if game?.state === 'waiting'}
			<!-- On the arena: waiting for more players. -->
			<div class="sa-layer">
				<section class="sa-panel sa-panel--wide">
					<header class="sa-panel__head"><h3>{t(":name's game", { name: game.host })}</h3></header>
					<div class="sa-teams">
						{#each teamList as each (each.team)}
							<div class={['sa-team', each.yours && 'is-you']} style:--colour={SPLATARENA_COLOURS[each.team].full}>
								<strong>{t(COLOUR_NAMES[each.team])}<small>{each.players.length}/{teamSize(game.rules.teams)}</small></strong>
								{#each each.players as player (player.userId)}<span class={[player.you && 'is-you']}>{player.name}{player.bot ? ` (${t('robot')})` : ''}</span>{/each}
								{#if !each.yours && each.players.length < teamSize(game.rules.teams)}<button type="button" class="sa-btn" disabled={busy} onclick={() => act('team', { team: each.team })}>{t('Join this team')}</button>{/if}
							</div>
						{/each}
					</div>
					{@render rules(game.youAreHost, game.rules, (next) => act('rules', { rules: next }))}
					{#if game.youAreHost}
						<div class="sa-row">
							{#if game.players.length < SPLATARENA.maxPlayers}<button type="button" class="sa-btn" disabled={busy} onclick={() => act('bot')}>{t('Add a robot')}</button>{/if}
							{#if game.players.some((player) => player.bot)}<button type="button" class="sa-btn" disabled={busy} onclick={() => act('bot-remove')}>{t('Remove a robot')}</button>{/if}
							<button type="button" class="sa-btn sa-btn--go" disabled={busy || ranking.length < 2} onclick={() => act('start')}>{t('Start the match!')}</button>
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
		<!-- The power-up held, and its button: big enough for a thumb. Used as the finger comes down: a second finger beside the one on the pad makes no click. -->
		<div class="sa-controls">
			{#if touch}
				<div class="sa-pad" role="application" aria-label={t('Bounce')} onpointerdown={padDown} onpointermove={padMove} onpointerup={padUp} onpointercancel={padUp} oncontextmenu={(event) => event.preventDefault()}>
					<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 7l8 10H42zM50 93l8-10H42zM7 50l10-8v16zM93 50l-10-8v16z" /></svg>
					<i style:translate={`${knob.x * 100}% ${knob.y * 100}%`}></i>
				</div>
			{/if}
			<div class="sa-held" style:--colour={SPLATARENA_COLOURS[me.team].full}>
				{#if me.power}{@render powerIcon(me.power)}<span><strong>{t(POWER_NAMES[me.power])}</strong><small>{t(POWER_TEXTS[me.power])}</small></span>{:else}<span class="sa-quiet">{t('No power-up: bounce onto one to take it.')}</span>{/if}
			</div>
			<button type="button" class="sa-use" disabled={!canMove || !me.power || frozen} onpointerdown={(event) => event.button === 0 && command('use')} onclick={(event) => event.detail === 0 && command('use')}>{#if touch && me.power}{@render powerIcon(me.power)}{/if}<span>{t('Use')}{touch ? '' : ' (Space)'}</span></button>
		</div>
	{/if}

	<div class="sa-topbar">
		{#if touch && live && !menu}
			<!-- In a match on a phone: small, by their pictures. -->
			<button type="button" class="sa-btn" onclick={() => (helpOpen = true)} aria-label={t('How to play')}>?</button>
			<button type="button" class={['sa-btn sa-btn--sound', !soundOn && 'is-off']} onclick={toggleSound} aria-label={soundOn ? t('Sound off') : t('Sound on')}>{@render soundIcon()}</button>
			<button type="button" class={['sa-btn sa-btn--sound', !musicOn && 'is-off']} onclick={toggleMusic} aria-label={musicOn ? t('Music off') : t('Music on')}>{@render musicIcon()}</button>
			<button type="button" class="sa-btn" onclick={toggleFull} aria-label={full ? t('Exit full screen') : t('Full screen')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={full ? 'M9 3v6H3M15 3v6h6M9 21v-6H3M15 21v-6h6' : 'M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6'} /></svg></button>
			<button type="button" class="sa-btn sa-btn--stop" disabled={busy} onclick={() => (leaving ? act('leave') : (leaving = true))} aria-label={t('Leave the game')}>{leaving ? t('Leave the game') : '✕'}</button>
		{:else}
			<button type="button" class="sa-btn" onclick={() => (helpOpen = true)}>{t('How to play')}</button>
			<button type="button" class="sa-btn sa-btn--sound" onclick={toggleSound}>{@render soundIcon()}{soundOn ? t('Sound off') : t('Sound on')}</button>
			<button type="button" class="sa-btn sa-btn--sound" onclick={toggleMusic}>{@render musicIcon()}{musicOn ? t('Music off') : t('Music on')}</button>
			<button type="button" class="sa-btn" onclick={toggleFull}>{full ? t('Exit full screen') : t('Full screen')}</button>
			{#if game}<button type="button" class="sa-btn sa-btn--stop" disabled={busy} onclick={() => act('leave')}>{t('Leave the game')}</button>{/if}
		{/if}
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
		max-width: 20.5cqw;
		padding: 0.4cqw 1cqw 0.4cqw 0.4cqw;
		border-radius: 2cqw;
		background: rgb(255 255 255 / 0.88);
		border: 0.3cqw solid var(--colour);
		font-size: max(11px, 1.5cqw);
	}
	.sa-card.is-you {
		box-shadow: 0 0 0 0.3cqw #ffd23f;
	}
	.sa-card__heads {
		display: flex;
		flex: none;
	}
	.sa-card__heads img + img {
		margin-left: -1.2cqw;
	}
	.sa-card img {
		width: 3cqw;
		height: 3cqw;
		object-fit: contain;
	}
	.sa-card strong {
		padding-left: 0.6cqw;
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
		width: auto;
		height: 1.9em;
		vertical-align: middle;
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
	.sa-banner__count {
		height: 13cqw;
		image-rendering: pixelated;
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
	}
	.sa-ranking li {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 6px 10px;
		border-radius: 8px;
		background: #f1edfa;
	}
	.sa-ranking li img {
		width: 25px;
		height: 25px;
		object-fit: contain;
		image-rendering: pixelated;
	}
	.sa-over {
		display: block;
		max-width: 100%;
		margin: 0 auto 10px;
		image-rendering: pixelated;
	}
	.sa-ranking li span {
		flex: 1;
	}
	.sa-ranking li small {
		display: block;
		font-weight: 400;
		color: #6a5f8c;
	}
	.sa-teams {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(118px, 1fr));
		gap: 8px;
		margin-top: 8px;
	}
	.sa-team {
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding: 0 8px 8px;
		border-radius: 8px;
		background: #f1edfa;
		overflow: hidden;
		overflow-wrap: anywhere;
	}
	.sa-team.is-you {
		box-shadow: 0 0 0 2px #ffc93c;
	}
	.sa-team strong {
		display: flex;
		justify-content: space-between;
		margin: 0 -8px 2px;
		padding: 5px 8px;
		background: var(--colour);
		color: #fff;
	}
	.sa-team span.is-you {
		font-weight: 700;
	}
	.sa-team .sa-btn {
		margin-top: auto;
		background: #fff;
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
		align-items: center;
	}
	/* The pictures at their own size: smaller, their pixels fall apart. */
	.sa-help img {
		flex: none;
		width: 47px;
		height: 44px;
		image-rendering: pixelated;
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
	.sa-arenas {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
		gap: 8px;
		margin-bottom: 10px;
	}
	.sa-arenas .sa-btn {
		padding: 4px 4px 6px;
		font-size: 13px;
	}
	.sa-arenas img {
		display: block;
		width: 100%;
		aspect-ratio: 191 / 122;
		object-fit: cover;
		margin-bottom: 4px;
		border-radius: 6px;
	}
	.sa-btn--sound {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		/* the brown their pictures are drawn on */
		background: #c05341;
		color: #fff;
	}
	.sa-btn--sound img {
		width: 26px;
		height: 18px;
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
		/* the bar of the original (battleball.css) */
		background: linear-gradient(#683426 0 3px, #e59a75 3px 6px, #bc604b 6px 12px, #b35743 12px 100%);
		border: 3px solid var(--colour);
		color: #fff;
	}
	.sa-held .sa-power {
		height: 44px;
		image-rendering: pixelated;
	}
	.sa-held .sa-quiet,
	.sa-held small {
		color: #ffe9dc;
	}
	.sa-held small {
		display: block;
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

	/* ---- a phone or tablet */
	.sa.is-touch {
		-webkit-tap-highlight-color: transparent;
	}
	.is-touch .sa-btn,
	.is-touch .sa-close {
		min-width: 44px;
		min-height: 44px;
		touch-action: manipulation;
	}
	.sa.is-full {
		overflow: auto;
		overscroll-behavior: contain;
		justify-content: safe center;
	}
	.is-full .sa-stage {
		flex: none;
	}
	.is-full .sa-stage.is-menu {
		max-width: 960px;
	}
	.is-live.is-touch {
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
	}
	.is-live.is-touch .sa-topbar {
		flex-wrap: nowrap;
	}
	.is-live.is-touch .sa-topbar .sa-btn {
		display: grid;
		place-items: center;
		padding: 4px 8px;
		font-size: 18px;
		line-height: 1.1;
	}
	.is-live.is-touch .sa-topbar .sa-btn--stop {
		font-size: 15px;
	}
	.is-live.is-touch .sa-topbar .is-off {
		filter: grayscale(1);
	}
	.sa-topbar svg {
		width: 22px;
		height: 22px;
		fill: none;
		stroke: currentColor;
		stroke-width: 3;
	}
	.sa-pad {
		position: relative;
		flex: none;
		width: 136px;
		height: 136px;
		border-radius: 50%;
		background: rgb(35 28 69 / 0.6);
		border: 3px solid rgb(255 255 255 / 0.75);
		touch-action: none;
	}
	.sa-pad svg {
		position: absolute;
		inset: 0;
		fill: rgb(255 255 255 / 0.8);
		pointer-events: none;
	}
	.sa-pad i {
		position: absolute;
		inset: 27%;
		border-radius: 50%;
		background: radial-gradient(circle at 35% 30%, #fff, #cfc4ee 70%);
		box-shadow: 0 3px 6px rgb(0 0 0 / 0.4);
		pointer-events: none;
	}
	.is-touch .sa-use {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		min-height: 64px;
		font-size: 18px;
		touch-action: none;
	}
	.is-touch .sa-use .sa-power {
		height: 34px;
	}
	/* Over the arena too: grey, not see-through. */
	.is-touch .sa-use:disabled {
		opacity: 1;
		background: #8d86a3;
	}
	/* The cards fit beside each other: the teams' colours and points, not the heads. */
	@container (max-width: 700px) {
		.sa-hud {
			gap: 4px;
			padding: 4px;
		}
		.sa-card {
			max-width: none;
			padding: 1px 4px;
			gap: 4px;
			border-width: 2px;
			border-radius: 10px;
		}
		.sa-card.is-you {
			box-shadow: 0 0 0 2px #ffd23f;
		}
		.sa-card__heads {
			display: none;
		}
		.sa-card strong {
			max-width: 21cqw;
			padding: 0;
		}
		.sa-card__points {
			min-width: 20px;
			padding: 0 4px;
			border-radius: 6px;
		}
		.sa-clock {
			padding: 1px 8px;
			border-radius: 10px;
		}
		.sa-banner {
			width: 90%;
		}
		.sa-banner__title {
			font-size: max(20px, 3.4cqw);
		}
		.sa-banner__hint {
			font-size: 14px;
		}
	}
	/* Held upright: a square arena, the pad and the button under it. */
	@media (orientation: portrait) {
		.is-live.is-touch .sa-stage {
			aspect-ratio: 1;
			max-width: 960px;
			max-height: calc(100dvh - 216px);
		}
		.is-live.is-touch .sa-controls {
			display: grid;
			grid-template-columns: auto 1fr;
			align-items: stretch;
			gap: 8px 14px;
		}
		.is-live.is-touch .sa-pad {
			grid-row: span 2;
		}
		.is-live.is-touch .sa-held {
			min-height: 0;
			font-size: 14px;
			line-height: 1.25;
		}
		.is-live.is-touch .sa-held .sa-power {
			height: 34px;
			image-rendering: auto;
		}
	}
	@media (orientation: portrait) and (min-width: 600px) {
		.is-live.is-touch .sa-stage {
			aspect-ratio: 4 / 3;
		}
	}
	/* Held sideways: the arena fills the screen, the thumbs' buttons lie over it. */
	@media (orientation: landscape) {
		.is-live.is-touch .sa-stage {
			max-width: none;
			max-height: calc(100dvh - 12px);
		}
		.is-live.is-touch.is-full {
			padding: 0;
		}
		.is-live.is-touch.is-full .sa-stage {
			aspect-ratio: auto;
			height: min(100dvh, 66vw);
			max-height: none;
			border-radius: 0;
		}
		.is-live.is-touch .sa-controls {
			position: absolute;
			inset: auto 0 0;
			box-sizing: border-box;
			max-width: none;
			align-items: flex-end;
			justify-content: space-between;
			padding: 10px 14px;
			pointer-events: none;
		}
		.is-live.is-touch .sa-pad,
		.is-live.is-touch .sa-use {
			pointer-events: auto;
		}
		.is-live.is-touch .sa-held {
			display: none;
		}
		.is-live.is-touch .sa-use {
			flex-direction: column;
			gap: 0;
			width: 92px;
			min-width: 0;
			height: 92px;
			padding: 4px;
			border: 3px solid rgb(255 255 255 / 0.75);
			border-radius: 50%;
			font-size: 15px;
			line-height: 1.2;
		}
		.is-live.is-touch .sa-topbar {
			position: absolute;
			inset: auto 116px 6px 158px;
			gap: 6px;
			pointer-events: none;
		}
		.is-live.is-touch .sa-topbar .sa-btn {
			pointer-events: auto;
			opacity: 0.85;
		}
		.is-live.is-touch .sa-used {
			bottom: 60px;
		}
	}
</style>
