<script lang="ts">
	import { onMount } from 'svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { DEFAULT_RULES, PHYSICS, REFUSALS, fastestFlight, fly, type DishView, type GameView, type PlateDropAction, type PlateDropRules, type PlateDropView, type PlayerView, type Power } from './plateDrop';
	import Sprite from './Sprite.svelte';
	import { framesOf, loadSpriteSheet, type SpriteSheet } from './sprites';

	/**
	 * Plate Drop in the browser. The server decides everything (/api/games/plate-drop); this only asks how the game
	 * stands a few times a second, moves the dishes on in between with the game's own rules, and sends the player's
	 * moves. Styled by itself, so it looks the same in every theme and in the game client's window.
	 */
	let { avatarImager, sprites = '/assets/games/plate-drop' }: { avatarImager: string; sprites?: string } = $props();

	// The sprite sheet in `sprites` (sprites.json + its picture), when there is one: the built-in pictures otherwise.
	let sheet = $state<SpriteSheet | null>(null);
	const has = (name: string) => sheet?.frames.has(name) ?? false;
	// Every lane its own colour of parachute and rocket (red, blue, yellow, green, as the lanes): the sheet's L-prefixes.
	const SKINS = ['', 'L5_', 'L15_', 'L10_'];
	const skinOf = (lane: number) => SKINS[lane % SKINS.length];
	const dishKey = (kind: number) => PHYSICS.dishes[kind]?.key ?? 'soup';
	const POWER_SPRITES: Record<Power, [string, string]> = { rocket: ['button2_PU_rocket_normal', 'rocket_small'], shield: ['button2_PU_shield_normal', 'shield_small'], jumbo: ['button2_PU_bigchute_normal', 'big_parachute_small'] };

	const translate = useTranslator();
	const t = $derived(translate());
	const API = '/api/games/plate-drop';

	let view = $state<PlateDropView | null>(null);
	let problem = $state('');
	let busy = $state(false);
	let rules = $state<PlateDropRules>({ ...DEFAULT_RULES });
	// When the last answer arrived and the time now, both on the animation clock: the dishes are drawn in between.
	let answeredAt = $state(0);
	let frame = $state(0);
	// Short words over a player's table ("Perfect!", "Broken!"), by player id.
	let flashes = $state<Record<number, { text: string; kind: string; type: string; dish: number; until: number }>>({});
	// The kind of dish each player last had in the air: what lands on (or breaks on) the plate when it comes down.
	const airKinds = new Map<number, number>();
	let lastSeq = 0;
	let lastGame = 0;
	// In the game client's window: whether that window is open (asked less often while it is closed).
	let shown = $state(true);

	const game = $derived(view?.game ?? null);
	const me = $derived(game?.players.find((player) => player.you) ?? null);
	const playing = $derived(game?.state === 'playing' || game?.state === 'countdown');

	const take = (answer: PlateDropView) => {
		view = answer;
		answeredAt = performance.now();
		frame = answeredAt;
		const current = answer.game;
		if (!current) return;
		if (current.id !== lastGame) {
			lastGame = current.id;
			lastSeq = current.events.reduce((highest, event) => Math.max(highest, event.seq), 0);
			return;
		}
		if (current.state === 'waiting') rules = { ...current.rules };
		for (const event of current.events) {
			if (event.seq <= lastSeq) continue;
			lastSeq = event.seq;
			const word = { perfect: ['Perfect!', 'good'], served: ['Served!', 'good'], broken: ['Broken!', 'bad'], hit: ['Hit!', 'bad'], blocked: ['Blocked!', 'good'] }[event.type as string];
			const who = event.type === 'hit' || event.type === 'blocked' ? event.other : event.player;
			if (word) flashes[who] = { text: word[0], kind: word[1], type: event.type, dish: airKinds.get(who) ?? 0, until: performance.now() + 1100 };
		}
		for (const player of current.players) if (player.dish && player.dish.phase !== 'ready') airKinds.set(player.id, player.dish.kind);
	};

	const ask = async () => {
		try {
			const response = await fetch(API, { headers: { accept: 'application/json' } });
			if (response.ok) take(await response.json());
			else if (response.status === 401) problem = 'Your session has expired. Reload the page and try again.';
		} catch {
			// Asked again in a moment.
		}
	};

	const act = async (action: PlateDropAction, extra: { gameId?: number; rules?: PlateDropRules } = {}) => {
		if (busy && action !== 'drop' && action !== 'chute' && action !== 'power') return;
		busy = true;
		problem = '';
		try {
			const response = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ action, ...extra }) });
			const answer = await response.json().catch(() => null);
			if (response.ok && answer) take(answer);
			else if (response.status === 409 && answer?.refused) {
				problem = REFUSALS[answer.refused] ?? 'Something went wrong.';
				void ask();
			} else if (response.status === 401) problem = 'Your session has expired. Reload the page and try again.';
			else if (response.status !== 429) problem = 'Something went wrong.';
		} catch {
			problem = 'Something went wrong.';
		} finally {
			busy = false;
		}
	};

	/** The one big button: drop the hanging dish, then open its parachute. */
	const move = $derived.by((): 'drop' | 'chute' | null => {
		const dish = me?.dish;
		if (game?.state !== 'playing' || !dish) return null;
		if (dish.phase === 'ready') return dish.readyIn - (frame - answeredAt) <= 0 ? 'drop' : null;
		return dish.phase === 'falling' ? 'chute' : null;
	});

	const press = () => {
		if (move) void act(move);
	};

	const setRules = (change: Partial<PlateDropRules>) => {
		rules = { ...rules, ...change };
		if (game?.youAreHost && game.state === 'waiting') void act('rules', { rules });
	};

	/** Where a dish is right now: the server's answer moved on by the time since. 1 = the sky, 0 = the table. */
	const heightOf = (dish: DishView): number => {
		if (dish.phase === 'ready' || game?.state !== 'playing') return dish.y;
		return fly(PHYSICS.dishes[dish.kind], dish.y, dish.v, frame - answeredAt, dish.phase === 'chute', dish.jumbo).y;
	};

	/** How fast a dish falls right now (heights a second), for the speed lines. */
	const speedOf = (dish: DishView): number => {
		if (dish.phase === 'ready' || game?.state !== 'playing') return 0;
		return fly(PHYSICS.dishes[dish.kind], dish.y, dish.v, frame - answeredAt, dish.phase === 'chute', dish.jumbo).v;
	};

	// The lowest height a parachute may still open at, per dish kind: the top of the red zone in your own lane.
	const lastChances = new Map<string, number>();
	const lastChance = (kind: number, jumbo: boolean): number => {
		const key = `${kind}:${jumbo}`;
		if (!lastChances.has(key)) {
			const dish = PHYSICS.dishes[kind];
			lastChances.set(key, fly(dish, 1, 0, fastestFlight(dish, jumbo).open, false, false).y);
		}
		return lastChances.get(key)!;
	};

	const figure = (player: PlayerView) => `${avatarImager}${player.look}&direction=2&head_direction=2&gesture=sml&size=m`;
	const head = (player: PlayerView) => `${avatarImager}${player.look}&headonly=1&direction=2&head_direction=3&gesture=sml&size=s`;
	const powerName = (power: Power) => ({ rocket: 'Rocket', shield: 'Shield', jumbo: 'Big parachute' })[power];
	const powerHelp = (power: Power) => ({ rocket: 'Shoots the parachute off the leading dish in the air.', shield: 'Stops the next rocket aimed at you.', jumbo: 'Your next parachute brakes much harder.' })[power];
	const nameOf = (id: number | null) => game?.players.find((player) => player.id === id)?.name ?? '';
	const countdown = $derived(game?.state === 'countdown' ? Math.max(1, Math.ceil((game.startsIn - (frame - answeredAt)) / 1000)) : 0);

	onMount(() => {
		let stopped = false;
		let timer: ReturnType<typeof setTimeout>;
		let raf = 0;

		const loop = async () => {
			await ask();
			if (stopped) return;
			// Quick while a game runs, calm in the lobby, slow while nobody looks.
			const wait = playing ? 300 : game ? 900 : shown && !document.hidden ? 2500 : 15_000;
			timer = setTimeout(loop, wait);
		};

		const draw = (now: number) => {
			if (playing) frame = now;
			for (const id of Object.keys(flashes)) if (flashes[Number(id)].until < now) delete flashes[Number(id)];
			raf = requestAnimationFrame(draw);
		};

		const key = (event: KeyboardEvent) => {
			const target = event.target as HTMLElement | null;
			if (!playing || event.repeat || (target && /^(INPUT|SELECT|TEXTAREA|BUTTON|A)$/.test(target.tagName))) return;
			if (event.code === 'Space') {
				event.preventDefault();
				press();
			} else if (event.code === 'KeyE' && me?.power) void act('power');
		};

		// The game client's window says when it opens and closes (client-games.js).
		const message = (event: MessageEvent) => {
			if (event.origin !== window.location.origin || event.source !== window.parent || event.data?.type !== 'octane:games-window') return;
			shown = event.data.open === true;
			if (shown && !playing) {
				clearTimeout(timer);
				void loop();
			}
		};

		void loop();
		raf = requestAnimationFrame(draw);
		void loadSpriteSheet(sprites).then((loaded) => {
			if (!stopped) sheet = loaded;
		});
		window.addEventListener('keydown', key);
		window.addEventListener('message', message);

		return () => {
			stopped = true;
			clearTimeout(timer);
			cancelAnimationFrame(raf);
			window.removeEventListener('keydown', key);
			window.removeEventListener('message', message);
		};
	});
</script>

{#snippet dishArt(kind: number, landed = false)}
	{@const food = `${dishKey(kind)}_${landed ? 3 : 2}`}
	{#if sheet && has(food)}
		<Sprite {sheet} frames={food} />
	{:else if kind === 0}
		<svg viewBox="0 0 48 30" aria-hidden="true"><path d="M17 8c-2-3 2-4 0-7M24 8c-2-3 2-4 0-7M31 8c-2-3 2-4 0-7" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".8" /><ellipse cx="24" cy="13" rx="19" ry="4.5" fill="#f7a53b" stroke="#7b3b12" stroke-width="2" /><path d="M5 13c0 9 8 14 19 14s19-5 19-14" fill="#fff4e0" stroke="#7b3b12" stroke-width="2" stroke-linejoin="round" /><path d="M11 19c4 4 10 5 13 5" fill="none" stroke="#e7cfa7" stroke-width="2" stroke-linecap="round" /></svg>
	{:else if kind === 1}
		<svg viewBox="0 0 48 30" aria-hidden="true"><ellipse cx="24" cy="17" rx="21" ry="10" fill="#e9b25c" stroke="#7b3b12" stroke-width="2" /><ellipse cx="24" cy="16" rx="16.5" ry="7" fill="#e5492d" /><ellipse cx="24" cy="16" rx="13" ry="5" fill="#ffd95c" /><circle cx="17" cy="15" r="2.4" fill="#b5261b" /><circle cx="27" cy="13.5" r="2.4" fill="#b5261b" /><circle cx="30" cy="18" r="2.4" fill="#b5261b" /><circle cx="21" cy="19" r="1.5" fill="#3c8a3a" /></svg>
	{:else if kind === 2}
		<svg viewBox="0 0 48 30" aria-hidden="true"><path d="M7 13C7 5 15 2 24 2s17 3 17 11z" fill="#e9a23f" stroke="#7b3b12" stroke-width="2" stroke-linejoin="round" /><path d="M5 14h38l-3 4-4-2-4 3-4-3-4 3-4-3-4 3-4-2z" fill="#58b24a" stroke="#2c6b27" stroke-width="1.4" stroke-linejoin="round" /><rect x="6" y="18" width="36" height="5" rx="2.5" fill="#6d3418" stroke="#42200f" stroke-width="1.4" /><path d="M7 24h34c0 3-3 5-7 5H14c-4 0-7-2-7-5z" fill="#e9a23f" stroke="#7b3b12" stroke-width="2" stroke-linejoin="round" /><circle cx="18" cy="7" r="1" fill="#fff4d6" /><circle cx="26" cy="5.5" r="1" fill="#fff4d6" /><circle cx="32" cy="8.5" r="1" fill="#fff4d6" /></svg>
	{:else}
		<svg viewBox="0 0 48 30" aria-hidden="true"><circle cx="24" cy="4" r="3" fill="#e5352d" stroke="#8b1712" stroke-width="1.4" /><rect x="8" y="7" width="32" height="21" rx="3" fill="#ffd9e6" stroke="#8b3a5c" stroke-width="2" /><path d="M8 13c4 5 6-1 10 3s6-2 10 2 6-2 12 0V10a3 3 0 0 0-3-3H11a3 3 0 0 0-3 3z" fill="#ff7fa8" /><rect x="8" y="19" width="32" height="3" fill="#c9895c" /></svg>
	{/if}
{/snippet}

{#snippet powerArt(power: Power, small = false)}
	{@const picture = POWER_SPRITES[power][small ? 1 : 0]}
	{#if sheet && has(picture)}
		<Sprite {sheet} frames={picture} />
	{:else if power === 'rocket'}
		<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c4 3 5 8 4 13H8C7 10 8 5 12 2z" fill="#f2f4f8" stroke="#263247" stroke-width="1.6" stroke-linejoin="round" /><circle cx="12" cy="9" r="2" fill="#4aa3e8" stroke="#263247" stroke-width="1.2" /><path d="M8 13l-3 4 3-.5M16 13l3 4-3-.5" fill="#e5352d" stroke="#263247" stroke-width="1.4" stroke-linejoin="round" /><path d="M10 16l2 6 2-6z" fill="#ffb020" /></svg>
	{:else if power === 'shield'}
		<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z" fill="#4aa3e8" stroke="#16365a" stroke-width="1.6" stroke-linejoin="round" /><path d="M8 12l3 3 5-6" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" /></svg>
	{:else}
		<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 11C2 5 7 2 12 2s10 3 10 9c-2-1.5-3.5-1.5-5 0-1.5-1.5-3.5-1.5-5 0-1.5-1.5-3.5-1.5-5 0-1.5-1.5-3-1.5-5 0z" fill="#8e5bd6" stroke="#3b2167" stroke-width="1.6" stroke-linejoin="round" /><path d="M2 11l9 9M22 11l-9 9M12 11v9" stroke="#3b2167" stroke-width="1.2" /><rect x="10" y="19" width="4" height="3" rx="1" fill="#e9a23f" stroke="#3b2167" stroke-width="1" /></svg>
	{/if}
{/snippet}

{#snippet ship()}
	<svg class="pd-ship__art" viewBox="0 0 120 64" aria-hidden="true">
		<path d="M10 18 2 8h12l8 10M10 30 2 40h12l8-10" fill="var(--pd-lane-color)" stroke="#1b2a44" stroke-width="2" stroke-linejoin="round" />
		<ellipse class="pd-ship__prop" cx="4" cy="24" rx="2" ry="9" fill="#d7e3f2" stroke="#1b2a44" stroke-width="1.5" />
		<ellipse cx="62" cy="24" rx="50" ry="18" fill="var(--pd-lane-color)" stroke="#1b2a44" stroke-width="2.5" />
		<path d="M16 22c14 4 76 4 94 0" fill="none" stroke="#fff" stroke-width="4" opacity=".55" />
		<ellipse cx="80" cy="15" rx="18" ry="5" fill="#fff" opacity=".35" />
		<path d="M48 41h28l-4 10H52z" fill="#f2f4f8" stroke="#1b2a44" stroke-width="2" stroke-linejoin="round" />
		<rect x="55" y="43" width="5" height="4" rx="1" fill="#4aa3e8" /><rect x="64" y="43" width="5" height="4" rx="1" fill="#4aa3e8" />
		<path d="M62 51v8" stroke="#1b2a44" stroke-width="2" /><path d="M56 63c0-4 12-4 12 0" fill="none" stroke="#1b2a44" stroke-width="2.5" stroke-linecap="round" />
	</svg>
{/snippet}

{#snippet scenery()}
	<svg class="pd-sun" viewBox="130 -4 80 80" aria-hidden="true"><g><g stroke="#ffd24a" stroke-width="4" stroke-linecap="round" opacity=".7"><path d="M170 8v-8M170 64v8M142 36h-8M198 36h8M150 16l-6-6M190 56l6 6M190 16l6-6M150 56l-6 6" /></g><circle cx="170" cy="36" r="17" fill="#ffe27a" stroke="#ffc21a" stroke-width="3" /></g></svg>
	<svg class="pd-birds" viewBox="26 88 52 30" aria-hidden="true"><g fill="none" stroke="#2b4a6b" stroke-width="2" stroke-linecap="round"><path d="M30 96q5-5 10 0q5-5 10 0" /><path d="M58 112q4-4 8 0q4-4 8 0" /></g></svg>
	<div class="pd-scenery" aria-hidden="true">
		{#each [0, 1, 2] as part (part)}
	<svg class="pd-city" viewBox="0 180 200 110" aria-hidden="true">
		<path d="M0 262c30-18 60-20 90-8s70 10 110-6v52H0z" fill="#bfe1fa" />
		<g fill="#9fcff2">
			<rect x="8" y="226" width="26" height="60" rx="3" /><rect x="38" y="206" width="20" height="80" rx="3" /><path d="M62 236h30v50H62z" /><path d="M62 236l15-12 15 12z" />
			<rect x="104" y="196" width="22" height="90" rx="3" /><rect x="110" y="186" width="10" height="12" /><rect x="130" y="222" width="30" height="64" rx="3" /><rect x="164" y="210" width="28" height="76" rx="3" />
		</g>
		<g fill="#e3f3ff" opacity=".9">
			<rect x="13" y="234" width="5" height="5" /><rect x="23" y="234" width="5" height="5" /><rect x="13" y="246" width="5" height="5" /><rect x="43" y="214" width="4" height="6" /><rect x="50" y="214" width="4" height="6" /><rect x="43" y="228" width="4" height="6" /><rect x="50" y="242" width="4" height="6" />
			<rect x="69" y="244" width="6" height="6" /><rect x="80" y="244" width="6" height="6" /><rect x="109" y="206" width="5" height="5" /><rect x="117" y="206" width="5" height="5" /><rect x="109" y="220" width="5" height="5" /><rect x="117" y="234" width="5" height="5" />
			<rect x="136" y="230" width="6" height="5" /><rect x="148" y="230" width="6" height="5" /><rect x="136" y="244" width="6" height="5" /><rect x="170" y="218" width="5" height="6" /><rect x="180" y="218" width="5" height="6" /><rect x="170" y="232" width="5" height="6" /><rect x="180" y="246" width="5" height="6" />
		</g>
	</svg>
		{/each}
	</div>
{/snippet}

{#snippet robotBody()}
	<svg class="pd-figure" viewBox="0 0 48 84" aria-hidden="true">
		<path d="M12 12c0-8 6-11 12-9 6-2 12 1 12 9z" fill="#fff" stroke="#263247" stroke-width="2" stroke-linejoin="round" /><rect x="12" y="11" width="24" height="5" fill="#fff" stroke="#263247" stroke-width="2" />
		<rect x="10" y="16" width="28" height="22" rx="6" fill="#b9c4d6" stroke="#263247" stroke-width="2" />
		<circle cx="18" cy="26" r="4" fill="#fff" stroke="#263247" stroke-width="1.5" /><circle cx="30" cy="26" r="4" fill="#fff" stroke="#263247" stroke-width="1.5" /><circle cx="18" cy="26" r="1.6" fill="#263247" /><circle cx="30" cy="26" r="1.6" fill="#263247" /><path d="M18 33h12" stroke="#263247" stroke-width="2" stroke-linecap="round" />
		<rect x="20" y="38" width="8" height="4" fill="#8e9bb0" stroke="#263247" stroke-width="1.5" />
		<rect x="9" y="42" width="30" height="30" rx="7" fill="#d3dbe8" stroke="#263247" stroke-width="2" /><rect x="15" y="48" width="18" height="12" rx="3" fill="#fff" stroke="#263247" stroke-width="1.5" /><circle cx="20" cy="54" r="2" fill="#e5352d" /><circle cx="28" cy="54" r="2" fill="#36a44b" />
		<path d="M9 48 3 60M39 48l6 12" stroke="#263247" stroke-width="4" stroke-linecap="round" />
		<rect x="13" y="72" width="8" height="10" rx="2" fill="#8e9bb0" stroke="#263247" stroke-width="1.5" /><rect x="27" y="72" width="8" height="10" rx="2" fill="#8e9bb0" stroke="#263247" stroke-width="1.5" />
	</svg>
{/snippet}

{#snippet splat()}
	<svg class="pd-splat" viewBox="0 0 80 30" aria-hidden="true">
		<path d="M14 22c-8 0-10-6-4-8-4-6 4-10 9-6 2-7 12-8 15-2 5-5 15-3 15 4 7-3 14 2 10 8 7 1 7 8-1 8-3 5-13 4-15 0-5 4-14 4-17-1-5 3-12 1-12-3z" fill="#f0a63b" stroke="#8a4a12" stroke-width="2" stroke-linejoin="round" />
		<path d="M3 10l6 3M74 6l-6 5M40 2v5M20 3l3 5M60 2l-3 6" stroke="#fff" stroke-width="3" stroke-linecap="round" />
		<path d="M4 26l8-3 2 5zM66 27l8-4 1 6z" fill="#fff" stroke="#7d8ba0" stroke-width="1.5" stroke-linejoin="round" />
	</svg>
{/snippet}

{#snippet face(player: PlayerView)}
	{#if player.robot}
		<svg class="pd-face" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2v5" stroke="#263247" stroke-width="2" stroke-linecap="round" /><circle cx="16" cy="3" r="2" fill="#ffb020" /><rect x="5" y="8" width="22" height="19" rx="5" fill="#b9c4d6" stroke="#263247" stroke-width="2" /><circle cx="11.5" cy="16" r="3" fill="#fff" stroke="#263247" stroke-width="1.4" /><circle cx="20.5" cy="16" r="3" fill="#fff" stroke="#263247" stroke-width="1.4" /><circle cx="11.5" cy="16" r="1.2" fill="#263247" /><circle cx="20.5" cy="16" r="1.2" fill="#263247" /><path d="M11 22h10" stroke="#263247" stroke-width="2" stroke-linecap="round" /></svg>
	{:else if player.look}
		<img class="pd-face" src={head(player)} alt="" loading="lazy" />
	{:else}
		<span class="pd-face pd-face--none" aria-hidden="true">{player.name.charAt(0).toUpperCase()}</span>
	{/if}
{/snippet}

{#snippet ruleForm(locked: boolean)}
	<div class="pd-rules">
		<label>
			<span>{t('Dishes to win')}</span>
			<select value={rules.dishes} disabled={locked} onchange={(event) => setRules({ dishes: Number(event.currentTarget.value) })}>
				{#each [3, 4, 5, 6, 7, 8] as amount (amount)}<option value={amount}>{amount}</option>{/each}
			</select>
		</label>
		<label>
			<span>{t('Players')}</span>
			<select value={rules.seats} disabled={locked} onchange={(event) => setRules({ seats: Number(event.currentTarget.value) })}>
				{#each [2, 3, 4] as amount (amount)}<option value={amount}>{amount}</option>{/each}
			</select>
		</label>
		<label class="pd-check"><input type="checkbox" checked={rules.powers} disabled={locked} onchange={(event) => setRules({ powers: event.currentTarget.checked })} /><span>{t('Power-ups')}</span></label>
		<label class="pd-check"><input type="checkbox" checked={rules.robots} disabled={locked} onchange={(event) => setRules({ robots: event.currentTarget.checked })} /><span>{t('Robots allowed')}</span></label>
	</div>
{/snippet}

<div class="pd">
	{#if problem}<p class="pd-problem" role="alert">{t(problem)}</p>{/if}

	{#if !view}
		<p class="pd-quiet">{t('Loading...')}</p>
	{:else if !game}
		<!-- The lobby: start a game or join one that waits for players. -->
		<div class="pd-lobby">
			<section class="pd-panel">
				<h3>{t('New game')}</h3>
				{@render ruleForm(false)}
				<button type="button" class="pd-button pd-button--go" disabled={busy} onclick={() => act('create', { rules })}>{t('Create game')}</button>
			</section>
			<section class="pd-panel">
				<h3>{t('Open games')}</h3>
				{#if view.games.length === 0}
					<p class="pd-quiet">{t('No game is waiting for players. Create one!')}</p>
				{:else}
					<ul class="pd-games">
						{#each view.games as open (open.id)}
							<li>
								<span class="pd-games__host">{open.host}</span>
								<span class="pd-games__info">{open.players}/{open.rules.seats} · {t(':amount dishes', { amount: open.rules.dishes })}</span>
								{#if open.state === 'waiting' && open.players < open.rules.seats}
									<button type="button" class="pd-button" disabled={busy} onclick={() => act('join', { gameId: open.id })}>{t('Join')}</button>
								{:else}
									<span class="pd-games__busy">{open.state === 'waiting' ? t('Full') : t('Playing')}</span>
								{/if}
							</li>
						{/each}
					</ul>
				{/if}
			</section>
		</div>
	{:else if game.state === 'waiting'}
		<div class="pd-lobby">
			<section class="pd-panel">
				<h3>{t('Players')} ({game.players.length}/{game.rules.seats})</h3>
				<ul class="pd-seats">
					{#each game.players as player (player.id)}
						<li class={[player.you && 'is-you']}>{@render face(player)}<span>{player.name}</span>{#if player.robot}<em>{t('Robot')}</em>{/if}</li>
					{/each}
					{#each { length: game.rules.seats - game.players.length } as _, index (index)}
						<li class="is-empty"><span class="pd-face pd-face--none" aria-hidden="true">?</span><span>{t('Waiting for a player...')}</span></li>
					{/each}
				</ul>
				{#if game.youAreHost && game.rules.robots}
					<div class="pd-row">
						<button type="button" class="pd-button" disabled={busy || game.players.length >= game.rules.seats} onclick={() => act('robot')}>+ {t('Robot')}</button>
						<button type="button" class="pd-button" disabled={busy || !game.players.some((player) => player.robot)} onclick={() => act('robot-remove')}>− {t('Robot')}</button>
					</div>
				{/if}
			</section>
			<section class="pd-panel">
				<h3>{t('Game rules')}</h3>
				{@render ruleForm(!game.youAreHost)}
				{#if !game.youAreHost}<p class="pd-quiet">{t(':name starts the game.', { name: game.host })}</p>{/if}
				<div class="pd-row">
					{#if game.youAreHost}<button type="button" class="pd-button pd-button--go" disabled={busy || game.players.length < 2} onclick={() => act('start')}>{t('Start')}</button>{/if}
					<button type="button" class="pd-button" disabled={busy} onclick={() => act('leave')}>{t('Leave')}</button>
				</div>
			</section>
		</div>
	{:else}
		<!-- The game: a strip of sky and a table for every player. -->
		<div class="pd-arena" style:--pd-columns={game.players.length}>
			{#each game.players as player, lane (player.id)}
				{@const flash = flashes[player.id]}
				{@const chute = player.dish?.jumbo && has('pu_big_parachute') ? 'pu_big_parachute' : `${skinOf(lane)}parachute_open_2`}
				{@const height = player.dish ? heightOf(player.dish) : 0}
				<div class={['pd-lane', player.you && 'is-you', game.winner === player.id && 'is-winner']}>
					<div class="pd-lane__head">
						{@render face(player)}
						<span class="pd-lane__name">{player.name}</span>
						{#if player.shield}<span class="pd-lane__shield" title={t('Shield')}>{@render powerArt('shield', true)}</span>{/if}
					</div>
					<div class="pd-sky">
						{@render scenery()}
						<span class="pd-cloud pd-cloud--a"></span><span class="pd-cloud pd-cloud--b"></span><span class="pd-cloud pd-cloud--c"></span>
						<div class="pd-ship">{@render ship()}</div>
						<div class="pd-air">
							{#if player.you && player.dish && (player.dish.phase === 'ready' || player.dish.phase === 'falling') && game.state === 'playing'}
								<div class="pd-danger" style:height={`calc(${lastChance(player.dish.kind, player.dish.jumbo)} * (100% - 5.5rem) + 2.5rem)`}></div>
							{/if}
							{#if player.dish}
								<div class={['pd-dish', `is-${player.dish.phase}`, player.dish.jumbo && 'is-jumbo', speedOf(player.dish) > 0.75 && 'is-fast']} style:top={`calc(${1 - height} * (100% - 5.5rem))`}>
									{#if sheet && has(chute)}
										<span class="pd-chute pd-chute--sprite"><Sprite {sheet} frames={chute} /></span>
									{:else}
									<svg class="pd-chute" viewBox="0 0 60 44" aria-hidden="true"><path d="M2 22C2 9 15 2 30 2s28 7 28 20c-5-3-9-3-14 0-5-3-9-3-14 0-5-3-9-3-14 0-5-3-9-3-14 0z" fill="var(--pd-lane-color)" stroke="#1b2a44" stroke-width="2" stroke-linejoin="round" /><path d="M16 22c0-10 6-18 14-20M44 22c0-10-6-18-14-20" fill="none" stroke="#fff" stroke-width="3" opacity=".5" /><path d="M2 22l24 21M58 22L34 43M30 22v21M16 22l12 21M44 22L32 43" stroke="#1b2a44" stroke-width="1" fill="none" /></svg>
									{/if}
									<span class="pd-dish__food">{@render dishArt(player.dish.kind)}</span>
									{#if sheet && flash?.type === 'hit' && has('explosion_1')}<span class="pd-boom"><Sprite {sheet} frames={framesOf(sheet, 'explosion_')} fps={24} /></span>{/if}
									{#if sheet && flash?.type === 'blocked' && has('shield_1')}<span class="pd-bubble"><Sprite {sheet} frames={framesOf(sheet, 'shield_')} fps={8} loop /></span>{/if}
								</div>
							{/if}
						</div>
						{#each game.rockets.filter((rocket) => rocket.to === player.id) as rocket (rocket.from)}
							{@const missile = `${skinOf(game.players.findIndex((each) => each.id === rocket.from))}missile`}
							<span class="pd-rocket" style:animation-duration={`${PHYSICS.rocketFlightMs}ms`}>{#if sheet && has(missile)}<Sprite {sheet} frames={missile} />{:else}{@render powerArt('rocket')}{/if}</span>
						{/each}
						<div class="pd-ground">
							<span class="pd-chef">
								{#if player.robot}{@render robotBody()}{:else if player.look}<img class="pd-figure" src={figure(player)} alt="" loading="lazy" />{/if}
							</span>
							<span class="pd-tabletop"></span>
							<span class="pd-cloth"></span>
							<span class="pd-stack" aria-hidden="true">{#each { length: Math.min(player.served, 8) } as _, index (index)}<i></i>{/each}</span>
							<span class="pd-plate">
								{#if flash?.type === 'broken'}{@const crash = framesOf(sheet, `${dishKey(flash.dish)}_crash_`)}{#if sheet && crash.length}<span class="pd-crash"><Sprite {sheet} frames={crash} fps={20} /></span>{:else}{@render splat()}{/if}{:else if flash && (flash.type === 'served' || flash.type === 'perfect')}<span class="pd-landed">{@render dishArt(flash.dish, true)}</span>{#if flash.type === 'perfect'}<span class="pd-sparkle" aria-hidden="true">✦ ✦ ✦</span>{/if}{/if}
							</span>
						</div>
						{#if flash}<span class={['pd-flash', `is-${flash.kind}`]}>{t(flash.text)}</span>{/if}
					</div>
					<div class="pd-score" aria-label={t(':served of :total served', { served: player.served, total: game.rules.dishes })}>
						{#each { length: game.rules.dishes } as _, index (index)}<i class={[index < player.served && 'is-done']}></i>{/each}
					</div>
				</div>
			{/each}

			{#if game.state === 'countdown'}<div class="pd-over"><span class="pd-count">{countdown}</span></div>{/if}
			{#if game.state === 'finished'}
				<div class="pd-over">
					<div class="pd-result">
						<strong>{game.winner === me?.id ? t('You win!') : t(':name wins!', { name: nameOf(game.winner) })}</strong>
						<div class="pd-row">
							{#if game.youAreHost}<button type="button" class="pd-button pd-button--go" disabled={busy} onclick={() => act('again')}>{t('Play again')}</button>{/if}
							<button type="button" class="pd-button" disabled={busy} onclick={() => act('leave')}>{t('Leave')}</button>
						</div>
						{#if !game.youAreHost}<p>{t('Waiting for :name to start a new game...', { name: game.host })}</p>{/if}
					</div>
				</div>
			{/if}
		</div>

		{#if game.state !== 'finished'}
			<div class="pd-controls">
				<button type="button" class={['pd-big', move === 'chute' && 'is-chute']} disabled={!move} onclick={press}>
					{move === 'chute' ? t('Open parachute') : t('Drop')}
					<small>{t('Space bar')}</small>
				</button>
				{#if game.rules.powers}
					<button type="button" class="pd-power" disabled={!me?.power || game.state !== 'playing'} onclick={() => act('power')} title={me?.power ? t(powerHelp(me.power)) : t('Land a dish at the very last moment to win a power-up.')}>
						{#if me?.power}{@render powerArt(me.power)}<span>{t(powerName(me.power))}</span>{:else}<span class="pd-power__none">{t('No power-up')}</span>{/if}
						<small>E</small>
					</button>
				{/if}
				<button type="button" class="pd-button pd-leave" disabled={busy} onclick={() => act('leave')}>{t('Leave')}</button>
			</div>
		{/if}
	{/if}
</div>

<style>
	.pd {
		--pd-ink: #16233a;
		color: var(--pd-ink);
		font-size: 0.95rem;
	}

	.pd-problem {
		margin: 0 0 0.75rem;
		padding: 0.6rem 0.8rem;
		border: 2px solid #b3261e;
		border-radius: 8px;
		background: #fde7e5;
		color: #7a1610;
		font-weight: 600;
	}

	.pd-quiet {
		margin: 0.5rem 0;
		opacity: 0.75;
	}

	.pd-lobby {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr));
		gap: 1rem;
	}

	.pd-panel {
		padding: 1rem;
		border: 2px solid #c9d6e8;
		border-radius: 12px;
		background: #fff;
	}

	.pd-panel h3 {
		margin: 0 0 0.75rem;
		font-size: 1.05rem;
		font-weight: 800;
	}

	.pd-rules {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.6rem 0.8rem;
		margin-bottom: 0.9rem;
	}

	.pd-rules label {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		font-weight: 600;
		font-size: 0.85rem;
	}

	.pd-rules select {
		min-height: 2.5rem;
		padding: 0.3rem 0.5rem;
		border: 2px solid #c9d6e8;
		border-radius: 8px;
		background: #fff;
		color: var(--pd-ink);
		font: inherit;
	}

	.pd-rules .pd-check {
		flex-direction: row;
		align-items: center;
		gap: 0.45rem;
		min-height: 2rem;
	}

	.pd-rules input {
		width: 1.15rem;
		height: 1.15rem;
		accent-color: #2f7fd1;
	}

	.pd-row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-top: 0.75rem;
	}

	.pd-button {
		min-height: 2.6rem;
		padding: 0.45rem 1rem;
		border: 2px solid #9fb3cf;
		border-radius: 9px;
		background: #eef3fa;
		color: var(--pd-ink);
		font: inherit;
		font-weight: 700;
		cursor: pointer;
	}

	.pd-button:hover:not(:disabled) {
		background: #dfe9f6;
	}

	.pd-button--go {
		border-color: #1d6b2c;
		background: #36a44b;
		color: #fff;
	}

	.pd-button--go:hover:not(:disabled) {
		background: #2c8c3f;
	}

	.pd button:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.pd button:focus-visible,
	.pd select:focus-visible,
	.pd input:focus-visible {
		outline: 3px solid #ffb020;
		outline-offset: 2px;
	}

	.pd-games,
	.pd-seats {
		display: grid;
		gap: 0.45rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.pd-games li,
	.pd-seats li {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		min-height: 3rem;
		padding: 0.3rem 0.6rem;
		border-radius: 9px;
		background: #f1f5fb;
	}

	.pd-games__host {
		font-weight: 700;
	}

	.pd-games__info {
		flex: 1;
		opacity: 0.75;
		font-size: 0.85rem;
	}

	.pd-games__busy {
		opacity: 0.7;
		font-size: 0.85rem;
	}

	.pd-seats li.is-you {
		background: #dcebfb;
		font-weight: 700;
	}

	.pd-seats li.is-empty {
		opacity: 0.6;
	}

	.pd-seats em {
		margin-left: auto;
		font-size: 0.8rem;
		opacity: 0.7;
	}

	.pd-face {
		flex: none;
		width: 2.25rem;
		height: 2.25rem;
		object-fit: contain;
		image-rendering: pixelated;
	}

	.pd-face--none {
		display: grid;
		place-items: center;
		border-radius: 50%;
		background: #c9d6e8;
		font-weight: 800;
	}

	/* ---- the game ---- */
	.pd-arena {
		position: relative;
		display: grid;
		grid-template-columns: repeat(var(--pd-columns), minmax(0, 1fr));
		gap: 0.4rem;
		height: clamp(21rem, 62vh, 34rem);
	}

	.pd-lane {
		--pd-lane-color: #f25f4c;
		display: flex;
		flex-direction: column;
		min-width: 0;
		overflow: hidden;
		border: 3px solid #1b2a44;
		border-radius: 12px;
		background: #fff;
	}

	.pd-lane:nth-child(2) {
		--pd-lane-color: #3da5f4;
	}

	.pd-lane:nth-child(3) {
		--pd-lane-color: #f7c531;
	}

	.pd-lane:nth-child(4) {
		--pd-lane-color: #5ccb6b;
	}

	.pd-lane.is-you {
		border-color: #ffb020;
		box-shadow: 0 0 0 2px #ffb020;
	}

	.pd-lane__head {
		display: flex;
		align-items: center;
		gap: 0.3rem;
		padding: 0.15rem 0.35rem;
		background: var(--pd-lane-color);
		color: #14213a;
		font-weight: 800;
		font-size: 0.85rem;
	}

	.pd-lane__head .pd-face {
		width: 1.9rem;
		height: 1.9rem;
	}

	.pd-lane__name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.pd-lane__shield :global(svg) {
		display: block;
		width: 1.3rem;
		height: 1.3rem;
	}

	.pd-sky {
		position: relative;
		container-type: size;
		flex: 1;
		min-height: 0;
		overflow: hidden;
		background: linear-gradient(180deg, #4fb2fb 0%, #8fd0ff 45%, #d4eeff 80%, #eef8ff 100%);
	}

	.pd-scenery {
		position: absolute;
		inset: auto 0 2.4rem;
		display: flex;
		justify-content: center;
		height: 6.5rem;
		overflow: hidden;
	}

	.pd-city {
		flex: none;
		width: auto;
		height: 100%;
		aspect-ratio: 200 / 110;
	}

	.pd-sun {
		position: absolute;
		top: 0.4rem;
		right: 0.3rem;
		width: 3.4rem;
		height: 3.4rem;
		animation: pd-spin 30s linear infinite;
	}

	.pd-birds {
		position: absolute;
		top: 22%;
		left: 12%;
		width: 4.6rem;
		height: 2.6rem;
		animation: pd-flap 0.9s ease-in-out infinite alternate;
	}

	.pd-cloud {
		position: absolute;
		left: 0;
		width: 3.2rem;
		height: 1.1rem;
		border-radius: 999px;
		background: #fff;
		opacity: 0.85;
		box-shadow:
			0.9rem -0.45rem 0 0.1rem #fff,
			1.8rem -0.1rem 0 -0.05rem #fff;
		animation: pd-drift 38s linear infinite;
	}

	.pd-cloud--a {
		top: 24%;
		animation-delay: -6s;
	}

	.pd-cloud--b {
		top: 46%;
		scale: 0.75;
		animation-duration: 52s;
		animation-delay: -30s;
	}

	.pd-cloud--c {
		top: 12%;
		scale: 0.55;
		opacity: 0.7;
		animation-duration: 64s;
		animation-delay: -44s;
	}

	.pd-ship {
		position: absolute;
		top: 0.2rem;
		left: 50%;
		z-index: 2;
		width: 5.6rem;
		margin-left: -2.8rem;
		animation: pd-bob 2.4s ease-in-out infinite alternate;
	}

	.pd-ship__art {
		display: block;
		width: 100%;
		height: auto;
	}

	.pd-ship__prop {
		transform-origin: 4px 24px;
		animation: pd-prop 0.18s linear infinite;
	}

	/* The dish falls from just under the ship onto the plate. */
	.pd-air {
		position: absolute;
		inset: 0.1rem 0 2.6rem;
		z-index: 3;
	}

	.pd-danger {
		position: absolute;
		inset: auto 0 0;
		border-top: 2px dashed rgb(229 53 45 / 0.75);
		background: linear-gradient(180deg, rgb(229 53 45 / 0.16), rgb(229 53 45 / 0.05));
		pointer-events: none;
	}

	.pd-dish {
		position: absolute;
		left: 50%;
		display: flex;
		flex-direction: column;
		align-items: center;
		width: 4rem;
		height: 5.5rem;
		margin-left: -2rem;
		will-change: top;
	}

	.pd-chute {
		width: 4rem;
		height: 3rem;
		transform-origin: 50% 100%;
		transition:
			transform 140ms ease-out,
			opacity 140ms ease-out;
	}

	.pd-chute--sprite {
		display: block;
	}

	.pd-chute--sprite :global(svg),
	.pd-rocket :global(svg),
	.pd-crash :global(svg),
	.pd-boom :global(svg),
	.pd-bubble :global(svg) {
		display: block;
		width: 100%;
		height: 100%;
	}

	/* With a sprite sheet: its explosion when a rocket hits, its bubble when a shield stops one, its crash on the plate. */
	.pd-boom,
	.pd-bubble {
		position: absolute;
		left: 50%;
		bottom: -0.5rem;
		z-index: 3;
		width: 6rem;
		height: 5rem;
		margin-left: -3rem;
		pointer-events: none;
	}

	.pd-bubble {
		width: 4.4rem;
		height: 4.4rem;
		margin-left: -2.2rem;
		opacity: 0.8;
	}

	.pd-crash {
		position: absolute;
		bottom: -1rem;
		left: 50%;
		width: 7rem;
		height: 4.4rem;
		margin-left: -3.5rem;
	}

	.pd-dish.is-ready .pd-chute,
	.pd-dish.is-falling .pd-chute {
		transform: scale(0.25, 0.1);
		opacity: 0;
	}

	.pd-dish.is-torn .pd-chute {
		transform: translate(1.6rem, -1.2rem) rotate(50deg) scale(0.7);
		opacity: 0;
		transition-duration: 500ms;
	}

	.pd-dish.is-jumbo.is-chute .pd-chute {
		transform: scale(1.45);
	}

	.pd-dish.is-ready .pd-dish__food {
		animation: pd-sway 1.2s ease-in-out infinite alternate;
	}

	.pd-dish__food {
		position: relative;
		width: 3.4rem;
		height: 2.5rem;
		filter: drop-shadow(0 2px 0 rgb(0 0 0 / 0.18));
	}

	.pd-dish__food :global(svg),
	.pd-landed :global(svg) {
		display: block;
		width: 100%;
		height: 100%;
	}

	/* Speed lines over a dish that falls fast. */
	.pd-dish.is-fast .pd-dish__food::before {
		position: absolute;
		bottom: 100%;
		left: 10%;
		width: 80%;
		height: 2.2rem;
		background: repeating-linear-gradient(90deg, transparent 0 0.35rem, rgb(255 255 255 / 0.85) 0.35rem 0.5rem, transparent 0.5rem 0.8rem);
		mask-image: linear-gradient(0deg, #000, transparent);
		content: '';
	}

	.pd-rocket {
		position: absolute;
		left: 0;
		bottom: 2.6rem;
		z-index: 4;
		width: 1.8rem;
		height: 1.8rem;
		animation: pd-rocket linear forwards;
	}

	.pd-rocket :global(svg) {
		display: block;
		width: 100%;
		height: 100%;
		transform: rotate(35deg);
	}

	/* The player behind the table, the table and the plate. */
	.pd-ground {
		position: absolute;
		inset: auto 0 0;
		height: 2.6rem;
		z-index: 2;
	}

	.pd-chef {
		position: absolute;
		bottom: 1.2rem;
		left: 5%;
		width: 3.4rem;
		height: 5.8rem;
	}

	.pd-figure {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: contain;
		object-position: 50% 100%;
		image-rendering: pixelated;
	}

	.pd-tabletop {
		position: absolute;
		inset: 0 0 auto;
		height: 0.9rem;
		border-top: 2px solid #5b3315;
		background: linear-gradient(180deg, #c98b4f, #a8693a);
	}

	.pd-cloth {
		position: absolute;
		inset: 0.7rem 0 0;
		border-top: 2px solid #8b1712;
		background: repeating-conic-gradient(#e5352d 0 25%, #fff 0 50%) 0 0 / 1rem 1rem;
		mask-image: radial-gradient(circle at 0.5rem 100%, transparent 0.32rem, #000 0.34rem);
		mask-size: 1rem 100%;
		mask-position: 0 0.2rem;
		mask-repeat: repeat-x;
	}

	.pd-plate {
		position: absolute;
		top: -0.35rem;
		left: 50%;
		width: 4.2rem;
		height: 1rem;
		margin-left: -2.1rem;
		border: 2px solid #8e9bb0;
		border-radius: 50%;
		background: radial-gradient(ellipse at 50% 40%, #fff 45%, #e4eaf2 46%);
	}

	.pd-landed {
		position: absolute;
		bottom: 0.3rem;
		left: 50%;
		width: 3.4rem;
		height: 2.5rem;
		margin-left: -1.7rem;
		animation: pd-land 300ms ease-out;
	}

	.pd-splat {
		position: absolute;
		bottom: -0.3rem;
		left: 50%;
		width: 5rem;
		height: 1.9rem;
		margin-left: -2.5rem;
		animation: pd-splash 260ms ease-out;
	}

	.pd-sparkle {
		position: absolute;
		bottom: 2.6rem;
		left: 50%;
		color: #ffc21a;
		font-size: 1rem;
		letter-spacing: 0.3rem;
		white-space: nowrap;
		text-shadow: 0 0 4px #fff;
		transform: translateX(-50%);
		animation: pd-pop 1.1s ease-out forwards;
	}

	.pd-stack {
		position: absolute;
		right: 6%;
		bottom: 1.6rem;
		display: flex;
		flex-direction: column-reverse;
	}

	.pd-stack i {
		display: block;
		width: 1.9rem;
		height: 0.42rem;
		margin-top: -0.12rem;
		border: 1.5px solid #8e9bb0;
		border-radius: 50%;
		background: #fff;
	}

	.pd-flash {
		position: absolute;
		left: 50%;
		bottom: 4.6rem;
		z-index: 5;
		padding: 0.15rem 0.55rem;
		border: 2px solid #1b2a44;
		border-radius: 999px;
		background: #fff;
		font-weight: 800;
		font-size: 0.85rem;
		white-space: nowrap;
		transform: translateX(-50%);
		animation: pd-pop 1.1s ease-out forwards;
	}

	.pd-flash.is-good {
		background: #d8f6dc;
		color: #14561f;
	}

	.pd-flash.is-bad {
		background: #fde0dd;
		color: #7a1610;
	}

	.pd-score {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.2rem;
		padding: 0.3rem;
		border-top: 2px solid #1b2a44;
		background: #6b4325;
	}

	.pd-score i {
		width: 0.8rem;
		height: 0.8rem;
		border: 2px solid #3f2613;
		border-radius: 50%;
		background: #5f3c22;
	}

	.pd-score i.is-done {
		background: #ffd95c;
		box-shadow: 0 0 4px #ffd95c;
	}

	.pd-over {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		padding: 1rem;
		border-radius: 12px;
		background: rgb(13 26 48 / 0.55);
	}

	.pd-count {
		color: #fff;
		font-size: 5rem;
		font-weight: 900;
		text-shadow: 0 4px 0 rgb(0 0 0 / 0.35);
	}

	.pd-result {
		max-width: 100%;
		padding: 1.1rem 1.3rem;
		border: 3px solid #1b2a44;
		border-radius: 14px;
		background: #fff;
		text-align: center;
	}

	.pd-result strong {
		display: block;
		font-size: 1.4rem;
		overflow-wrap: anywhere;
	}

	.pd-result .pd-row {
		justify-content: center;
	}

	.pd-result p {
		margin: 0.6rem 0 0;
		opacity: 0.75;
	}

	.pd-controls {
		display: flex;
		flex-wrap: wrap;
		align-items: stretch;
		gap: 0.5rem;
		margin-top: 0.6rem;
	}

	.pd-big {
		flex: 1 1 12rem;
		min-height: 4rem;
		border: 3px solid #8b1712;
		border-radius: 12px;
		background: #e5352d;
		color: #fff;
		font: inherit;
		font-size: 1.25rem;
		font-weight: 900;
		cursor: pointer;
		touch-action: manipulation;
	}

	.pd-big.is-chute {
		border-color: #16365a;
		background: #2f7fd1;
	}

	.pd-big small,
	.pd-power small {
		display: block;
		font-size: 0.7rem;
		font-weight: 600;
		opacity: 0.8;
	}

	.pd-power {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		min-width: 7rem;
		min-height: 4rem;
		padding: 0.25rem 0.6rem;
		border: 3px solid #3b2167;
		border-radius: 12px;
		background: #efe6fb;
		color: var(--pd-ink);
		font: inherit;
		font-weight: 800;
		font-size: 0.85rem;
		cursor: pointer;
		touch-action: manipulation;
	}

	.pd-power :global(svg) {
		width: 1.6rem;
		height: 1.6rem;
	}

	.pd-power__none {
		font-weight: 600;
		opacity: 0.7;
	}

	.pd-leave {
		align-self: center;
	}

	@keyframes pd-spin {
		to {
			transform: rotate(360deg);
		}
	}

	@keyframes pd-flap {
		from {
			transform: scaleY(1);
		}
		to {
			transform: scaleY(0.6);
		}
	}

	@keyframes pd-drift {
		from {
			translate: -4rem 0;
		}
		to {
			translate: calc(100cqw + 2rem) 0;
		}
	}

	@keyframes pd-bob {
		from {
			transform: translateY(0) rotate(-1.5deg);
		}
		to {
			transform: translateY(0.3rem) rotate(1.5deg);
		}
	}

	@keyframes pd-prop {
		from {
			transform: scaleY(1);
		}
		to {
			transform: scaleY(-1);
		}
	}

	@keyframes pd-land {
		from {
			transform: translateY(-0.6rem) scale(1.1, 0.85);
		}
		to {
			transform: none;
		}
	}

	@keyframes pd-splash {
		from {
			transform: scale(0.3, 0.6);
		}
		to {
			transform: none;
		}
	}

	@keyframes pd-sway {
		from {
			transform: rotate(-5deg);
		}
		to {
			transform: rotate(5deg);
		}
	}

	@keyframes pd-rocket {
		from {
			transform: translate(0, 0);
			opacity: 1;
		}
		to {
			transform: translate(calc(50cqw - 0.9rem), -60cqh);
			opacity: 0.9;
		}
	}

	@keyframes pd-pop {
		0% {
			transform: translate(-50%, 0.6rem) scale(0.7);
			opacity: 0;
		}
		15% {
			transform: translate(-50%, 0) scale(1.08);
			opacity: 1;
		}
		75% {
			opacity: 1;
		}
		100% {
			transform: translate(-50%, -1rem) scale(1);
			opacity: 0;
		}
	}

	@media (max-width: 30rem) {
		.pd-arena {
			gap: 0.2rem;
			height: clamp(19rem, 56vh, 28rem);
		}

		.pd-lane {
			border-width: 2px;
		}

		.pd-lane__head .pd-face {
			display: none;
		}

		.pd-lane__head {
			font-size: 0.72rem;
			min-height: 1.6rem;
		}

		.pd-dish {
			transform: scale(0.8);
			transform-origin: 50% 100%;
		}

		.pd-chef {
			left: 2%;
			width: 2.4rem;
			height: 4rem;
		}

		.pd-stack {
			right: 2%;
		}

		.pd-stack i {
			width: 1.4rem;
		}

		.pd-plate {
			width: 3.4rem;
			margin-left: -1.7rem;
		}

		.pd-ship {
			width: 4.4rem;
			margin-left: -2.2rem;
		}

		.pd-sun {
			width: 2rem;
			height: 2rem;
			top: 2.4rem;
		}

		.pd-birds {
			display: none;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.pd-dish.is-ready .pd-dish__food,
		.pd-sun,
		.pd-birds,
		.pd-cloud,
		.pd-ship,
		.pd-ship__prop {
			animation: none;
		}

		.pd-chute {
			transition: none;
		}
	}
</style>
