<script lang="ts">
	import { onMount } from 'svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { BIG_PARACHUTE, FASTFOOD, FASTFOOD_DEFAULT_RULES, FASTFOOD_REFUSALS, FASTFOOD_SILENT, MISSILE, SHIELD, fastFoodFly, type FastFoodAction, type FastFoodGameView, type FastFoodPlayerView, type FastFoodRules, type FastFoodView } from './fastFood';
	import { enterFull, exitFull, touchScreen, type FullMode } from './fullscreen';
	import { loopSound, playSound, preloadSounds, unlockSound } from './sound';
	import { loadSpriteSheet, type SpriteSheet } from './sprites';

	/**
	 * Fast Food in the browser, ported from the hotel client (Octane FastFoodView, FastFoodScene, FastFoodRulesView):
	 * the restaurant on its 1920x960 stage, scaled to the page, its tables, plates, parachutes, power-ups and sounds.
	 * The server decides everything (/api/games/fastfood); this asks how the game stands a few times a second, moves
	 * the plates on in between with the game's own physics, and sends the player's moves. Space (or the big button)
	 * drops the plate, then opens its parachute; E (or the small button) uses the power-up. On a phone a tap on the
	 * restaurant is the big button, and full screen lays the game over the whole page where the browser has no full
	 * screen of its own (an iPhone).
	 */
	let { avatarImager, assets = '/assets/games/fastfood' }: { avatarImager: string; assets?: string } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const API = '/api/games/fastfood';

	// ---- the stage: the original's 1920x960, the tables at 960 + (seat - middle) * 472, a plate from y 200 (up high) to 820 (the table)
	const STAGE_WIDTH = 1920;
	const STAGE_HEIGHT = 960;
	const TABLE_Y = 820;
	const PLATE_TOP = 200;
	const PLATE_RANGE = 620;
	const LANE_GAP = 472;
	const CRASH_FRAME_MS = 70;
	const FOODS = ['soup', 'pizza', 'burger', 'tray', 'cake', 'tray'];
	const CRASH_FRAMES: Record<string, number> = { soup: 8, pizza: 6, burger: 7, tray: 8, cake: 11 };
	/** Each table's parachutes and missiles (the original's level skins): red, blue, green. */
	const SKINS = ['', 'L5_', 'L10_'];
	const POWER_BUTTONS = ['', 'button2_PU_rocket_normal', 'button2_PU_shield_normal', 'button2_PU_bigchute_normal'];
	const SOUNDS = {
		countdown: 'ff-countdown-b',
		explosion: 'ff-explosion',
		star: 'ff-getting-star',
		bigChute: 'ff-parachute-big',
		chute: 'ff-parachute-small',
		power: 'ff-power-up-off',
		release: 'ff-release',
		rocket: 'ff-rocket-launch',
		music: 'ff-tunnari-long',
		falseStart: 'ff-wrong-error-c-6'
	};
	const CRASH_SOUNDS = ['ff-soppalautanen', 'ff-pizza', 'ff-hampurilainen', 'ff-tarjotin', 'ff-kakku', 'ff-tarjotin'];

	const laneX = (seat: number, tables: number) => STAGE_WIDTH / 2 + (seat - (tables - 1) / 2) * LANE_GAP;
	const plateScreenY = (height: number) => PLATE_TOP + PLATE_RANGE * (1 - height);
	const skinOf = (seat: number) => SKINS[seat] ?? '';

	let view = $state<FastFoodView | null>(null);
	let sheet = $state<SpriteSheet | null>(null);
	let problem = $state('');
	let busy = $state(false);
	let rulesOpen = $state<'create' | 'edit' | 'read' | 'help' | null>(null);
	let draft = $state<FastFoodRules>({ ...FASTFOOD_DEFAULT_RULES });
	let tab = $state<'game' | 'how' | 'powers'>('game');
	// The animation clock, and when the last answer came (both performance.now()).
	let now = $state(0);
	let receivedAt = $state(0);
	let soundOn = $state(true);
	let shown = $state(true);
	let fullMode = $state<FullMode | null>(null);
	/** Played with a finger, and the phone held upright (the restaurant is wide: sideways it is twice as big). */
	let touch = $state(false);
	let upright = $state(false);
	let barHeight = $state(0);
	let width = $state(0);
	let height = $state(0);
	let room: HTMLDivElement | undefined = $state();

	/** What the player did before the server answered: the plate dropped, the parachute opened (performance.now()). */
	let local: { plateId: number; dropAt: number; chuteAt: number } | null = null;
	let lastSeq = 0;
	let lastGame = 0;
	let polling = false;
	let music: { stop: () => void } | null = null;

	const game = $derived(view?.game ?? null);
	const you = $derived(view?.userId ?? 0);
	const me = $derived(game?.players.find((player) => player.you) ?? null);
	const live = $derived(game?.state === 'countdown' || game?.state === 'playing');
	const since = $derived(now - receivedAt);
	const tick = $derived(Math.floor(now / 120));
	const full = $derived(fullMode !== null);
	const zoom = $derived(full ? Math.min(width / STAGE_WIDTH, height / STAGE_HEIGHT) : Math.min(1, width / STAGE_WIDTH) || 0.5);

	const sound = (name: string, volume = 0.6) => {
		if (soundOn && name) playSound(`${assets}/sounds/${name}.mp3`, volume);
	};

	const playMusic = (playing: boolean) => {
		if (playing && soundOn && !music) music = loopSound(`${assets}/sounds/${SOUNDS.music}.mp3`, 0.3);
		else if (!(playing && soundOn) && music) {
			music.stop();
			music = null;
		}
	};

	$effect(() => playMusic(live && shown && soundOn));

	const toggleSound = () => {
		soundOn = !soundOn;
		localStorage.setItem('fastfood.sound', soundOn ? 'on' : 'off');
	};

	const toggleFull = async () => {
		if (fullMode) {
			exitFull(fullMode);
			fullMode = null;
		} else if (room) fullMode = await enterFull(room, true);
	};

	// ---- talking to the server

	const take = (next: FastFoodView) => {
		const current = next.game;

		if ((current?.id ?? 0) !== lastGame) {
			lastGame = current?.id ?? 0;
			lastSeq = Math.max(0, ...(current?.log ?? []).map((event) => event.seq));
		} else if (current) {
			for (const event of current.log) {
				if (event.seq <= lastSeq) continue;
				lastSeq = event.seq;
				const mine = event.userId === next.userId;
				if (event.type === 'countdown') sound(SOUNDS.countdown);
				if (event.type === 'drop' && mine && !event.c) sound(SOUNDS.release, 0.5);
				if (event.type === 'chute') sound(event.b ? SOUNDS.bigChute : SOUNDS.chute, mine ? 0.6 : 0.25);
				if (event.type === 'land' && mine) sound(SOUNDS.star);
				if (event.type === 'crash') sound(CRASH_SOUNDS[event.b] ?? CRASH_SOUNDS[0], mine ? 0.7 : 0.3);
				if (event.type === 'falsestart' && mine) sound(SOUNDS.falseStart);
				if (event.type === 'powerup' && mine) sound(SOUNDS.power);
				if (event.type === 'missile') sound(SOUNDS.rocket, 0.5);
				if (event.type === 'hit') sound(SOUNDS.explosion, 0.6);
			}
		}

		// What the player did is the server's now (or a new plate came).
		const mine = current?.players.find((player) => player.userId === next.userId)?.plate;
		if (local && (!mine || mine.id !== local.plateId || (local.chuteAt > 0 ? mine.phase !== 'falling' : mine.phase !== 'hanging'))) local = null;
		if (current?.state === 'waiting' && rulesOpen !== 'edit') draft = { ...current.rules };

		receivedAt = performance.now();
		now = receivedAt;
		view = next;
	};

	const refusedText = (code: string): string | null => (FASTFOOD_SILENT.includes(code) ? null : (FASTFOOD_REFUSALS[code] ?? 'Something went wrong, try again.'));

	const send = async (action: FastFoodAction | null, extra: Record<string, unknown> = {}): Promise<void> => {
		const response = await fetch(API, action ? { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ action, ...extra }) } : { headers: { accept: 'application/json' } });
		const answer = await response.json().catch(() => null);
		if (response.ok && answer) return take(answer);
		if (response.status === 401) problem = 'Your session has expired. Reload the page and try again.';
		else if (response.status === 409 && answer?.refused) {
			local = null;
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
	const act = async (action: FastFoodAction, extra: Record<string, unknown> = {}) => {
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

	/** A move in the game: sent at once, never waits for another. */
	const move = (action: FastFoodAction, extra: Record<string, unknown> = {}) => {
		send(action, extra).catch(() => {
			local = null;
		});
	};

	/** The big button: drop the plate, then open its parachute (when the player saw it). */
	const main = () => {
		const plate = me?.plate;
		const state = game?.state;
		if (!plate || (state !== 'countdown' && state !== 'playing')) return;

		const at = performance.now();
		const mine = local?.plateId === plate.id ? local : null;

		if (plate.phase === 'hanging' && !mine) {
			if (state === 'playing' && plate.readyIn - (at - receivedAt) > 0) return;
			local = { plateId: plate.id, dropAt: state === 'playing' ? at : 0, chuteAt: 0 };
			move('drop');
			return;
		}

		const falling = (plate.phase === 'falling' && !plate.falseStart) || (plate.phase === 'hanging' && mine && mine.dropAt > 0);
		if (!falling || (mine && mine.chuteAt > 0)) return;

		const elapsed = plate.phase === 'falling' ? plate.elapsed + (at - receivedAt) : at - mine!.dropAt;
		local = { plateId: plate.id, dropAt: mine?.dropAt ?? 0, chuteAt: at };
		move('chute', { elapsed: Math.max(0, Math.round(elapsed)) });
	};

	const power = () => {
		if (me?.held) move('power');
	};

	// ---- where everything is now

	interface PlateNow {
		y: number;
		v: number;
		chute: boolean;
		phase: string;
	}

	/** Where each plate is now: the server's plate moved on by the time gone since (and by what the player just did). */
	const platesNow = $derived.by((): Record<number, PlateNow> => {
		const result: Record<number, PlateNow> = {};
		if (!game) return result;

		for (const player of game.players) {
			const plate = player.plate;
			if (!plate) continue;

			const mine = player.userId === you && local && local.plateId === plate.id ? local : null;
			const gone = since + plate.ago;

			if (plate.phase === 'hanging') {
				if (mine && mine.dropAt > 0) {
					const fall = fastFoodFly(plate.food, 1, 0, now - mine.dropAt, false, plate.big);
					result[player.userId] = { y: fall.y, v: fall.v, chute: false, phase: 'falling' };
				} else result[player.userId] = { y: 1, v: 0, chute: false, phase: 'hanging' };
			} else if (plate.phase === 'falling' && mine && mine.chuteAt > 0) {
				// Free fall up to the moment the player opened, then under the parachute.
				const before = Math.max(0, mine.chuteAt - (now - gone));
				const fall = fastFoodFly(plate.food, plate.y, plate.v, Math.min(gone, before), false, plate.big);
				const rest = fastFoodFly(plate.food, fall.y, fall.v, Math.max(0, now - Math.max(mine.chuteAt, now - gone)), true, plate.big);
				result[player.userId] = { y: rest.y, v: rest.v, chute: true, phase: 'chute' };
			} else if (plate.phase === 'falling' || plate.phase === 'chute' || plate.phase === 'broken') {
				const chute = plate.phase === 'chute';
				const moved = plate.touched ? { y: 0, v: plate.speed } : fastFoodFly(plate.food, plate.y, plate.v, gone, chute, plate.big);
				result[player.userId] = { y: moved.y, v: moved.v, chute, phase: plate.phase };
			} else result[player.userId] = { y: 0, v: 0, chute: false, phase: plate.phase };
		}

		return result;
	});

	/** A sprite of the sheet at its place: its registration point at (x, y), or its top left corner (`corner`). */
	interface Piece {
		key: string;
		name: string;
		x: number;
		y: number;
		corner?: boolean;
		cls?: string;
		style?: string;
	}

	const frameOf = (name: string) => sheet?.frames.get(name);

	const moodOf = (player: FastFoodPlayerView, at: PlateNow | undefined): string => {
		const plate = player.plate;
		if (plate && plate.endedAgo >= 0 && plate.endedAgo < 2000 && !plate.falseStart) {
			if (plate.phase === 'landed') return 'happy';
			if (plate.phase === 'crashed') return 'angry';
		}
		return at && at.phase !== 'hanging' && at.y < 0.45 && at.v > 0.55 ? 'woah' : 'normal';
	};

	/** A table: its two diners, its plate (with its parachute and shield, or its crash), its stars and the power held. */
	const lanePieces = (current: FastFoodGameView, player: FastFoodPlayerView): Piece[] => {
		const x = laneX(player.seat, current.rules.tables);
		const at = platesNow[player.userId];
		const pieces: Piece[] = [];
		const add = (piece: Omit<Piece, 'key'>) => pieces.push({ key: `${pieces.length}`, ...piece });

		// The stars on their sign (its slots 30 px apart, the first at 28, 38).
		const sign = frameOf('stars_sign');
		const left = x - (sign ? sign.w : 209) / 2;
		add({ name: 'stars_sign', x: left, y: 218, corner: true });
		for (let index = 0; index < current.rules.plates; index++) add({ name: index < player.stars ? 'star_yellow' : 'star_blank', x: left + index * 30 + 18.5, y: 246.5, corner: true, cls: index < player.stars ? 'is-star' : '' });

		// The diners and the table.
		const front = moodOf(player, at);
		add({ name: `${'abc'[(current.id + player.seat) % 3]}_${front}`, x, y: TABLE_Y });
		add({ name: 'table_middle_0', x, y: TABLE_Y });
		add({ name: `${'def'[(current.id * 7 + player.seat * 2) % 3]}_${front === 'woah' ? 'woah' : 'normal'}`, x, y: TABLE_Y });

		const plate = player.plate;
		if (plate && at) {
			const food = FOODS[plate.food] ?? 'soup';
			const skin = skinOf(player.seat);

			if (plate.phase === 'crashed') {
				if (!plate.falseStart && plate.endedAgo < FASTFOOD.plateTimerMs) add({ name: `${food}_crash_${Math.min(CRASH_FRAMES[food], 1 + Math.floor((plate.endedAgo + since) / CRASH_FRAME_MS))}`, x, y: TABLE_Y });
			} else if (plate.phase === 'landed') {
				if (plate.endedAgo < FASTFOOD.plateTimerMs) add({ name: `${food}_2`, x, y: TABLE_Y });
			} else {
				const y = plateScreenY(at.y);
				const waiting = plate.phase === 'hanging' && plate.readyIn - since > 0;
				const image = plate.falseStart || waiting ? `${food}_1` : at.phase === 'hanging' ? `${food}_2` : `${food}_3`;
				const frame = frameOf(image);
				const top = frame ? y - frame.ay : y;
				add({ name: image, x, y });

				const above = (name: string) => {
					const chute = frameOf(name);
					if (chute) add({ name, x: x - (frame?.ax ?? 0) + (frame?.w ?? 0) / 2 - chute.w / 2, y: top - chute.h, corner: true });
				};

				if (!plate.falseStart) {
					if (at.phase === 'falling' && !at.chute) above(`${skin}parachute_closed_${tick % 2 ? 2 : 1}`);
					if (at.chute && at.phase !== 'broken') above(plate.big ? 'pu_big_parachute' : `${skin}parachute_open_${Math.floor(tick / 2) % 2 ? 4 : 2}`);
				}

				const shield = frameOf('shield_1');
				if (plate.shield && shield) add({ name: `shield_${1 + (Math.floor(tick / 2) % 3)}`, x: x - shield.w / 2, y: top + (frame?.h ?? 0) / 2 - shield.h / 2, corner: true, cls: 'is-glow' });
			}
		}

		if (player.held > 0) add({ name: player.held === MISSILE ? 'rocket_small' : player.held === SHIELD ? 'shield_small' : 'big_parachute_small', x: x + 110, y: 226, corner: true, cls: 'ff-held' });

		return pieces;
	};

	/** The missiles in the air (in an arc from their table to the plate) and the explosions of the last hits. */
	const skyPieces = $derived.by((): Piece[] => {
		if (!game || !sheet) return [];
		const pieces: Piece[] = [];
		const xOf = (userId: number) => {
			const player = game.players.find((each) => each.userId === userId);
			return player ? { x: laneX(player.seat, game.rules.tables), seat: player.seat } : null;
		};

		game.missiles.forEach((missile, index) => {
			const from = xOf(missile.from);
			const to = xOf(missile.to);
			if (!from || !to) return;
			const target = platesNow[missile.to];
			const progress = Math.min(1, Math.max(0, 1 - (missile.hitIn - since) / FASTFOOD.missileMs));
			const sy = TABLE_Y - 160;
			const ty = plateScreenY(target ? target.y : 0.5) - 90;
			const px = from.x + (to.x - from.x) * progress;
			const py = sy + (ty - sy) * progress - Math.sin(progress * Math.PI) * 160;
			const angle = (Math.atan2(ty - sy - Math.cos(progress * Math.PI) * 160 * Math.PI, to.x - from.x) * 180) / Math.PI + 90;
			pieces.push({ key: `m${index}`, name: `${skinOf(from.seat)}missile`, x: px - 20, y: py - 37, corner: true, style: `transform: rotate(${angle}deg)` });
		});

		for (const event of game.log) {
			if (event.type !== 'hit' || event.ago + since >= 11 * 60) continue;
			const lane = xOf(event.userId);
			const name = `explosion_${1 + Math.floor((event.ago + since) / 60)}`;
			const explosion = frameOf(name);
			if (!lane || !explosion) continue;
			const target = platesNow[event.userId];
			pieces.push({ key: `x${event.seq}`, name, x: lane.x - explosion.w / 2, y: plateScreenY(target ? target.y : 0.3) - 60 - explosion.h / 2, corner: true, cls: 'is-add' });
		}

		return pieces;
	});

	/** The big button: the arrow (drop), the parachute (open), or the kitchen's timer as a ring. */
	const mainButton = $derived.by(() => {
		const plate = me?.plate;
		const at = me ? platesNow[me.userId] : undefined;
		const blink = Math.floor(now / 300) % 2 ? '_blink' : '';
		if (!me || !plate || !game) return { icon: '', ring: '', progress: 1 };
		if (plate.phase === 'hanging' && plate.readyIn - since <= 0 && at?.phase === 'hanging') return { icon: `button1_arrow_normal${blink}`, ring: '', progress: 1 };
		if (at?.phase === 'falling' && !at.chute && !plate.falseStart) return { icon: `${skinOf(me.seat)}button1_parachute_normal${blink}`, ring: '', progress: 1 };
		if (game.state === 'playing' && ((plate.phase === 'hanging' && plate.readyIn - since > 0) || plate.phase === 'landed' || plate.phase === 'crashed')) {
			const timer = FASTFOOD.plateTimerMs + (plate.falseStart ? FASTFOOD.falseStartPenaltyMs : 0);
			const progress = plate.phase === 'hanging' ? 1 - (plate.readyIn - since) / FASTFOOD.plateTimerMs : Math.min(1, (plate.endedAgo + since) / timer);
			return { icon: '', ring: plate.falseStart ? 'button1_ring_red' : 'button1_ring', progress: Math.max(0, Math.min(1, progress)) };
		}
		return { icon: '', ring: '', progress: 1 };
	});

	const clock = $derived.by(() => {
		const left = Math.max(0, (game?.timeLeft ?? 0) - since);
		return `${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`;
	});
	const goShown = $derived(game?.state === 'playing' && game.log.some((event) => event.type === 'go' && event.ago + since < 1200));
	const ranked = $derived(game ? [...game.players].sort((a, b) => b.stars - a.stars) : []);
	const head = (look: string) => `${avatarImager}${look}&headonly=1&direction=2&head_direction=2&gesture=sml&size=m`;
	const nameOf = (id: number) => game?.players.find((player) => player.userId === id)?.name ?? '';
	const powerName = (held: number) => ['', 'Missile', 'Shield', 'Big parachute'][held] ?? '';
	const powerText = (held: number) =>
		[
			'',
			'Fires at the player in the lead: it bursts the parachute of their plate, which falls to bits unless it is very close to the table.',
			'Protects your plate from one missile, until it is served.',
			'Your next parachute brakes ten times harder: open it at the very last moment!'
		][held] ?? '';
	const HOW = [
		['ff-tutorial-1.png', 'Drop the plate', 'When the plate is ready, press the space bar (or the big button): it drops. Before the start, it is a false start: the plate falls empty and you wait longer for the next one.'],
		['ff-tutorial-2.png', 'Open the parachute', 'Press again to open the parachute. The later you open it, the faster your plate is served; too late, it hits the table too hard and the food is lost. The diners show you how close it is!'],
		['ff-tutorial-3.png', 'The power-ups', 'A plate served may bring a power-up: press E (or the small button) to use it. A missile bursts the parachute of the player in the lead.']
	];

	const openRules = (mode: 'create' | 'edit' | 'read' | 'help') => {
		draft = { ...(game?.rules ?? FASTFOOD_DEFAULT_RULES) };
		tab = mode === 'help' ? 'how' : 'game';
		rulesOpen = mode;
	};

	const saveRules = () => {
		const mode = rulesOpen;
		rulesOpen = null;
		void act(mode === 'create' ? 'create' : 'rules', { rules: { ...draft } });
	};

	const leave = () => {
		rulesOpen = null;
		void act('leave');
	};

	onMount(() => {
		let stopped = false;
		let timer: ReturnType<typeof setTimeout>;
		let raf = 0;

		soundOn = localStorage.getItem('fastfood.sound') !== 'off';
		void loadSpriteSheet(assets).then((loaded) => {
			if (!stopped) sheet = loaded;
		});

		const loop = async () => {
			await ask();
			if (stopped) return;
			// Quick while a game runs, calm at the tables and in the lobby, slow while nobody looks.
			const wait = !shown || document.hidden ? 15_000 : live ? 150 : game ? 1000 : 3000;
			timer = setTimeout(loop, wait);
		};

		const frame = (at: number) => {
			if (game && game.state !== 'waiting') now = at;
			raf = requestAnimationFrame(frame);
		};

		// Space: the big button; E: the power-up.
		const key = (event: KeyboardEvent) => {
			const target = event.target as HTMLElement | null;
			// Over the page (no browser full screen, as on an iPhone) Escape leaves it too.
			if (event.code === 'Escape' && fullMode === 'page') {
				exitFull(fullMode);
				fullMode = null;
				return;
			}
			if (!live || event.repeat || (target && (/^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName) || target.isContentEditable))) return;
			if (event.code === 'Space') {
				event.preventDefault();
				event.stopPropagation();
				main();
			} else if (event.code === 'KeyE') {
				event.preventDefault();
				event.stopPropagation();
				power();
			}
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

		// The browser's full screen left with its own key or gesture.
		const fullscreen = () => {
			if (fullMode === 'browser' && document.fullscreenElement !== room) {
				exitFull(fullMode);
				fullMode = null;
			}
		};
		const sideways = matchMedia('(orientation: portrait)');
		const turned = () => (upright = sideways.matches);
		touch = touchScreen();
		turned();
		// The sound wakes up on the first tap (an iPhone plays none before), and loads now.
		const stopUnlock = unlockSound();
		preloadSounds([...Object.values(SOUNDS), ...CRASH_SOUNDS].map((name) => `${assets}/sounds/${name}.mp3`));
		sideways.addEventListener('change', turned);

		void loop();
		raf = requestAnimationFrame(frame);
		window.addEventListener('keydown', key, true);
		window.addEventListener('message', message);
		document.addEventListener('fullscreenchange', fullscreen);

		return () => {
			stopped = true;
			clearTimeout(timer);
			cancelAnimationFrame(raf);
			music?.stop();
			music = null;
			stopUnlock();
			window.removeEventListener('keydown', key, true);
			window.removeEventListener('message', message);
			document.removeEventListener('fullscreenchange', fullscreen);
			sideways.removeEventListener('change', turned);
			exitFull(fullMode);
		};
	});

	$effect(() => {
		if (!problem) return;
		const timer = setTimeout(() => (problem = ''), 4000);
		return () => clearTimeout(timer);
	});
</script>

{#snippet sprite(piece: Omit<Piece, 'key'>)}
	{const frame = $derived(frameOf(piece.name))}
	{#if frame && sheet}
		<span
			class={['ff-sprite', piece.cls]}
			style:left={`${piece.corner ? piece.x : piece.x - frame.ax}px`}
			style:top={`${piece.corner ? piece.y : piece.y - frame.ay}px`}
			style:width={`${frame.w}px`}
			style:height={`${frame.h}px`}
			style:background-image={`url(${sheet.url})`}
			style:background-size={`${sheet.width}px ${sheet.height}px`}
			style:background-position={`${-frame.x}px ${-frame.y}px`}
			style={piece.style}
		></span>
	{/if}
{/snippet}

<div class={['ff', full && 'is-full']} style:--ff-bar={`${barHeight}px`} bind:this={room} bind:clientWidth={width} bind:clientHeight={height}>
	<div class="ff-stage" style:width={`${STAGE_WIDTH * zoom}px`} style:height={`${STAGE_HEIGHT * zoom}px`}>
		<div class="ff-stage__inner" style:transform={`scale(${zoom})`}>
			{#if !game || game.state === 'waiting'}
				<div class="ff-scene">
					<img class="ff-scene__bg" src={`${assets}/ff-bg-lobby.jpg`} alt="" draggable="false" />
					<img class="ff-scene__logo" src={`${assets}/ff-logo.png`} alt="" draggable="false" />
					<img class="ff-scene__illustration" src={`${assets}/ff-illustration.png`} alt="" draggable="false" />
				</div>
			{:else}
				<!-- A tap on the restaurant is the big button too (on a phone the buttons are small). -->
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<div class="ff-scene" onpointerdown={(event) => live && event.pointerType !== 'mouse' && main()}>
					<img class="ff-scene__bg" src={`${assets}/ff-bg.jpg`} alt="" draggable="false" />
					{#each game.players as player (player.userId)}
						{const x = $derived(laneX(player.seat, game.rules.tables))}
						<div class={['ff-lane', player.you && 'is-you']}>
							<span class="ff-name" style:left={`${x - 220}px`}>{player.name}</span>
							<span class="ff-head" style:left={`${x - 27}px`}>{#if player.look}<img src={head(player.look)} alt="" draggable="false" />{/if}</span>
							{#each lanePieces(game, player) as piece (piece.key)}{@render sprite(piece)}{/each}
						</div>
					{/each}
					{#each skyPieces as piece (piece.key)}{@render sprite(piece)}{/each}
					{#if game.state === 'countdown'}
						<div class="ff-countdown">
							<span class="ff-countdown__title">{t('Get ready!')}</span>
							<span class="ff-countdown__number">{Math.max(1, Math.ceil((game.timeLeft - since) / 1000))}</span>
							<span class="ff-countdown__hint">{touch ? t('Tap: drop the plate, then open the parachute · Small button: power-up') : t('Space: drop the plate, then open the parachute · E: power-up')}</span>
						</div>
					{/if}
					{#if goShown}<div class="ff-countdown is-go"><span class="ff-countdown__number">{t('Go!')}</span></div>{/if}
				</div>

				{#if live && me}
					<div class="ff-buttons">
						<button type="button" class="ff-button1" onclick={main} aria-label={t('Drop the plate')}>
							{@render sprite({ name: 'button1_basic', x: 0, y: 0, corner: true })}
							{#if mainButton.icon}{@render sprite({ name: mainButton.icon, x: 80, y: 82, corner: true, style: 'transform: translate(-50%, -50%)' })}{/if}
							{#if mainButton.ring}{@render sprite({ name: mainButton.ring, x: 10, y: 12, corner: true, style: `mask-image: conic-gradient(#000 ${mainButton.progress * 360}deg, transparent 0); -webkit-mask-image: conic-gradient(#000 ${mainButton.progress * 360}deg, transparent 0)` })}{/if}
						</button>
						{#if game.rules.powers}
							<button type="button" class={['ff-button2', me.held && 'is-ready']} onclick={power} disabled={!me.held} aria-label={me.held ? t(powerName(me.held)) : t('No power-up')} title={me.held ? t(powerText(me.held)) : ''}>
								{@render sprite({ name: 'button2_basic', x: 0, y: 0, corner: true })}
								{#if me.held}{@render sprite({ name: me.held === MISSILE ? `${skinOf(me.seat)}${POWER_BUTTONS[1]}` : POWER_BUTTONS[me.held], x: 58, y: 60, corner: true, style: 'transform: translate(-50%, -50%) scale(0.85)' })}{/if}
							</button>
						{/if}
					</div>
					<span class="ff-clock">{clock}</span>
				{/if}

				{#if game.state === 'finished'}
					<div class="ff-results">
						{@render sprite({ name: 'scoretable', x: 0, y: 0, corner: true })}
						<div class="ff-results__body">
							<strong class="ff-results__title">
								{#if game.winners.length === 0}{t('Nobody served a plate!')}{:else if game.winners.includes(you)}{t('You win!')}{:else}{t(':name wins!', { name: nameOf(game.winners[0]) })}{/if}
							</strong>
							{#each ranked as player, index (player.userId)}
								<div class={['ff-results__row', player.you && 'is-you']}>
									<span class="ff-results__rank">{index + 1}</span>
									<span class="ff-results__name">{player.name}</span>
									<span class="ff-results__stars">{#each { length: player.stars } as _, star (star)}{@render sprite({ name: 'star_yellow', x: star * 21, y: 0, corner: true })}{/each}</span>
									{#if game.winners.includes(player.userId)}<span class="ff-results__trophy">{@render sprite({ name: 'trophy', x: 0, y: 0, corner: true })}</span>{/if}
								</div>
							{/each}
						</div>
						<div class="ff-results__actions">
							{#if game.youAreHost}<button type="button" class="ff-btn ff-btn--go" disabled={busy} onclick={() => act('start')}>{t('Play again')}</button>{/if}
							<button type="button" class="ff-btn" disabled={busy} onclick={leave}>{t('Leave the restaurant')}</button>
						</div>
						{#if !game.youAreHost}<p class="ff-results__wait">{t('Waiting for :name to start a new game...', { name: game.host })}</p>{/if}
					</div>
				{/if}
			{/if}
			<button type="button" class="ff-mute" onclick={toggleSound} aria-label={soundOn ? t('Sound off') : t('Sound on')}>{@render sprite({ name: soundOn ? 'mute_off' : 'mute_on', x: 0, y: 0, corner: true })}</button>
		</div>
	</div>

	{#if touch && upright && !full && game && game.state !== 'waiting'}<p class="ff-turn">{t('Turn your phone sideways for a bigger restaurant.')}</p>{/if}

	<div class="ff-topbar" bind:clientHeight={barHeight}>
		<button type="button" class="ff-btn" onclick={() => openRules(game?.youAreHost && game.state === 'waiting' ? 'edit' : game ? 'read' : 'help')}>{t('Rules')}</button>
		<button type="button" class="ff-btn" onclick={toggleFull}>{full ? t('Exit full screen') : t('Full screen')}</button>
		{#if game}<button type="button" class="ff-btn ff-btn--stop" disabled={busy} onclick={leave}>{t('Leave the restaurant')}</button>{/if}
	</div>

	{#if problem}<div class="ff-toast" role="alert">{t(problem)}</div>{/if}

	{#if rulesOpen}
		<div class="ff-layer">
			<section class="ff-card ff-card--rules" aria-label={t('Rules')}>
				<header class="ff-card__head">
					<h3>{rulesOpen === 'create' ? t('Create a game') : rulesOpen === 'help' ? t('Fast Food: how to play') : t('Game rules')}</h3>
					<button type="button" class="ff-card__close" onclick={() => (rulesOpen = null)} aria-label={t('Close')}>×</button>
				</header>
				<div class="ff-tabs" role="tablist">
					{#if rulesOpen !== 'help'}<button type="button" role="tab" aria-selected={tab === 'game'} class={[tab === 'game' && 'is-on']} onclick={() => (tab = 'game')}>{t('The game')}</button>{/if}
					<button type="button" role="tab" aria-selected={tab === 'how'} class={[tab === 'how' && 'is-on']} onclick={() => (tab = 'how')}>{t('How to play')}</button>
					<button type="button" role="tab" aria-selected={tab === 'powers'} class={[tab === 'powers' && 'is-on']} onclick={() => (tab = 'powers')}>{t('Power-ups')}</button>
				</div>
				<div class="ff-card__body">
					{#if tab === 'game'}
						{const editable = $derived(rulesOpen === 'create' || rulesOpen === 'edit')}
						<div class="ff-rules__row">
							<span>{t('Tables')}</span>
							<div class="ff-choice">{#each [2, 3] as count (count)}<button type="button" class={['ff-btn', count === draft.tables && 'ff-btn--go']} disabled={!editable} onclick={() => (draft.tables = count)}>{count}</button>{/each}</div>
						</div>
						<div class="ff-rules__row">
							<span>{t('Plates to serve to win')}</span>
							<div class="ff-choice">{#each [3, 4, 5, 6] as count (count)}<button type="button" class={['ff-btn', count === draft.plates && 'ff-btn--go']} disabled={!editable} onclick={() => (draft.plates = count)}>{count}</button>{/each}</div>
						</div>
						<label class="ff-toggle"><input type="checkbox" bind:checked={draft.powers} disabled={!editable} /><span><strong>{t('Power-ups')}</strong><small>{t('Missiles, shields and big parachutes, won with the plates served.')}</small></span></label>
						<label class="ff-toggle"><input type="checkbox" bind:checked={draft.bots} disabled={!editable} /><span><strong>{t('Robots')}</strong><small>{t('The host can fill the free tables with robots.')}</small></span></label>
						<div class="ff-card__actions">
							{#if editable}<button type="button" class="ff-btn ff-btn--go" disabled={busy} onclick={saveRules}>{rulesOpen === 'create' ? t('Create the game') : t('Save')}</button>{:else}<button type="button" class="ff-btn" onclick={() => (rulesOpen = null)}>{t('Close')}</button>{/if}
						</div>
					{:else if tab === 'how'}
						{#each HOW as [image, heading, text] (image)}
							<div class="ff-step"><img src={`${assets}/${image}`} alt="" draggable="false" /><span><strong>{t(heading)}</strong><p>{t(text)}</p></span></div>
						{/each}
						<p>{t('Each plate served safely is a star. The first to fill their stars wins; after five minutes, whoever has the most.')}</p>
					{:else}
						{#each [MISSILE, SHIELD, BIG_PARACHUTE] as held (held)}
							<div class="ff-step"><span class="ff-step__icon">{@render sprite({ name: POWER_BUTTONS[held], x: 0, y: 0, corner: true })}</span><span><strong>{t(powerName(held))}</strong><p>{t(powerText(held))}</p></span></div>
						{/each}
					{/if}
				</div>
			</section>
		</div>
	{:else if view && !game}
		<!-- The lobby: create a game or join one. -->
		<div class="ff-layer">
			<section class="ff-card" aria-label="Fast Food">
				<header class="ff-card__head"><h3>Fast Food</h3></header>
				<div class="ff-card__body">
					<div class="ff-intro"><img src={`${assets}/ff-illustration.png`} alt="" draggable="false" /><span>{t('The diners are starving! Drop their plates from up high and open the parachute as late as you dare: too late and the food is lost. The first to serve all their plates wins.')}</span></div>
					<div class="ff-list">
						{#if view.games.length === 0}<p class="ff-quiet">{t('No game yet: create one and invite your friends or robots.')}</p>{/if}
						{#each view.games as open (open.id)}
							<div class="ff-list__game">
								<span><strong>{t(":name's game", { name: open.host })}</strong><small>{t(':players/:max players · :plates plates', { players: open.players, max: open.maxPlayers, plates: open.rules.plates })}</small></span>
								<button type="button" class="ff-btn ff-btn--go" disabled={busy || open.state !== 'waiting' || open.players >= open.maxPlayers} onclick={() => act('join', { gameId: open.id })}>{open.state === 'waiting' ? t('Join') : t('Playing')}</button>
							</div>
						{/each}
					</div>
					<div class="ff-card__actions">
						<button type="button" class="ff-btn" onclick={() => openRules('help')}>{t('How to play')}</button>
						<button type="button" class="ff-btn ff-btn--go" onclick={() => openRules('create')}>{t('Create a game')}</button>
					</div>
				</div>
			</section>
		</div>
	{:else if game?.state === 'waiting'}
		<!-- The tables: who sits where, the robots, the start. -->
		<div class="ff-layer">
			<section class="ff-card" aria-label={t(":name's game", { name: game.host })}>
				<header class="ff-card__head"><h3>{t("Fast Food · :name's game", { name: game.host })}</h3></header>
				<div class="ff-card__body">
					<div class="ff-list">
						{#each { length: game.rules.tables } as _, seat (seat)}
							{const player = $derived(game.players.find((entry) => entry.seat === seat))}
							<div class={['ff-seat', player?.you && 'is-you']}>
								<span class="ff-seat__chute">{@render sprite({ name: `${skinOf(seat)}parachute_open_2`, x: 0, y: 0, corner: true })}</span>
								<span>{player ? `${player.name}${player.bot ? ` (${t('robot')})` : ''}` : t('Free table')}</span>
							</div>
						{/each}
					</div>
					<p class="ff-quiet">{t('First to serve :n plates wins.', { n: game.rules.plates })}</p>
					<div class="ff-card__actions">
						{#if game.youAreHost}
							{#if game.rules.bots && game.players.length < game.maxPlayers}<button type="button" class="ff-btn" disabled={busy} onclick={() => act('bot')}>{t('Add a robot')}</button>{/if}
							{#if game.players.some((player) => player.bot)}<button type="button" class="ff-btn" disabled={busy} onclick={() => act('bot-remove')}>{t('Remove a robot')}</button>{/if}
							<button type="button" class="ff-btn ff-btn--go" disabled={busy || game.players.length < 2} onclick={() => act('start')}>{t('Start the game!')}</button>
						{:else}
							<span class="ff-quiet">{t('The host starts the game.')}</span>
						{/if}
					</div>
				</div>
			</section>
		</div>
	{:else if !view}
		<div class="ff-layer"><p class="ff-loading">{t('Loading...')}</p></div>
	{/if}
</div>

<style>
	.ff {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		overflow: hidden;
		min-height: 24rem;
		border-radius: 12px;
		background: #0d344d;
		color: #16233a;
		font-family: HabboAirUbuntu, Ubuntu, system-ui, sans-serif;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		-webkit-touch-callout: none;
	}

	/* Fixed over the page as well: an iPhone has no full screen for a page, only this. */
	.ff.is-full {
		position: fixed;
		inset: 0;
		z-index: 2147483000;
		width: 100%;
		height: 100dvh;
		min-height: 0;
		border-radius: 0;
		background: #07131c;
	}

	/* A phone: the lobby and the cards need more room than the small restaurant. */
	.ff:not(.is-full):has(> .ff-layer) {
		min-height: min(36rem, 88svh);
	}

	.ff-stage {
		position: relative;
		flex: none;
	}

	.ff-stage__inner {
		position: absolute;
		top: 0;
		left: 0;
		width: 1920px;
		height: 960px;
		transform-origin: 0 0;
	}

	/* ---- the restaurant ---- */
	.ff-scene {
		position: absolute;
		inset: 0;
		overflow: hidden;
		isolation: isolate;
		user-select: none;
	}

	.ff-scene__bg {
		position: absolute;
		top: 0;
		left: 0;
		width: 1920px;
		height: 960px;
		max-width: none;
		pointer-events: none;
	}

	.ff-scene__logo {
		position: absolute;
		top: 70px;
		left: 717px;
		max-width: none;
		pointer-events: none;
	}

	.ff-scene__illustration {
		position: absolute;
		top: 330px;
		left: 1360px;
		max-width: none;
		pointer-events: none;
	}

	.ff-sprite {
		position: absolute;
		display: block;
		background-repeat: no-repeat;
		pointer-events: none;
	}

	.ff-sprite.is-add {
		mix-blend-mode: plus-lighter;
	}

	.ff-sprite.is-glow {
		opacity: 0.85;
	}

	.ff-sprite.is-star {
		transform: scale(1.3);
		animation: ff-star 0.4s ease-out;
	}

	.ff-sprite.ff-held {
		animation: ff-held 0.8s ease-in-out infinite alternate;
	}

	.ff-name {
		position: absolute;
		top: 12px;
		width: 440px;
		overflow: hidden;
		color: #fff;
		font: 700 25px/32px HabboAirUbuntu, Ubuntu, sans-serif;
		text-align: center;
		text-overflow: ellipsis;
		white-space: nowrap;
		text-shadow:
			0 2px 0 #000,
			0 0 6px rgb(0 0 0 / 0.6);
	}

	.ff-lane.is-you .ff-name {
		color: #ffe873;
	}

	.ff-head {
		position: absolute;
		top: 52px;
		width: 54px;
		height: 62px;
		overflow: hidden;
		border: 2px solid rgb(255 255 255 / 0.8);
		border-radius: 50%;
		background: rgb(13 52 77 / 0.85);
	}

	.ff-head img {
		position: absolute;
		top: 0;
		left: 50%;
		max-width: none;
		image-rendering: pixelated;
		transform: translateX(-50%);
	}

	.ff-countdown {
		position: absolute;
		top: 300px;
		left: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		width: 1920px;
		color: #fff;
		pointer-events: none;
		text-shadow:
			0 4px 0 #0a3550,
			0 0 18px rgb(0 0 0 / 0.6);
	}

	.ff-countdown__title {
		font: 700 56px/64px HabboAirUbuntu, Ubuntu, sans-serif;
	}

	.ff-countdown__number {
		color: #ffe873;
		font: 700 140px/150px HabboAirUbuntu, Ubuntu, sans-serif;
		-webkit-text-stroke: 4px #8a4b00;
	}

	.ff-countdown__hint {
		margin-top: 24px;
		padding: 8px 24px;
		border-radius: 12px;
		background: rgb(0 0 0 / 0.55);
		font: 600 30px/40px HabboAirUbuntu, Ubuntu, sans-serif;
		text-shadow: none;
	}

	.ff-countdown.is-go .ff-countdown__number {
		animation: ff-go 1.2s ease-out both;
	}

	/* ---- the buttons ---- */
	.ff-buttons {
		position: absolute;
		bottom: 18px;
		left: 24px;
		z-index: 3;
		display: flex;
		align-items: flex-end;
		gap: 6px;
	}

	.ff-button1,
	.ff-button2,
	.ff-mute {
		position: relative;
		padding: 0;
		border: none;
		background: transparent;
		cursor: pointer;
		touch-action: manipulation;
	}

	.ff-button1 {
		width: 160px;
		height: 164px;
	}

	.ff-button2 {
		width: 117px;
		height: 118px;
		margin-bottom: 4px;
	}

	.ff-button2:disabled {
		cursor: default;
		opacity: 0.75;
	}

	.ff-button2.is-ready {
		animation: ff-ready 0.7s ease-in-out infinite alternate;
	}

	.ff-mute {
		position: absolute;
		top: 30px;
		left: 30px;
		z-index: 3;
		width: 144px;
		height: 144px;
		transform: scale(0.5);
		transform-origin: 0 0;
	}

	.ff-clock {
		position: absolute;
		top: 46px;
		left: 100px;
		z-index: 3;
		color: #fff;
		font: 700 22px/30px HabboAirUbuntu, Ubuntu, sans-serif;
		text-shadow: 0 2px 0 #000;
	}

	.ff-button1:focus-visible,
	.ff-button2:focus-visible,
	.ff-mute:focus-visible {
		outline: 6px solid #ffb020;
		outline-offset: 4px;
		border-radius: 50%;
	}

	/* ---- the score table ---- */
	.ff-results {
		position: absolute;
		top: 250px;
		left: 751px;
		z-index: 4;
		width: 418px;
		height: 400px;
	}

	.ff-results__body {
		position: absolute;
		top: 64px;
		left: 30px;
		display: flex;
		flex-direction: column;
		gap: 12px;
		width: 358px;
		color: #fff;
	}

	.ff-results__title {
		margin-bottom: 8px;
		color: #ffe873;
		font: 700 26px/32px HabboAirUbuntu, Ubuntu, sans-serif;
		text-align: center;
		text-shadow: 0 2px 0 #0a3550;
	}

	.ff-results__row {
		position: relative;
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 40px;
		padding: 4px 8px;
		border-radius: 8px;
		background: rgb(5 30 48 / 0.55);
		font: 700 18px/22px HabboAirUbuntu, Ubuntu, sans-serif;
	}

	.ff-results__row.is-you {
		background: rgb(242 169 0 / 0.35);
	}

	.ff-results__rank {
		width: 22px;
		color: #ffe873;
	}

	.ff-results__name {
		flex: 1;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.ff-results__stars {
		position: relative;
		width: 126px;
		height: 19px;
	}

	.ff-results__trophy {
		position: absolute;
		top: -2px;
		right: -26px;
		width: 44px;
		height: 101px;
		transform: scale(0.45);
		transform-origin: 0 0;
	}

	.ff-results__actions {
		position: absolute;
		top: 352px;
		left: 0;
		display: flex;
		justify-content: center;
		gap: 12px;
		width: 418px;
	}

	.ff-results__actions .ff-btn {
		min-height: 56px;
		padding: 10px 26px;
		border-width: 3px;
		border-radius: 12px;
		font-size: 22px;
		white-space: nowrap;
	}

	.ff-results__wait {
		position: absolute;
		top: 420px;
		width: 418px;
		color: #fff;
		font: 600 18px HabboAirUbuntu, Ubuntu, sans-serif;
		text-align: center;
		text-shadow: 0 2px 0 #000;
	}

	/* ---- over the restaurant, in page pixels ---- */
	/* Bottom right: the only corner the restaurant leaves free (names on top, the buttons bottom left). */
	/* Above the cards (full screen and leaving stay at hand), which leave it its room. */
	.ff-topbar {
		position: absolute;
		right: 8px;
		bottom: 8px;
		z-index: 7;
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: 6px;
	}

	.ff-turn {
		position: absolute;
		top: 6px;
		left: 50%;
		z-index: 5;
		width: max-content;
		max-width: calc(100% - 16px);
		margin: 0;
		padding: 3px 10px;
		border-radius: 6px;
		background: rgb(0 0 0 / 0.6);
		color: #fff;
		font-size: 0.75rem;
		font-weight: 600;
		text-align: center;
		transform: translateX(-50%);
		pointer-events: none;
	}

	.ff-toast {
		position: absolute;
		bottom: 3.5rem;
		left: 50%;
		z-index: 5;
		padding: 4px 12px;
		border-radius: 6px;
		font-size: 0.8rem;
		transform: translateX(-50%);
		border: 1px solid #8c1c12;
		background: #fde2df;
		color: #8c1c12;
		font-weight: 600;
	}

	.ff-layer {
		position: absolute;
		inset: 0;
		z-index: 6;
		display: grid;
		place-items: center;
		padding: 3rem 0.75rem 3.25rem;
		overflow: auto;
	}

	.ff-loading {
		color: #fff;
		font-weight: 700;
	}

	.ff-card {
		width: min(100%, 31rem);
		max-height: 100%;
		overflow: auto;
		border: 3px solid #1f3550;
		border-radius: 12px;
		background: #fff;
		box-shadow: 0 10px 30px rgb(0 0 0 / 0.35);
	}

	.ff-card--rules {
		width: min(100%, 38rem);
	}

	.ff-card__head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0.5rem 0.8rem;
		background: #1f3550;
		color: #fff;
	}

	.ff-card__head h3 {
		margin: 0;
		font-size: 1rem;
		font-weight: 800;
	}

	.ff-card__close {
		width: 2rem;
		height: 2rem;
		border: none;
		border-radius: 6px;
		background: rgb(255 255 255 / 0.15);
		color: #fff;
		font-size: 1.3rem;
		line-height: 1;
		cursor: pointer;
	}

	.ff-card__body {
		display: flex;
		flex-direction: column;
		gap: 0.7rem;
		padding: 0.8rem;
		font-size: 0.9rem;
	}

	.ff-card__body p {
		margin: 0;
		line-height: 1.45;
	}

	.ff-card__actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: 0.4rem;
	}

	.ff-btn {
		min-height: 2.4rem;
		padding: 0.35rem 0.9rem;
		border: 2px solid #9fb3cf;
		border-radius: 8px;
		background: #eef3fa;
		color: #16233a;
		font: inherit;
		font-weight: 700;
		cursor: pointer;
	}

	.ff-btn:hover:not(:disabled) {
		background: #dfe9f6;
	}

	.ff-btn--go {
		border-color: #1d6b2c;
		background: #36a44b;
		color: #fff;
	}

	.ff-btn--go:hover:not(:disabled) {
		background: #2c8c3f;
	}

	.ff-btn--stop {
		border-color: #8c1c12;
		background: #d9534f;
		color: #fff;
	}

	.ff-btn--stop:hover:not(:disabled) {
		background: #c0392b;
	}

	.ff-btn:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}

	.ff-btn:focus-visible,
	.ff-card__close:focus-visible,
	.ff-tabs button:focus-visible,
	.ff-toggle input:focus-visible {
		outline: 3px solid #ffb020;
		outline-offset: 2px;
	}

	.ff-quiet {
		opacity: 0.7;
	}

	.ff-intro {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		padding: 0.5rem;
		border: 1px solid #c9b48a;
		border-radius: 8px;
		background: #fff8e6;
		line-height: 1.4;
	}

	.ff-intro img {
		width: 4.5rem;
		flex: none;
	}

	.ff-list {
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
	}

	.ff-list__game,
	.ff-seat {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		min-height: 3rem;
		padding: 0.3rem 0.6rem;
		border: 1px solid #c9d6e8;
		border-radius: 8px;
		background: #f6f9fd;
	}

	.ff-list__game > span {
		display: flex;
		flex: 1;
		flex-direction: column;
	}

	.ff-list__game small {
		opacity: 0.75;
	}

	.ff-seat.is-you {
		background: #dcebfb;
		font-weight: 700;
	}

	.ff-seat__chute {
		position: relative;
		flex: none;
		width: 40px;
		height: 39px;
		overflow: hidden;
	}

	.ff-seat__chute :global(.ff-sprite),
	.ff-seat__chute .ff-sprite {
		transform: scale(0.32);
		transform-origin: 0 0;
	}

	.ff-tabs {
		display: flex;
		gap: 0.25rem;
		padding: 0.4rem 0.8rem 0;
		border-bottom: 2px solid #c9d6e8;
	}

	.ff-tabs button {
		padding: 0.4rem 0.8rem;
		border: 2px solid #c9d6e8;
		border-bottom: none;
		border-radius: 8px 8px 0 0;
		background: #eef3fa;
		color: #16233a;
		font: inherit;
		font-weight: 700;
		cursor: pointer;
	}

	.ff-tabs button.is-on {
		background: #fff;
		border-color: #1f3550;
	}

	.ff-rules__row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.4rem;
		font-weight: 700;
	}

	.ff-choice {
		display: flex;
		gap: 0.25rem;
	}

	.ff-choice .ff-btn {
		min-width: 2.6rem;
	}

	.ff-toggle {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		cursor: pointer;
	}

	.ff-toggle input {
		width: 1.2rem;
		height: 1.2rem;
		accent-color: #36a44b;
	}

	.ff-toggle > span {
		display: flex;
		flex-direction: column;
	}

	.ff-toggle small {
		opacity: 0.7;
	}

	.ff-step {
		display: flex;
		align-items: center;
		gap: 0.7rem;
	}

	.ff-step img {
		width: min(40%, 12rem);
		flex: none;
		border-radius: 6px;
		background: #0d344d;
	}

	.ff-step strong {
		display: block;
		margin-bottom: 0.15rem;
		color: #1f3550;
	}

	.ff-step__icon {
		position: relative;
		flex: none;
		width: 96px;
		height: 98px;
	}

	@keyframes ff-star {
		from {
			transform: scale(3);
		}
		to {
			transform: scale(1.3);
		}
	}

	@keyframes ff-held {
		to {
			translate: 0 -6px;
		}
	}

	@keyframes ff-ready {
		to {
			filter: brightness(1.25) drop-shadow(0 0 10px #ffe873);
		}
	}

	@keyframes ff-go {
		from {
			opacity: 1;
			transform: scale(0.6);
		}
		40% {
			transform: scale(1.1);
		}
		to {
			opacity: 0;
			transform: scale(1.3);
		}
	}

	/* A phone sideways: the bar over the restaurant stays small, the tables show under it. */
	@media (max-height: 520px) {
		.ff-topbar .ff-btn {
			min-height: 1.9rem;
			padding: 0.15rem 0.6rem;
			font-size: 0.75rem;
		}

		.ff-topbar {
			right: 4px;
			bottom: 4px;
			gap: 4px;
		}

		.ff-layer {
			padding-bottom: 2.4rem;
		}
	}

	/* A small screen: the buttons go under the restaurant instead of over it. */
	@media (max-width: 640px) {
		.ff:not(.is-full) {
			flex-direction: column;
			justify-content: flex-start;
			min-height: 0;
		}

		/* With a card open the room is taller: the restaurant on top, the buttons at the bottom. */
		.ff:not(.is-full) .ff-stage {
			margin-bottom: auto;
		}

		/* The cards stop above the buttons, which are under the restaurant now. */
		.ff:not(.is-full) .ff-layer {
			bottom: var(--ff-bar);
			padding-bottom: 0.75rem;
		}

		.ff:not(.is-full) .ff-topbar {
			position: static;
			justify-content: center;
			padding: 6px;
		}

		.ff:not(.is-full) .ff-turn {
			position: static;
			max-width: none;
			margin: 0 6px 6px;
			transform: none;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.ff-sprite.is-star,
		.ff-sprite.ff-held,
		.ff-button2.is-ready,
		.ff-countdown.is-go .ff-countdown__number {
			animation: none;
		}
	}
</style>
