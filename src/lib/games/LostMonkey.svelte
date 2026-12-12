<script lang="ts">
	import { onMount } from 'svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { enterFull, exitFull, type FullMode } from './fullscreen';
	import { LOSTMONKEY_FURNI, LOSTMONKEY_LEVELS, LOSTMONKEY_PET, LOSTMONKEY_NAME, LOSTMONKEY_REFUSALS, lostMonkeyBadge, type LostMonkeyAction, type LostMonkeyGame, type LostMonkeyIslandView, type LostMonkeyScoreNote } from './lostMonkey';
	import BananaDrama from './lostmonkey/BananaDrama.svelte';
	import CopyWriter from './lostmonkey/CopyWriter.svelte';
	import JungleJam from './lostmonkey/JungleJam.svelte';
	import type { IslandPlay } from './lostmonkey/replay';
	import MonkeyPet from './lostmonkey/MonkeyPet.svelte';
	import { petDirection, petPostureMs, type PetDirection } from './lostmonkey/pet';
	import { lostMonkeySheet } from './lostmonkey/sheet';
	import './lostmonkey/lostmonkey.css';

	/**
	 * Lost Monkey in the browser, ported from the hotel client (Octane LostMonkeyView): the monkey's island with the
	 * game's own pictures. Click on the island to walk your monkey there; click a thing to use it: pick the banana
	 * trees, the TV, the shower and the toilet, the hammock to sleep, the machine to buy bananas, the workbench where
	 * the rocket is built part by part, and the three START signs of the island's games (Jungle Jam, Banana Drama, Copy
	 * Writer with others). Click your monkey to feed him. The island is kept by the server (/api/games/lostmonkey).
	 * The monkey on the island is the hotel's pet "monkey" (its .hab bundle, as Octane's renderer draws it): it walks
	 * in eight directions, eats, sleeps in the hammock, and shows a need that runs low over its head.
	 */
	let { assets = '/assets/games/lostmonkey' }: { assets?: string } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const sheet = $derived(lostMonkeySheet(assets));
	const API = '/api/games/lostmonkey';

	/** The island (lm-island-map.jpg): 1024 x 1024, the things on it at their foot. */
	const MAP = 1024;
	const WALK_SPEED = 170;
	/** The monkey is the hotel's pet "monkey" (size 64), drawn this much bigger on the island. */
	const PET_SCALE = 2;
	/** Its gesture for a need under this (the lowest first), or for its mood: over its head now and then. */
	const NEED_LOW = 30;
	const NEED_GESTURES = { hunger: 'hng', energy: 'trd', hygiene: 'thr', fun: 'plf' } as const;

	type Place = 'tree0' | 'tree1' | 'tree2' | 'tv' | 'toilet' | 'shower' | 'hammock' | 'vending' | 'rocket' | 'copywriter' | 'junglejam' | 'bananadrama' | 'chest';

	const PLACES: Record<Place, { x: number; y: number }> = {
		tree0: { x: 330, y: 500 },
		tree1: { x: 190, y: 650 },
		tree2: { x: 650, y: 610 },
		tv: { x: 470, y: 560 },
		toilet: { x: 95, y: 470 },
		shower: { x: 330, y: 330 },
		hammock: { x: 170, y: 900 },
		vending: { x: 740, y: 370 },
		rocket: { x: 850, y: 770 },
		copywriter: { x: 560, y: 800 },
		junglejam: { x: 420, y: 930 },
		bananadrama: { x: 300, y: 790 },
		/** On the beach, clear of the palms and of the rocket's top. */
		chest: { x: 800, y: 560 }
	};

	const DECOR = [
		{ name: 'parasol', x: 690, y: 960 },
		{ name: 'totem', x: 640, y: 440 },
		{ name: 'palm2', x: 40, y: 560 },
		{ name: 'crates', x: 260, y: 470 }
	];

	/** A name to start from in the first window (the player can change it). */
	const NAMES = ['Bongo', 'Coco', 'Kiki', 'Momo', 'Banjo', 'Pippo', 'Lulu', 'Nino'];

	const NEEDS = [
		{ key: 'hunger', label: 'Hunger', colour: '#e94fe0' },
		{ key: 'energy', label: 'Energy', colour: '#ff8a3c' },
		{ key: 'hygiene', label: 'Hygiene', colour: '#8ee63c' },
		{ key: 'fun', label: 'Fun', colour: '#38c8f2' }
	] as const;

	const MOODS = ['Very happy', 'Happy', 'So-so', 'Sad', 'Miserable'];

	const STORY = [
		{ image: 'lm-story-a26.jpg', text: 'Three, two, one... lift-off! The rocket leaves the island in a cloud of smoke!' },
		{ image: 'lm-story-a30.jpg', text: 'Up, up and away! Your monkey sees the whole world from up there.' },
		{ image: 'lm-story-a23.jpg', text: 'A soft landing... and a well-earned rest. Back to the island to build the next one!' }
	];

	let island = $state<LostMonkeyIslandView | null>(null);
	let problem = $state('');
	let busy = $state(false);
	let monkey = $state({ x: 560, y: 680, direction: 3 as PetDirection, walking: false });
	/** What the monkey is doing for a moment (eat, jmp…), a posture of the pet, then back to standing. */
	let act = $state('');
	let actTimer: ReturnType<typeof setTimeout> | undefined;
	/** A second count, for the gestures that come and go. */
	let seconds = $state(0);
	let bubble = $state('');
	let panel = $state<'shop' | 'rocket' | 'badges' | null>(null);
	/** The levels just reached and the furni just given, whose badges and furni the hotel just gave (a window says so). */
	let levelUp = $state<number[]>([]);
	let newFurni = $state<string[]>([]);
	let screen = $state<'island' | LostMonkeyGame>('island');
	let result = $state<{ game: LostMonkeyGame; score: number; coins: number; note?: LostMonkeyScoreNote } | null>(null);
	let story = $state(-1);
	let shown = $state(true);
	let width = $state(0);
	let islandWidth = $state(0);
	let innerHeight = $state(800);
	let topHeight = $state(40);
	let root = $state<HTMLDivElement>();
	/** Full screen: the browser's own, or (an iPhone has none for a page) fixed over the page. */
	let fullMode = $state<FullMode | null>(null);
	/** The colour picked in the first window; until one is picked, the one the island came with. */
	let draftColour = $state<number | null>(null);
	let draftName = $state(NAMES[Math.floor(Math.random() * NAMES.length)]);
	let playing = $state<{ finish: () => void } | undefined>();
	let walk: { x: number; y: number; then: (() => void) | null } | null = null;
	let bubbleTimer: ReturnType<typeof setTimeout> | undefined;

	/** The height left for the island or a game: in full screen all but the top bar, on the page some room for the site too. */
	const room = $derived(fullMode ? innerHeight - topHeight - 30 : innerHeight - 90);
	const zoom = $derived(Math.max(0.3, Math.min(1.1, (islandWidth || MAP) / MAP, room / MAP)));
	const gameZoom = $derived(Math.max(0.3, Math.min(1.5, (width || 960) / 960, room / 640)));
	const asleep = $derived(!!island?.asleep);
	const nameValid = $derived(LOSTMONKEY_NAME.test(draftName.trim()));
	const colourShown = $derived(draftColour ?? island?.colour ?? 0);
	/** The level's progress: from its start to the next level's (a full bar at the last level). */
	const levelFrom = $derived(LOSTMONKEY_LEVELS[Math.max(0, (island?.level ?? 1) - 1)] ?? 0);
	const levelTo = $derived(LOSTMONKEY_LEVELS[island?.level ?? 1] ?? null);
	const badgeImage = (level: number) => `${island?.badgesPath ?? '/c_images/album1584/'}${lostMonkeyBadge(level)}.gif`;
	const furniImage = (item: string) => (island?.furniIcons?.includes('%name%') ? island.furniIcons.replace('%name%', encodeURIComponent(item)) : '');
	const furniName = (item: string) => t(LOSTMONKEY_FURNI.find((each) => each.item === item)?.name ?? item);
	/** When the seasonal furni come (the months of LOSTMONKEY_FURNI). */
	const GIFT_MONTHS: Record<number, string> = { 10: 'Gift in October', 12: 'Gift in December' };
	const closeGifts = () => {
		levelUp = [];
		newFurni = [];
	};
	/** A badge picture the hotel's album does not have: hidden rather than shown broken. */
	const noBadge = (event: Event) => ((event.currentTarget as HTMLImageElement).style.visibility = 'hidden');

	const toggleFull = async () => {
		if (fullMode) {
			exitFull(fullMode);
			fullMode = null;
		} else if (root) fullMode = await enterFull(root);
	};

	const say = (text: string) => {
		bubble = text;
		clearTimeout(bubbleTimer);
		bubbleTimer = setTimeout(() => (bubble = ''), 2600);
	};

	/** The monkey plays a posture of the pet (for so long, or once through), facing you rather than away. */
	const perform = (posture: string, ms = petPostureMs(posture)) => {
		act = posture;
		const turned: Record<number, PetDirection> = { 0: 2, 6: 4, 7: 3 };
		monkey = { ...monkey, direction: turned[monkey.direction] ?? monkey.direction };
		clearTimeout(actTimer);
		actTimer = setTimeout(() => (act = ''), ms);
	};

	const send = async (action: LostMonkeyAction | null, body: Record<string, unknown> = {}): Promise<LostMonkeyIslandView | null> => {
		const response = await fetch(API, action ? { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ action, ...body }) } : { headers: { accept: 'application/json' } });
		const answer = await response.json().catch(() => null);
		if (response.ok && answer) {
			island = answer;
			if (answer.newBadges?.length) levelUp = answer.newBadges;
			if (answer.newFurni?.length) newFurni = answer.newFurni;
			return answer;
		}
		if (response.status === 401) problem = 'Your session has expired. Reload the page and try again.';
		else if (response.status === 409 && answer?.refused) problem = LOSTMONKEY_REFUSALS[answer.refused] ?? 'Something went wrong, try again.';
		else if (response.status === 429) problem = 'Slow down a little!';
		else problem = 'Something went wrong, try again.';
		return null;
	};

	/** An action on the island: one at a time; the monkey says something when it worked. */
	const run = async (action: LostMonkeyAction, body: Record<string, unknown> = {}, line = ''): Promise<LostMonkeyIslandView | null> => {
		if (busy) return null;
		busy = true;
		try {
			const next = await send(action, body);
			if (next && line) say(line);
			return next;
		} catch {
			problem = 'Something went wrong, try again.';
			return null;
		} finally {
			busy = false;
		}
	};

	const walkTo = (x: number, y: number, then: (() => void) | null = null) => {
		if (asleep) {
			say(t('Zzz...'));
			return;
		}
		walk = { x: Math.max(40, Math.min(MAP - 60, x)), y: Math.max(200, Math.min(MAP - 30, y)), then };
		act = '';
	};

	const onMap = (event: MouseEvent) => {
		const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
		walkTo((event.clientX - box.left) / zoom, (event.clientY - box.top) / zoom);
	};

	/** The chance of the game being played, from the server (it plays the game again from the moves to score it). */
	let seed = $state(0);

	const startGame = async (game: LostMonkeyGame) => {
		const next = await run('play', { game });
		if (next) {
			seed = next.gameSeed ?? 0;
			result = null;
			screen = game;
		}
	};

	const endGame = async (score: number, played?: IslandPlay) => {
		const game = screen as LostMonkeyGame;
		screen = 'island';
		const next = await run('score', { score, moves: played?.moves ?? [], endAt: played?.endAt ?? 0 });
		// The score the server counted (it may cut one too big for the time played); without an answer, the one played.
		if (next) result = { game, score: next.scoreCounted ?? score, coins: next.coinsWon ?? 0, note: next.scoreNote };
	};

	const use = (place: Place) => {
		const spot = PLACES[place];
		walkTo(spot.x + 10, spot.y + 18, () => {
			if (place === 'tree0' || place === 'tree1' || place === 'tree2') void run('harvest', { tree: Number(place.slice(4)) }, t('Bananas!')).then((next) => next && perform('jmp'));
			else if (place === 'tv') void run('tv', {}, t('Ha ha ha!')).then((next) => next && perform('spk', 2600));
			else if (place === 'toilet' || place === 'shower') void run('wash', {}, t('All clean!')).then((next) => next && perform('swm', 2600));
			else if (place === 'hammock')
				void run('sleep', {}, t('Zzz...')).then((next) => {
					if (!next) return;
					// It wakes up by the hammock.
					monkey = { ...monkey, x: PLACES.hammock.x, y: PLACES.hammock.y + 20, direction: 3 };
					perform('slp-in');
				});
			else if (place === 'vending') panel = 'shop';
			else if (place === 'rocket') panel = 'rocket';
			else if (place === 'chest') {
				if (island && !island.chestFull) say(t('The chest is empty: come back tomorrow for more coins!'));
				else void run('chest', {}, t('+:n coins!', { n: island?.chestCoins ?? 15 })).then((next) => next && perform('jmp'));
			}
			else void startGame(place);
		});
	};

	const feed = () => {
		if (!island) return;
		if (island.asleep) void run('wake', {}, t('Good morning!')).then((next) => next && perform('slp-out'));
		else void run('feed', {}, t('Yum!')).then((next) => next && perform('eat', 2600));
	};

	const launch = async () => {
		const next = await run('launch');
		if (next) {
			panel = null;
			story = 0;
		}
	};

	const create = () => {
		if (nameValid && !busy) void run('create', { colour: colourShown, name: draftName.trim() }, t('Hello! Thanks for taking care of me!')).then((next) => next && perform('dan', 3000));
	};

	onMount(() => {
		let stopped = false;
		let timer: ReturnType<typeof setTimeout> | undefined;
		let raf = 0;
		let last = performance.now();

		const load = async () => {
			if (stopped) return;
			if (shown && !document.hidden && screen === 'island' && !busy) await send(null).catch(() => undefined);
			if (!stopped) timer = setTimeout(load, 20_000);
		};

		// The monkey walks where it is sent, then does what it was sent for.
		const frame = () => {
			const clock = performance.now();
			const dt = Math.min(0.05, (clock - last) / 1000);
			last = clock;

			if (walk) {
				const target = walk;
				const dx = target.x - monkey.x;
				const dy = target.y - monkey.y;
				const distance = Math.hypot(dx, dy);
				const step = WALK_SPEED * dt;

				if (distance <= step) {
					walk = null;
					monkey = { x: target.x, y: target.y, direction: monkey.direction, walking: false };
					target.then?.();
				} else monkey = { x: monkey.x + (dx / distance) * step, y: monkey.y + (dy / distance) * step, direction: petDirection(dx, dy), walking: true };
			}

			raf = requestAnimationFrame(frame);
		};

		// The game client's window says when it opens and closes (client-games.js).
		const message = (event: MessageEvent) => {
			if (event.origin !== window.location.origin || event.source !== window.parent || event.data?.type !== 'octane:games-window') return;
			shown = event.data.open === true;
			if (shown) {
				clearTimeout(timer);
				void load();
			}
		};

		// Now and then, standing, it blinks.
		const second = setInterval(() => {
			seconds++;
			if (seconds % 6 === 0 && !act && !walk && !island?.asleep) perform('eyb');
		}, 1000);

		// The browser's full screen left with its own key or gesture; over the page, Escape leaves it.
		const fullscreen = () => {
			if (fullMode === 'browser' && document.fullscreenElement !== root) {
				exitFull(fullMode);
				fullMode = null;
			}
		};
		const key = (event: KeyboardEvent) => {
			if (event.key === 'Escape' && fullMode === 'page') {
				exitFull(fullMode);
				fullMode = null;
			}
		};

		void load();
		raf = requestAnimationFrame(frame);
		window.addEventListener('message', message);
		window.addEventListener('keydown', key);
		document.addEventListener('fullscreenchange', fullscreen);
		return () => {
			stopped = true;
			clearTimeout(timer);
			clearTimeout(bubbleTimer);
			clearTimeout(actTimer);
			clearInterval(second);
			cancelAnimationFrame(raf);
			window.removeEventListener('message', message);
			window.removeEventListener('keydown', key);
			document.removeEventListener('fullscreenchange', fullscreen);
			exitFull(fullMode);
		};
	});

	$effect(() => {
		if (!problem) return;
		const timer = setTimeout(() => (problem = ''), 4000);
		return () => clearTimeout(timer);
	});

	/** Asleep, it lies in the hammock (over it). */
	const monkeyAt = $derived(asleep ? { x: PLACES.hammock.x - 4, y: PLACES.hammock.y - 34 } : monkey);
	const posture = $derived(asleep ? (act === 'slp-in' ? 'slp-in' : 'slp') : monkey.walking ? 'mv' : act || 'std');
	/** Standing, a need that is low (the lowest), else its mood, shows over its head three seconds in eight. */
	const gesture = $derived.by(() => {
		if (!island || asleep || posture !== 'std' || seconds % 8 >= 3) return null;
		const low = (Object.keys(NEED_GESTURES) as (keyof typeof NEED_GESTURES)[]).filter((need) => island![need] < NEED_LOW).sort((a, b) => island![a] - island![b])[0];
		if (low) return NEED_GESTURES[low];
		return island.mood === 0 ? 'sml' : island.mood >= 3 ? 'sad' : null;
	});
	const things = $derived([
		...[0, 1, 2].map((tree) => ({ key: `tree${tree}`, name: `tree${island?.trees?.[tree] ?? 3}`, ...PLACES[`tree${tree}` as Place], place: `tree${tree}` as Place, label: t('Banana tree') })),
		{ key: 'tv', name: 'tv', ...PLACES.tv, place: 'tv' as Place, label: t('TV') },
		{ key: 'toilet', name: 'toilet', ...PLACES.toilet, place: 'toilet' as Place, label: t('Toilet') },
		{ key: 'shower', name: 'shower', ...PLACES.shower, place: 'shower' as Place, label: t('Shower') },
		{ key: 'hammock', name: 'hammock', ...PLACES.hammock, place: 'hammock' as Place, label: t('Hammock') },
		{ key: 'vending', name: 'vending', ...PLACES.vending, place: 'vending' as Place, label: t('Machine') },
		{ key: 'rocket', name: `rocket${Math.min(7, island?.rocket ?? 0)}`, ...PLACES.rocket, place: 'rocket' as Place, label: t('The rocket') },
		{ key: 'copywriter', name: 'start_copywriter', ...PLACES.copywriter, place: 'copywriter' as Place, label: 'Copy Writer' },
		{ key: 'junglejam', name: 'start_junglejam', ...PLACES.junglejam, place: 'junglejam' as Place, label: 'Jungle Jam' },
		{ key: 'bananadrama', name: 'start_bananadrama', ...PLACES.bananadrama, place: 'bananadrama' as Place, label: 'Banana Drama' },
		{ key: 'chest', name: 'chest', ...PLACES.chest, place: 'chest' as Place, label: island && !island.chestFull ? t('Treasure chest: full again tomorrow') : t('Treasure chest: :n coins a day', { n: island?.chestCoins ?? 15 }) },
		...DECOR.map((item) => ({ key: item.name, ...item, place: null, label: '' }))
	]);
</script>

<svelte:window bind:innerHeight />

<div class={['lm', fullMode && 'is-full']} bind:this={root} bind:clientWidth={width}>
	<div class="lm-top" bind:clientHeight={topHeight}>
		<img class="lm-top__logo" src="{assets}/lm-logo.png" alt="Lost Monkey" />
		{#if island?.created}
			<span class="lm-top__info">{t('Coins won today: :n / :max', { n: island.coinsToday, max: island.dailyCoins })}</span>
		{/if}
		{#if screen !== 'island'}
			<button type="button" class="lm-button is-stop" onclick={() => (playing ? playing.finish() : endGame(0))}>{t('Stop the game')}</button>
		{/if}
		<button type="button" class="lm-button lm-top__full" onclick={toggleFull}>{fullMode ? t('Exit full screen') : t('Full screen')}</button>
	</div>

	{#if screen === 'island'}
		<div class="lm-main">
			{#if island?.created}
				<aside class="lm-hud">
					<div class="lm-hud__head">
						<span class="lm-portrait" style="width: 46px; height: 62px"><span class="lm-portrait__feet" style="top: {asleep ? 46 : 60}px"><MonkeyPet {assets} colour={island.colour} posture={asleep ? 'slp' : 'std'} direction={2} scale={1} still /></span></span>
						<div class="lm-hud__mood">
							{#if island.name}<strong class="lm-hud__name">{island.name}</strong>{/if}
							<span class="lm-sprite" style={sheet.piece(`mood${island.mood}`, 0, 0, 1, 'none')}></span>
							<span>{t(MOODS[island.mood] ?? MOODS[0])}</span>
						</div>
					</div>
					{#each NEEDS as need, index (need.key)}
						<div class="lm-need">
							<span class="lm-need__fill" style="width: {Math.round(island[need.key]) * 0.8}%; background: {need.colour}"></span>
							<span class="lm-sprite" style={sheet.piece(`bar${index}`, 0, 0, 1, 'none')}></span>
							<span class="lm-need__label">{t(need.label)}</span>
						</div>
					{/each}
					<div class="lm-hud__stock">
						<span title={t('Bananas')}><span class="lm-sprite" style={sheet.piece('bananas', 0, 0, 0.6, 'none')}></span><b>{island.bananas}</b></span>
						<span title={t('Coins')}><span class="lm-sprite" style={sheet.piece('chest_small', 0, 0, 0.6, 'none')}></span><b>{island.coins}</b></span>
					</div>
					<button type="button" class="lm-level" title={t('Badges')} onclick={() => (panel = 'badges')}>
						<img src={badgeImage(Math.max(1, island.level))} alt="" width="40" height="40" onerror={noBadge} />
						<span class="lm-level__text">
							<strong>{t('Level :n', { n: island.level })}</strong>
							<span class="lm-level__bar"><span style="width: {levelTo === null ? 100 : Math.round(((island.xp - levelFrom) / (levelTo - levelFrom)) * 100)}%"></span></span>
							<small>{levelTo === null ? t('Highest level!') : t(':xp / :next XP', { xp: island.xp, next: levelTo })}</small>
						</span>
					</button>
					<button type="button" class="lm-button is-go" disabled={busy || (!asleep && island.bananas <= 0)} onclick={feed}>{asleep ? t('Wake him up') : t('Give a banana')}</button>
					<div class="lm-hud__colours">
						{#each Array.from({ length: 9 }, (_, colour) => colour) as colour (colour)}
							<button type="button" class={['lm-colour', colour === island.colour && 'is-on']} disabled={busy} aria-label={t('Colour :n', { n: colour + 1 })} onclick={() => run('colour', { colour })}>
								<span class="lm-portrait"><span class="lm-portrait__feet" style="top: 58px"><MonkeyPet {assets} {colour} posture="std" direction={3} scale={1} still /></span></span>
							</button>
						{/each}
					</div>
					<span class="lm-hud__hint">{t('Click the island to walk, a thing to use it, your monkey to feed him.')}</span>
				</aside>
			{/if}

			<div class="lm-island-box" bind:clientWidth={islandWidth}>
				<div class="lm-island" style="width: {MAP * zoom}px; height: {MAP * zoom}px">
					<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
					<div class="lm-island__inner" style="width: {MAP}px; height: {MAP}px; transform: scale({zoom})" onclick={onMap}>
						<img class="lm-island__map" src="{assets}/lm-island-map.jpg" alt="" width={MAP} height={MAP} draggable="false" />
						{#each things as thing (thing.key)}
							{#if thing.place}
								<button type="button" class={['lm-thing', 'is-usable', thing.key === 'chest' && (island?.chestFull ? 'is-full' : 'is-empty')]} style="left: {thing.x}px; top: {thing.y}px; z-index: {Math.round(thing.y)}" aria-label={thing.label} onclick={(event) => (event.stopPropagation(), use(thing.place!))}>
									<span class="lm-sprite" style={sheet.piece(thing.name)}></span>
									<span class="lm-thing__label">{thing.label}</span>
								</button>
							{:else}
								<div class="lm-thing" style="left: {thing.x}px; top: {thing.y}px; z-index: {Math.round(thing.y)}">
									<span class="lm-sprite" style={sheet.piece(thing.name)}></span>
								</div>
							{/if}
						{/each}
						<button type="button" class={['lm-monkey', posture === 'slp' && 'is-asleep']} style="left: {monkeyAt.x}px; top: {monkeyAt.y}px; z-index: {asleep ? PLACES.hammock.y + 2 : Math.round(monkeyAt.y) + 2}" aria-label={asleep ? t('Wake him up') : t('Give a banana')} onclick={(event) => (event.stopPropagation(), feed())}>
							<MonkeyPet {assets} colour={island?.colour ?? 0} {posture} direction={asleep ? 2 : monkey.direction} {gesture} scale={PET_SCALE} />
							{#if island?.name}<span class="lm-monkey__name">{island.name}</span>{/if}
							{#if bubble}<span class="lm-monkey__bubble">{bubble}</span>{/if}
						</button>
					</div>
				</div>
			</div>
		</div>
	{:else if screen === 'junglejam'}
		<div class="lm-stage"><JungleJam bind:this={playing} {sheet} {assets} zoom={gameZoom} {t} {seed} onend={endGame} /></div>
	{:else if screen === 'bananadrama'}
		<div class="lm-stage"><BananaDrama bind:this={playing} {sheet} {assets} zoom={gameZoom} {t} {seed} onend={endGame} /></div>
	{:else}
		<div class="lm-stage"><CopyWriter bind:this={playing} {sheet} {assets} zoom={gameZoom} {t} {seed} onend={endGame} /></div>
	{/if}

	{#if island && !island.created}
		<div class="lm-layer">
			<div class="lm-window lm-create" role="dialog" aria-label={t('Your monkey')}>
				<h3>{t('Your monkey')}</h3>
				<p>{t('A little monkey is lost on this island and needs you! Choose his colour and give him a name.')}</p>
				<div class="lm-create__picture"><span class="lm-portrait" style="width: 90px; height: 128px"><span class="lm-portrait__feet" style="top: 126px"><MonkeyPet {assets} colour={colourShown} posture="std" direction={2} scale={2} still /></span></span></div>
				<div class="lm-create__colours">
					{#each Array.from({ length: 9 }, (_, colour) => colour) as colour (colour)}
						<button type="button" class={['lm-colour', colour === colourShown && 'is-on']} aria-label={t('Colour :n', { n: colour + 1 })} aria-pressed={colour === colourShown} onclick={() => (draftColour = colour)}>
							<span class="lm-portrait"><span class="lm-portrait__feet" style="top: 64px"><MonkeyPet {assets} {colour} posture="std" direction={3} scale={1} still /></span></span>
						</button>
					{/each}
				</div>
				<label class="lm-create__name">
					<span>{t('His name')}</span>
					<input type="text" maxlength="16" bind:value={draftName} placeholder="Bongo" onfocus={(event) => event.currentTarget.select()} onkeydown={(event) => event.key === 'Enter' && create()} />
				</label>
				{#if draftName.trim() && !nameValid}<p class="lm-create__error">{t(LOSTMONKEY_REFUSALS.bad_name)}</p>{/if}
				<div class="lm-window__buttons"><button type="button" class="lm-button is-go" disabled={busy || !nameValid} onclick={create}>{t("Let's go!")}</button></div>
			</div>
		</div>
	{/if}

	{#if panel === 'shop' && island}
		<div class="lm-layer">
			<div class="lm-window" role="dialog" aria-label={t('The vending machine')}>
				<h3>{t('The vending machine')}<button type="button" class="lm-window__close" aria-label={t('Close')} onclick={() => (panel = null)}>×</button></h3>
				<div class="lm-window__row">
					<span class="lm-sprite" style={sheet.piece('vending', 0, 0, 0.8, 'none')}></span>
					<span>
						{t('Bananas for your monkey, :price coins each. You have :coins coins and :bananas bananas.', { price: island.bananaPrice, coins: island.coins, bananas: island.bananas })}
						{#if island.coins < island.bananaPrice}<em class="lm-window__note">{t("You need :n more coins: win them in the island's games.", { n: island.bananaPrice - island.coins })}</em>{/if}
					</span>
				</div>
				<div class="lm-window__buttons">
					{#each [1, 5, 10] as count (count)}
						<button type="button" class="lm-button is-go" disabled={busy || island.coins < count * island.bananaPrice} onclick={() => run('bananas', { count }, t('Thanks!'))}>{count === 1 ? t('1 banana (:price coins)', { price: island.bananaPrice }) : t(':n bananas (:price coins)', { n: count, price: count * island.bananaPrice })}</button>
					{/each}
				</div>
			</div>
		</div>
	{/if}

	{#if panel === 'rocket' && island}
		<div class="lm-layer">
			<div class="lm-window" role="dialog" aria-label={t('The rocket')}>
				<h3>{t('The rocket')}<button type="button" class="lm-window__close" aria-label={t('Close')} onclick={() => (panel = null)}>×</button></h3>
				<div class="lm-window__row">
					<span class="lm-sprite" style={sheet.piece(`rocket${Math.min(7, island.rocket)}`, 0, 0, 1.3, 'none')}></span>
					<span>
						{island.rocket >= island.rocketReady
							? t('The rocket is ready! Launch it to see the world (and win :n coins).', { n: island.launchReward })
							: t('Build the rocket part by part to leave the island. Parts built: :built/:total.', { built: island.rocket, total: island.rocketReady })}
						{#if island.rocket < island.rocketReady && island.coins < island.parts[island.rocket]}<em class="lm-window__note">{t("You need :n more coins: win them in the island's games.", { n: island.parts[island.rocket] - island.coins })}</em>{/if}
						{#if island.launches > 0}<em class="lm-window__note">{t('Rockets launched: :n', { n: island.launches })}</em>{/if}
					</span>
				</div>
				<div class="lm-rocket-steps">
					{#each Array.from({ length: island.rocketReady }, (_, part) => part) as part (part)}<span class={part < island.rocket ? 'is-done' : ''}></span>{/each}
				</div>
				<div class="lm-window__buttons">
					{#if island.rocket < island.rocketReady}
						<button type="button" class="lm-button is-go" disabled={busy || island.coins < island.parts[island.rocket]} onclick={() => run('build', {}, t('One more part!'))}>{t('Build the next part (:price coins)', { price: island.parts[island.rocket] })}</button>
					{:else}
						<button type="button" class="lm-button is-go" disabled={busy} onclick={launch}>{t('Launch!')}</button>
					{/if}
				</div>
			</div>
		</div>
	{/if}

	{#if panel === 'badges' && island}
		<div class="lm-layer">
			<div class="lm-window" role="dialog" aria-label={t('Badges')}>
				<h3>{t('Badges')}<button type="button" class="lm-window__close" aria-label={t('Close')} onclick={() => (panel = null)}>×</button></h3>
				<p>{t('Every coin your monkey earns is one XP. Each new level gives a badge in the hotel, and some levels give furni too.')}</p>
				<ul class="lm-badges">
					{#each LOSTMONKEY_LEVELS as from, index (index)}
						<li class={index + 1 <= island.level ? 'is-won' : ''}>
							<img src={badgeImage(index + 1)} alt="" width="40" height="40" onerror={noBadge} />
							<strong>{t('Level :n', { n: index + 1 })}</strong>
							<small>{index + 1 <= island.badgeLevel ? t('Badge received') : index + 1 <= island.level ? t('On its way…') : t(':xp XP', { xp: from })}</small>
						</li>
					{/each}
				</ul>
				<h4 class="lm-window__sub">{t('Furni for your room')}</h4>
				<ul class="lm-badges">
					{#each LOSTMONKEY_FURNI as furni (furni.item)}
						<li class={island.furni.includes(furni.item) ? 'is-won' : ''}>
							{#if furni.pet}
								<span class="lm-portrait lm-badges__pet"><span class="lm-portrait__feet" style="top: 58px"><MonkeyPet {assets} colour={island.colour} posture="std" direction={2} scale={1} still /></span></span>
							{:else}
								<img src={furniImage(furni.item)} alt="" width="40" height="40" onerror={noBadge} />
							{/if}
							<strong>{furniName(furni.item)}</strong>
							<small>{island.furni.includes(furni.item) ? t('Received') : furni.level !== undefined ? t('Level :n', { n: furni.level }) : t(GIFT_MONTHS[furni.month ?? 0] ?? 'Gift')}</small>
						</li>
					{/each}
				</ul>
			</div>
		</div>
	{/if}

	{#if (levelUp.length > 0 || newFurni.length > 0) && island}
		<div class="lm-layer">
			<div class="lm-window" role="dialog" aria-label={levelUp.length > 0 ? t('Level up!') : t('A gift!')}>
				<h3>{levelUp.length > 0 ? t('Level up!') : t('A gift!')}<button type="button" class="lm-window__close" aria-label={t('Close')} onclick={closeGifts}>×</button></h3>
				{#if levelUp.length > 0}
					<div class="lm-window__row">
						<img class="lm-levelup__badge" src={badgeImage(levelUp[levelUp.length - 1])} alt="" width="40" height="40" onerror={noBadge} />
						<span>
							{t(':name reached level :n!', { name: island.name, n: levelUp[levelUp.length - 1] })}
							<em class="lm-window__note">{levelUp.length === 1 ? t('A new badge is waiting for you in the hotel.') : t(':n new badges are waiting for you in the hotel.', { n: levelUp.length })}</em>
						</span>
					</div>
				{/if}
				{#each newFurni as item (item)}
					<div class="lm-window__row">
						{#if item === LOSTMONKEY_PET}
							<span class="lm-portrait lm-badges__pet"><span class="lm-portrait__feet" style="top: 58px"><MonkeyPet {assets} colour={island.colour} posture="std" direction={2} scale={1} still /></span></span>
							<span>
								{t(':name can come home: he is now your pet in the hotel!', { name: island.name })}
								<em class="lm-window__note">{t('Find him in your inventory, under pets. If you are in the hotel now, he is there the next time you enter it.')}</em>
							</span>
						{:else}
							<img class="lm-levelup__badge" src={furniImage(item)} alt="" width="40" height="40" onerror={noBadge} />
							<span>{t(':furni is waiting for you in the hotel, as a gift.', { furni: furniName(item) })}</span>
						{/if}
					</div>
				{/each}
				<div class="lm-window__buttons">
					<button type="button" class="lm-button is-go" onclick={closeGifts}>{t('Great!')}</button>
				</div>
			</div>
		</div>
	{/if}

	{#if result && island}
		<div class="lm-layer">
			<div class="lm-window lm-result" role="dialog" aria-label={t('End of the game')}>
				<h3>{t('End of the game')}<button type="button" class="lm-window__close" aria-label={t('Close')} onclick={() => (result = null)}>×</button></h3>
				{#if result.game === 'copywriter'}
					<img class="lm-result__title" src="{assets}/lm-title.png" alt="Copy Writer" draggable="false" />
				{:else}
					<span class="lm-sprite lm-result__title" style={sheet.piece(`title_${result.game}`, 0, 0, 1, 'none')} role="img" aria-label={result.game === 'junglejam' ? 'Jungle Jam' : 'Banana Drama'}></span>
				{/if}
				<div class="lm-window__row">
					<span class="lm-sprite" style={sheet.piece('chest', 0, 0, 1, 'none')}></span>
					<span>
						<strong class="lm-result__score">{t('Score: :score', { score: result.score })}</strong>
						{#if result.note === 'short'}
							{t('That game was too short to win coins: play it to the end.')}
						{:else if result.note === 'moves'}
							{t('That game could not be checked, so it does not count. Reload the page and play again.')}
						{:else if result.coins > 0}
							{t('Your monkey wins :coins coins!', { coins: result.coins })}
						{:else}
							{t('No coins this time.')}
						{/if}
						{#if result.note === 'game'}<em class="lm-window__note">{t('A game wins at most :n coins (a tenth of its score).', { n: island.gameCoins })}</em>{/if}
						{#if result.note === 'daily'}<em class="lm-window__note">{t('Those are all the coins for today: come back tomorrow for more.')}</em>{/if}
						<em class="lm-window__note">{t('Coins won today: :n / :max', { n: island.coinsToday, max: island.dailyCoins })}</em>
					</span>
				</div>
				<div class="lm-window__buttons">
					<button type="button" class="lm-button is-go" disabled={busy} onclick={() => startGame(result!.game)}>{t('Play again')}</button>
					<button type="button" class="lm-button" onclick={() => (result = null)}>{t('Back to the island')}</button>
				</div>
			</div>
		</div>
	{/if}

	{#if story >= 0}
		<button type="button" class="lm-story" onclick={() => (story = story + 1 < STORY.length ? story + 1 : -1)}>
			<img src="{assets}/{STORY[story].image}" alt="" draggable="false" />
			<span>{t(STORY[story].text)}</span>
			<em>{t('Click to continue')}</em>
		</button>
	{/if}

	{#if problem}<div class="lm-toast" role="alert">{t(problem)}</div>{/if}
</div>
