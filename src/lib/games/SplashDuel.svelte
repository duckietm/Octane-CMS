<script lang="ts">
	import { onMount } from 'svelte';
	import { useTranslator } from '#lib/i18n.ts';
	import { SPLASHDUEL, SPLASHDUEL_BADGES, SPLASHDUEL_DEFAULT_RULES, SPLASHDUEL_REFUSALS, SPLASHDUEL_SILENT, type SplashDuelAction, type SplashDuelEvent, type SplashDuelGameView, type SplashDuelPlayerView, type SplashDuelView, splashDuelBadgeImage } from './splashDuel';
	import { enterFull, exitFull, touchScreen, type FullMode } from './fullscreen';
	import { playSynth, unlockSound, type Synth } from './sound';

	/**
	 * Splash Duel in the browser: the pool, the plank and the two duelists drawn on a 960x540 stage that scales with
	 * the page. The server decides everything (/api/games/splashduel); this asks how the match stands about eight
	 * times a second, leans the duelists on smoothly in between and sends the player's moves: ← / A swing left,
	 * → / D swing right, ↓ / S block, ↑ / W steady (or the four big buttons under the pool, on a phone).
	 */
	let { avatarImager }: { avatarImager: string } = $props();

	const translate = useTranslator();
	const t = $derived(translate());
	const API = '/api/games/splashduel';

	// ---- the stage
	const WIDTH = 960;
	const HEIGHT = 540;
	const PLANK_Y = 330;
	const WATER_Y = 390;
	const SPOT = [380, 580];
	/** The lean drawn at the edge of falling, in degrees. */
	const TILT = 40;
	const COLOURS = [
		{ cap: '#e8473c', suit: '#ff8a3d', trim: '#c2331f' },
		{ cap: '#2f7fe0', suit: '#3cc4b4', trim: '#1d5fb0' }
	];
	const SOUNDS: Record<string, Synth[]> = {
		swing: [{ wave: 'noise', from: 600, to: 2400, ms: 220, volume: 0.25 }],
		hit: [
			{ wave: 'noise', from: 900, to: 300, ms: 180, volume: 0.5 },
			{ wave: 'sine', from: 220, to: 110, ms: 160, volume: 0.3 }
		],
		blocked: [
			{ wave: 'square', from: 420, to: 380, ms: 90, volume: 0.15 },
			{ wave: 'noise', from: 1500, to: 800, ms: 120, volume: 0.25 }
		],
		steady: [{ wave: 'sine', from: 330, to: 520, ms: 260, volume: 0.15 }],
		fall: [
			{ wave: 'sine', from: 700, to: 180, ms: 500, volume: 0.25 },
			{ wave: 'noise', from: 1200, to: 200, ms: 700, volume: 0.6, delayMs: 380 }
		],
		count: [{ wave: 'triangle', from: 660, ms: 140, volume: 0.25 }],
		go: [{ wave: 'triangle', from: 880, to: 1320, ms: 320, volume: 0.3 }],
		won: [
			{ wave: 'triangle', from: 523, ms: 160, volume: 0.3 },
			{ wave: 'triangle', from: 659, ms: 160, volume: 0.3, delayMs: 150 },
			{ wave: 'triangle', from: 784, ms: 320, volume: 0.3, delayMs: 300 }
		]
	};

	let view = $state<SplashDuelView | null>(null);
	let problem = $state('');
	let busy = $state(false);
	let rounds = $state(SPLASHDUEL_DEFAULT_RULES.rounds);
	let helpOpen = $state(false);
	let now = $state(0);
	let receivedAt = $state(0);
	let soundOn = $state(true);
	let shown = $state(true);
	let fullMode = $state<FullMode | null>(null);
	let touch = $state(false);
	let room: HTMLDivElement | undefined = $state();
	/** The leans as drawn: they follow the server's smoothly. */
	let leans = $state<Record<number, number>>({});
	/** Badges just given in the hotel, shown until the player closes the note. */
	let newBadges = $state<string[]>([]);

	let lastSeq = 0;
	let lastGame = 0;
	let lastCount = 0;
	let polling = false;

	const game = $derived(view?.game ?? null);
	const you = $derived(view?.userId ?? 0);
	const me = $derived(game?.players.find((player) => player.you) ?? null);
	const live = $derived(game?.state === 'countdown' || game?.state === 'playing' || game?.state === 'between');
	const since = $derived(Math.max(0, now - receivedAt));
	const full = $derived(fullMode !== null);
	/** A panel over the pool (the lobby, the help, the end of a match): the pool grows to fit it on a small screen. */
	const menu = $derived(helpOpen || !game || game.state === 'waiting' || game.state === 'finished');
	const left = $derived(Math.max(0, (game?.timeLeft ?? 0) - since));

	const sound = (name: keyof typeof SOUNDS, volume = 1) => {
		if (soundOn) playSynth(SOUNDS[name].map((part) => ({ ...part, volume: (part.volume ?? 0.3) * volume })));
	};

	const toggleSound = () => {
		soundOn = !soundOn;
		localStorage.setItem('splashduel.sound', soundOn ? 'on' : 'off');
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

	const take = (next: SplashDuelView) => {
		const current = next.game;

		if ((current?.id ?? 0) !== lastGame) {
			lastGame = current?.id ?? 0;
			lastSeq = Math.max(0, ...(current?.log ?? []).map((event) => event.seq));
			leans = {};
		} else if (current) {
			for (const event of current.log) {
				if (event.seq <= lastSeq) continue;
				lastSeq = event.seq;
				const mine = event.userId === next.userId;
				if (event.type === 'swing') sound('swing', mine ? 1 : 0.6);
				if (event.type === 'hit') sound('hit');
				if (event.type === 'blocked') sound('blocked');
				if (event.type === 'steady' && mine) sound('steady');
				if (event.type === 'fall') sound('fall');
				if (event.type === 'go') sound('go');
				if (event.type === 'end' && event.userId === next.userId) sound('won');
			}
		}

		if (next.badges?.length) newBadges = [...newBadges, ...next.badges.filter((code) => !newBadges.includes(code))];
		if (current?.state === 'waiting') rounds = current.rules.rounds;
		receivedAt = performance.now();
		now = receivedAt;
		view = next;
	};

	const refusedText = (code: string): string | null => (SPLASHDUEL_SILENT.includes(code) ? null : (SPLASHDUEL_REFUSALS[code] ?? 'Something went wrong, try again.'));

	const send = async (action: SplashDuelAction | null, extra: Record<string, unknown> = {}): Promise<void> => {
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
	const act = async (action: SplashDuelAction, extra: Record<string, unknown> = {}) => {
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

	const waitFor = (player: SplashDuelPlayerView, ms: number) => Math.max(0, ms - since);
	const canMove = $derived(game?.state === 'playing' && me !== null && me.pose !== 'fallen');
	const free = $derived(canMove && me !== null && (me.pose === 'idle' || waitFor(me, me.poseLeft) === 0));
	const hitWait = $derived(me ? waitFor(me, me.hitIn) / (SPLASHDUEL.windupMs + SPLASHDUEL.hitCooldownMs) : 1);
	const blockWait = $derived(me ? waitFor(me, me.blockIn) / SPLASHDUEL.blockCooldownMs : 1);
	const steadyWait = $derived(me ? waitFor(me, me.steadyIn) / (SPLASHDUEL.steadyMs + SPLASHDUEL.steadyCooldownMs) : 1);

	const move = (action: 'hit' | 'block' | 'steady', side = 0) => {
		if (!canMove) return;
		send(action, side ? { side } : {}).catch(() => undefined);
	};

	// ---- what is drawn

	/** The lean of a duelist now: the server's, moved on by its drift for the moment since, smoothed. */
	const leanOf = (player: SplashDuelPlayerView): number => leans[player.userId] ?? player.balance;

	/** The latest event of a kind for a player, and how long ago it was (ms), if within `within` ms. */
	const recent = (type: SplashDuelEvent['type'], userId: number, within: number): { event: SplashDuelEvent; ago: number } | null => {
		if (!game) return null;
		for (let index = game.log.length - 1; index >= 0; index--) {
			const event = game.log[index];
			if (event.type !== type || (userId && event.userId !== userId)) continue;
			const ago = event.ago + since;
			return ago <= within ? { event, ago } : null;
		}
		return null;
	};

	const bursts = $derived.by(() => {
		if (!game) return [];
		return game.log
			.filter((event) => (event.type === 'hit' || event.type === 'blocked' || event.type === 'fall') && event.ago + since < 1200)
			.map((event) => {
				const actor = game.players.find((player) => player.userId === event.userId);
				const target = event.type === 'fall' ? actor : game.players.find((player) => player.userId !== event.userId);
				return { event, seat: target?.seat ?? 0 };
			});
	});

	const roundOver = $derived.by(() => {
		if (game?.state !== 'between') return null;
		const fell = recent('fall', 0, 10_000);
		const won = recent('round', 0, 10_000);
		return fell && won ? { fell: nameOf(fell.event.userId), won: nameOf(won.event.userId), you: won.event.userId === you } : null;
	});

	const countdown = $derived(game?.state === 'countdown' ? Math.max(1, Math.ceil(left / 1000)) : 0);
	const goShown = $derived(game?.state === 'playing' && (recent('go', 0, 700) !== null));
	const clock = $derived(`${Math.floor(left / 60_000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`);

	$effect(() => {
		if (countdown && countdown !== lastCount) sound('count');
		lastCount = countdown;
	});

	onMount(() => {
		let stopped = false;
		let timer: ReturnType<typeof setTimeout>;
		let raf = 0;
		let previous = performance.now();

		soundOn = localStorage.getItem('splashduel.sound') !== 'off';

		const loop = async () => {
			await ask();
			if (stopped) return;
			// Quick while a match runs, calm on the plank and in the lobby, slow while nobody looks.
			const wait = !shown || document.hidden ? 15_000 : live ? 120 : game ? 1000 : 3000;
			timer = setTimeout(loop, wait);
		};

		const frame = (at: number) => {
			const dt = Math.min(100, at - previous);
			previous = at;
			if (game && game.state !== 'waiting') {
				now = at;
				const next: Record<number, number> = {};
				for (const player of game.players) {
					const ahead = Math.min(250, Math.max(0, at - receivedAt));
					const target = Math.max(-1, Math.min(1, player.balance + (player.drift * ahead) / 1000));
					const drawn = leans[player.userId] ?? target;
					next[player.userId] = player.pose === 'fallen' ? target : drawn + (target - drawn) * Math.min(1, dt / 70);
				}
				leans = next;
			}
			raf = requestAnimationFrame(frame);
		};

		const key = (event: KeyboardEvent) => {
			const target = event.target as HTMLElement | null;
			if (event.code === 'Escape' && fullMode === 'page') {
				exitFull(fullMode);
				fullMode = null;
				return;
			}
			if (!canMove || event.repeat || (target && (/^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName) || target.isContentEditable))) return;
			const moves: Record<string, () => void> = {
				ArrowLeft: () => move('hit', -1),
				KeyA: () => move('hit', -1),
				ArrowRight: () => move('hit', 1),
				KeyD: () => move('hit', 1),
				ArrowDown: () => move('block'),
				KeyS: () => move('block'),
				Space: () => move('block'),
				ArrowUp: () => move('steady'),
				KeyW: () => move('steady')
			};
			const run = moves[event.code];
			if (!run) return;
			event.preventDefault();
			event.stopPropagation();
			run();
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
		window.addEventListener('keydown', key, true);
		window.addEventListener('message', message);
		document.addEventListener('fullscreenchange', fullscreen);

		return () => {
			stopped = true;
			clearTimeout(timer);
			cancelAnimationFrame(raf);
			stopUnlock();
			window.removeEventListener('keydown', key, true);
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

<!-- The badges just given in the hotel for the matches won. -->
{#snippet badgeNote()}
	{#if newBadges.length}
		<div class="sd-badges" role="status">
			<strong>🎉 {newBadges.length === 1 ? t('New badge!') : t('New badges!')}</strong>
			<ul>
				{#each newBadges as code (code)}
					{@const badge = SPLASHDUEL_BADGES.find((each) => each.code === code)}
					<li><img src={splashDuelBadgeImage(code)} alt="" width="40" height="40" />{badge ? t(badge.name) : code}</li>
				{/each}
			</ul>
			<p>{newBadges.length === 1 ? t('A new badge is waiting for you in the hotel.') : t(':n new badges are waiting for you in the hotel.', { n: newBadges.length })}</p>
			<button type="button" class="sd-btn sd-btn--go" onclick={() => (newBadges = [])}>{t('Great!')}</button>
		</div>
	{/if}
{/snippet}

<!-- One duelist, facing the other, leaning with its balance (or falling in the water). -->
{#snippet duelist(player: SplashDuelPlayerView, current: SplashDuelGameView)}
	{@const colour = COLOURS[player.seat] ?? COLOURS[0]}
	{@const face = player.seat === 0 ? 1 : -1}
	{@const fell = player.pose === 'fallen' ? recent('fall', player.userId, 60_000) : null}
	{@const drop = fell ? Math.min(1, fell.ago / 450) : 0}
	{@const lean = leanOf(player)}
	{@const swung = recent('hit', player.userId, 260) ?? recent('blocked', player.userId, 260)}
	{@const pose = swung && player.pose !== 'fallen' ? 'swing' : player.pose}
	{@const angle = fell ? Math.sign(lean || 1) * (TILT + 50 * drop) : lean * TILT}
	<g transform={`translate(${SPOT[player.seat] + (fell ? Math.sign(lean || 1) * 70 * drop : 0)} ${PLANK_Y + (fell ? 140 * drop * drop : 0)}) rotate(${angle})`} opacity={fell && fell.ago > 450 ? 0 : 1}>
		<g transform={`scale(${face} 1)`}>
			<!-- legs -->
			<rect x="-14" y="-40" width="11" height="40" rx="5" fill="#f2c79b" />
			<rect x="3" y="-40" width="11" height="40" rx="5" fill="#f2c79b" />
			<ellipse cx="-8" cy="-1" rx="10" ry="5" fill={colour.trim} />
			<ellipse cx="10" cy="-1" rx="10" ry="5" fill={colour.trim} />
			<!-- the back arm, out for balance while steadying -->
			{#if pose === 'steady'}<line x1="-4" y1="-86" x2="-52" y2="-96" stroke="#f2c79b" stroke-width="9" stroke-linecap="round" />{/if}
			<!-- body: a striped bathing suit -->
			<path d="M -22 -38 Q -26 -80 -16 -96 L 16 -96 Q 26 -80 22 -38 Z" fill={colour.suit} />
			<path d="M -24 -60 L 24 -60 M -25 -74 L 25 -74" stroke="#ffffff" stroke-width="5" opacity="0.6" />
			<path d="M -22 -38 L 22 -38 L 18 -30 L -18 -30 Z" fill={colour.trim} />
			<!-- head, a swimming cap, eyes on the other -->
			<circle cx="0" cy="-118" r="22" fill="#f2c79b" />
			<path d="M -23 -116 Q -22 -146 0 -146 Q 22 -146 23 -116 Z" fill={colour.cap} />
			<circle cx="0" cy="-146" r="5" fill={colour.trim} />
			{#if pose === 'stunned'}
				<text x="2" y="-110" font-size="13" text-anchor="middle" fill="#222">× ×</text>
			{:else}
				<circle cx="6" cy="-114" r="3" fill="#222" /><circle cx="16" cy="-114" r="3" fill="#222" />
			{/if}
			<path d={pose === 'fallen' || pose === 'stunned' ? 'M 6 -101 Q 11 -105 16 -101' : 'M 6 -103 Q 11 -98 16 -103'} stroke="#7a3b22" stroke-width="2.5" fill="none" stroke-linecap="round" />
			<!-- the front arm and the pillow -->
			{#if pose === 'windup'}
				<line x1="6" y1="-88" x2="-6" y2="-150" stroke="#f2c79b" stroke-width="9" stroke-linecap="round" />
				<g transform="translate(-14 -168) rotate(-35)"><rect x="-30" y="-17" width="60" height="34" rx="14" fill="#fff" stroke="#c9d6e3" stroke-width="3" /></g>
			{:else if pose === 'swing'}
				<line x1="6" y1="-88" x2="48" y2="-92" stroke="#f2c79b" stroke-width="9" stroke-linecap="round" />
				<g transform="translate(74 -94) rotate(8)"><rect x="-30" y="-17" width="60" height="34" rx="14" fill="#fff" stroke="#c9d6e3" stroke-width="3" /></g>
			{:else if pose === 'block'}
				<line x1="6" y1="-88" x2="26" y2="-84" stroke="#f2c79b" stroke-width="9" stroke-linecap="round" />
				<g transform="translate(36 -88)"><rect x="-14" y="-34" width="28" height="68" rx="12" fill="#fff" stroke="#9fb4c8" stroke-width="3" /></g>
			{:else if pose === 'steady'}
				<line x1="6" y1="-86" x2="52" y2="-96" stroke="#f2c79b" stroke-width="9" stroke-linecap="round" />
				<g transform="translate(-66 -98) rotate(-10)"><rect x="-22" y="-13" width="44" height="26" rx="11" fill="#fff" stroke="#c9d6e3" stroke-width="3" /></g>
			{:else}
				<line x1="6" y1="-88" x2="20" y2="-62" stroke="#f2c79b" stroke-width="9" stroke-linecap="round" />
				<g transform="translate(28 -52) rotate(70)"><rect x="-26" y="-15" width="52" height="30" rx="13" fill="#fff" stroke="#c9d6e3" stroke-width="3" /></g>
			{/if}
		</g>
		{#if pose === 'stunned'}
			<g class="sd-stars" transform="translate(0 -160)"><text x="-18" y="0" font-size="16">★</text><text x="8" y="-6" font-size="13">★</text><text x="-4" y="-14" font-size="11">★</text></g>
		{/if}
	</g>
	<!-- what is coming: the side the raised pillow will push the other to -->
	{#if player.pose === 'windup' && current.state === 'playing'}
		{@const other = current.players.find((each) => each.userId !== player.userId)}
		{#if other}
			<g class="sd-warning" transform={`translate(${SPOT[other.seat]} ${PLANK_Y - 205})`}>
				<path d={player.side < 0 ? 'M 26 -10 L -6 -10 L -6 -22 L -30 0 L -6 22 L -6 10 L 26 10 Z' : 'M -26 -10 L 6 -10 L 6 -22 L 30 0 L 6 22 L 6 10 L -26 10 Z'} fill="#ff4d3d" stroke="#fff" stroke-width="3" />
			</g>
		{/if}
	{/if}
	{#if player.you && player.pose !== 'fallen'}
		<text x={SPOT[player.seat]} y={PLANK_Y + 48} text-anchor="middle" class="sd-you">{t('You')}</text>
	{/if}
{/snippet}

<div class={['sd', full && 'is-full']} bind:this={room}>
	<div class={['sd-stage', menu && 'is-menu']}>
		<svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="xMidYMax slice" role="img" aria-label="Splash Duel">
			<defs>
				<linearGradient id="sd-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fd0ff" /><stop offset="1" stop-color="#d9f3ff" /></linearGradient>
				<linearGradient id="sd-water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3bb7e8" /><stop offset="1" stop-color="#0d6fb3" /></linearGradient>
				<pattern id="sd-tiles" width="40" height="40" patternUnits="userSpaceOnUse"><rect width="40" height="40" fill="#f4fbff" /><path d="M 40 0 L 0 0 0 40" fill="none" stroke="#bfe1f2" stroke-width="3" /></pattern>
			</defs>
			<rect width={WIDTH} height={HEIGHT} fill="url(#sd-sky)" />
			<!-- a sun and two clouds -->
			<circle cx="840" cy="80" r="42" fill="#ffe27a" />
			<g fill="#fff" opacity="0.9"><ellipse cx="170" cy="90" rx="70" ry="22" /><ellipse cx="210" cy="72" rx="40" ry="24" /><ellipse cx="600" cy="130" rx="55" ry="16" /><ellipse cx="630" cy="117" rx="30" ry="18" /></g>
			<!-- the pool: tiled sides, the water, the ladder -->
			<rect x="0" y="360" width={WIDTH} height={HEIGHT - 360} fill="url(#sd-tiles)" />
			<rect x="70" y={WATER_Y} width={WIDTH - 140} height={HEIGHT - WATER_Y} fill="url(#sd-water)" />
			<rect x="70" y="372" width={WIDTH - 140} height="18" fill="#1993c9" opacity="0.5" />
			<g class="sd-waves" stroke="#bdeeff" stroke-width="4" fill="none" opacity="0.7">
				<path d="M 70 420 q 30 -12 60 0 t 60 0 t 60 0 t 60 0 t 60 0 t 60 0 t 60 0 t 60 0 t 60 0 t 60 0 t 60 0 t 60 0 t 60 0 t 60 0" />
				<path d="M 100 470 q 30 -12 60 0 t 60 0 t 60 0 t 60 0 t 60 0 t 60 0 t 60 0 t 60 0 t 60 0 t 60 0 t 60 0 t 60 0 t 60 0" />
			</g>
			<g stroke="#c0c8cf" stroke-width="6" fill="none"><path d="M 840 340 L 840 450 M 870 340 L 870 450 M 840 380 L 870 380 M 840 410 L 870 410" /></g>
			<!-- the plank on its two posts -->
			<rect x="268" y={PLANK_Y + 8} width="22" height="120" fill="#8a5a33" />
			<rect x="670" y={PLANK_Y + 8} width="22" height="120" fill="#8a5a33" />
			<rect x="230" y={PLANK_Y} width="500" height="18" rx="5" fill="#c98b4f" stroke="#8a5a33" stroke-width="3" />
			<path d={`M 250 ${PLANK_Y + 9} L 710 ${PLANK_Y + 9}`} stroke="#a8713d" stroke-width="2" stroke-dasharray="40 14" />

			{#if game && game.state !== 'waiting'}
				{#each game.players as player (player.userId)}{@render duelist(player, game)}{/each}

				<!-- feathers for a hit, a puff for a block, a splash for a fall -->
				{#each bursts as { event, seat } (event.seq)}
					{#if event.type === 'fall'}
						<g class="sd-splash" transform={`translate(${SPOT[seat] + event.a * 70} ${WATER_Y + 4})`}>
							{#each [-50, -30, -12, 8, 26, 46] as x, index (index)}<ellipse cx={x} cy="0" rx="9" ry="14" fill="#e6f8ff" style={`--x:${x * 1.6}px; --y:${-70 - (index % 3) * 30}px`} />{/each}
							<ellipse cx="0" cy="6" rx="70" ry="12" fill="#e6f8ff" opacity="0.8" />
						</g>
					{:else}
						<g class={['sd-burst', event.type === 'blocked' && 'is-blocked']} transform={`translate(${SPOT[seat]} ${PLANK_Y - 95})`}>
							{#each [0, 60, 120, 180, 240, 300] as turn (turn)}<ellipse cx="0" cy="0" rx="8" ry="4" fill={event.type === 'blocked' ? '#ffe680' : '#fff'} stroke="#c9d6e3" style={`--turn:${turn}deg`} />{/each}
						</g>
					{/if}
				{/each}
			{/if}
		</svg>

		{#if game && game.state !== 'waiting'}
			<!-- the duelists' names, their rounds won and their balance -->
			<div class="sd-hud">
				{#each game.players as player (player.userId)}
					{@const lean = leanOf(player)}
					<div class={['sd-card', `is-seat${player.seat}`, player.you && 'is-you']}>
						<div class="sd-card__who">
							{#if player.look}<img src={head(player.look)} alt="" draggable="false" onerror={(event) => ((event.currentTarget as HTMLImageElement).style.display = 'none')} />{/if}
							<strong>{player.name}</strong>
							<span class="sd-card__wins" aria-label={t('Rounds won: :n', { n: player.wins })}>{#each { length: game.rules.rounds } as _, index (index)}<i class={[index < player.wins && 'is-won']}></i>{/each}</span>
						</div>
						<div class="sd-meter" aria-label={t('Balance')}><span class="sd-meter__mark" style:left={`${50 + lean * 50}%`}></span></div>
					</div>
				{/each}
				<div class="sd-round">
					<strong>{t('Round :n', { n: game.round })}</strong>
					{#if game.state === 'playing'}<span>{clock}</span>{/if}
				</div>
			</div>

			{#if game.state === 'countdown'}
				<div class="sd-banner">
					<span class="sd-banner__title">{t('Round :n', { n: game.round })}</span>
					<span class="sd-banner__big">{countdown}</span>
					<span class="sd-banner__hint">{touch ? t('The buttons under the pool: swing, block, steady.') : t('← → swing · ↓ block · ↑ steady')}</span>
				</div>
			{:else if goShown}
				<div class="sd-banner"><span class="sd-banner__big">{t('Go!')}</span></div>
			{:else if roundOver}
				<div class="sd-banner">
					<span class="sd-banner__big">{t('Splash!')}</span>
					<span class="sd-banner__title">{roundOver.you ? t('You win the round!') : t(':name wins the round!', { name: roundOver.won })}</span>
				</div>
			{/if}

			{#if game.state === 'finished'}
				<div class="sd-layer">
					<section class="sd-panel">
						<h3>
							{#if !game.winner}{t('Nobody wins this time.')}{:else if game.winner === you}🏆 {t('You win!')}{:else}{t(':name wins!', { name: nameOf(game.winner) || t('The other player') })}{/if}
						</h3>
						<div class="sd-score">
							{#each game.players as player (player.userId)}<span class={[player.userId === game.winner && 'is-winner']}>{player.name}: {player.wins}</span>{/each}
						</div>
						<div class="sd-actions">
							{#if game.youAreHost && game.players.length === 2}<button type="button" class="sd-btn sd-btn--go" disabled={busy} onclick={() => act('start')}>{t('Play again')}</button>{/if}
							<button type="button" class="sd-btn" disabled={busy} onclick={() => act('leave')}>{t('Back to the lobby')}</button>
						</div>
						{#if !game.youAreHost && game.players.length === 2}<p class="sd-quiet">{t('Waiting for :name to start a new game...', { name: game.host })}</p>{/if}
						{@render badgeNote()}
					</section>
				</div>
			{/if}
		{/if}

		{#if helpOpen}
			<div class="sd-layer">
				<section class="sd-panel sd-panel--wide" aria-label={t('How to play')}>
					<header class="sd-panel__head"><h3>{t('Splash Duel: how to play')}</h3><button type="button" class="sd-close" onclick={() => (helpOpen = false)} aria-label={t('Close')}>×</button></header>
					<ul class="sd-help">
						<li><b>← →</b><span>{t('Swing your pillow: it pushes the other player to that side. Push them to the side they already lean to!')}</span></li>
						<li><b>↓</b><span>{t('Block: hold your pillow up when you see a swing coming (the red arrow). A blocked swing leaves the swinger dizzy.')}</span></li>
						<li><b>↑</b><span>{t('Steady yourself: back to the middle, but you can not block while you do it.')}</span></li>
						<li><b>⚖</b><span>{t('Nobody stands still: a lean grows by itself, faster as the round goes on. Lean too far and you fall in the water.')}</span></li>
					</ul>
					<div class="sd-actions"><button type="button" class="sd-btn sd-btn--go" onclick={() => (helpOpen = false)}>{t('Got it!')}</button></div>
				</section>
			</div>
		{:else if view && !game}
			<!-- The lobby: a match against a robot at once, or a game for a friend to join. -->
			<div class="sd-layer">
				<section class="sd-panel sd-panel--wide" aria-label="Splash Duel">
					<header class="sd-panel__head"><h3>Splash Duel</h3></header>
					{@render badgeNote()}
					<p>{t('A pillow fight on a plank over the pool! Swing, block and keep your balance: the first to knock the other into the water wins the round.')}</p>
					<div class="sd-rounds">
						<span>{t('Rounds to win')}</span>
						{#each [1, 2, 3] as count (count)}<button type="button" class={['sd-btn', count === rounds && 'sd-btn--go']} onclick={() => (rounds = count)}>{count}</button>{/each}
					</div>
					<div class="sd-actions">
						<button type="button" class="sd-btn sd-btn--go" disabled={busy} onclick={() => act('robot', { rules: { rounds } })}>🤖 {t('Play against a robot')}</button>
						<button type="button" class="sd-btn" disabled={busy} onclick={() => act('create', { rules: { rounds } })}>{t('Create a game for a friend')}</button>
						<button type="button" class="sd-btn" onclick={() => (helpOpen = true)}>{t('How to play')}</button>
					</div>
					<div class="sd-list">
						{#if view.games.length === 0}<p class="sd-quiet">{t('Nobody is waiting for a duel right now.')}</p>{/if}
						{#each view.games as open (open.id)}
							<div class="sd-list__game">
								<span><strong>{t(":name's game", { name: open.host })}</strong><small>{t('First to :n rounds', { n: open.rules.rounds })}</small></span>
								<button type="button" class="sd-btn sd-btn--go" disabled={busy || open.players >= 2} onclick={() => act('join', { gameId: open.id })}>{t('Join')}</button>
							</div>
						{/each}
					</div>
				</section>
			</div>
		{:else if game?.state === 'waiting'}
			<!-- On the plank: waiting for the second player. -->
			<div class="sd-layer">
				<section class="sd-panel">
					<header class="sd-panel__head"><h3>{t(":name's game", { name: game.host })}</h3></header>
					<div class="sd-list">
						{#each [0, 1] as seat (seat)}
							{@const player = game.players.find((each) => each.seat === seat)}
							<div class={['sd-list__game', player?.you && 'is-you']}>
								<span><i class="sd-dot" style:background={COLOURS[seat].cap}></i>{player ? `${player.name}${player.bot ? ` (${t('robot')})` : ''}` : t('Waiting for a player...')}</span>
							</div>
						{/each}
					</div>
					{#if game.youAreHost}
						<div class="sd-rounds">
							<span>{t('Rounds to win')}</span>
							{#each [1, 2, 3] as count (count)}<button type="button" class={['sd-btn', count === game.rules.rounds && 'sd-btn--go']} disabled={busy} onclick={() => act('rules', { rules: { rounds: count } })}>{count}</button>{/each}
						</div>
						<div class="sd-actions">
							{#if game.players.length < 2}<button type="button" class="sd-btn" disabled={busy} onclick={() => act('bot')}>{t('Add a robot')}</button>{/if}
							{#if game.players.some((player) => player.bot)}<button type="button" class="sd-btn" disabled={busy} onclick={() => act('bot-remove')}>{t('Remove the robot')}</button>{/if}
							<button type="button" class="sd-btn sd-btn--go" disabled={busy || game.players.length < 2} onclick={() => act('start')}>{t('Start the duel!')}</button>
						</div>
					{:else}
						<p class="sd-quiet">{t('First to :n rounds', { n: game.rules.rounds })} · {t('The host starts the game.')}</p>
					{/if}
				</section>
			</div>
		{:else if !view}
			<div class="sd-layer"><p class="sd-quiet">{t('Loading...')}</p></div>
		{/if}
	</div>

	{#if game && live && me}
		<!-- The moves: big enough for a thumb. -->
		<div class="sd-controls">
			<button type="button" class="sd-move" disabled={!free || hitWait > 0} style:--wait={hitWait} onclick={() => move('hit', -1)}><b>◀</b><span>{t('Swing')}</span></button>
			<button type="button" class="sd-move sd-move--block" disabled={!free || blockWait > 0} style:--wait={blockWait} onclick={() => move('block')}><b>🛡</b><span>{t('Block')}</span></button>
			<button type="button" class="sd-move sd-move--steady" disabled={!free || steadyWait > 0} style:--wait={steadyWait} onclick={() => move('steady')}><b>⚖</b><span>{t('Steady')}</span></button>
			<button type="button" class="sd-move" disabled={!free || hitWait > 0} style:--wait={hitWait} onclick={() => move('hit', 1)}><b>▶</b><span>{t('Swing')}</span></button>
		</div>
	{/if}

	<div class="sd-topbar">
		<button type="button" class="sd-btn" onclick={() => (helpOpen = true)}>{t('How to play')}</button>
		<button type="button" class="sd-btn" onclick={toggleSound}>{soundOn ? `🔊 ${t('Sound off')}` : `🔇 ${t('Sound on')}`}</button>
		<button type="button" class="sd-btn" onclick={toggleFull}>{full ? t('Exit full screen') : t('Full screen')}</button>
		{#if game}<button type="button" class="sd-btn sd-btn--stop" disabled={busy} onclick={() => act('leave')}>{t('Leave the game')}</button>{/if}
	</div>

	{#if problem}<div class="sd-toast" role="alert">{t(problem)}</div>{/if}
</div>

<style>
	.sd {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 10px;
		font-family: inherit;
		color: #10324a;
	}
	.sd.is-full {
		position: fixed;
		inset: 0;
		z-index: 1000;
		padding: 8px;
		background: #0b2a40;
		justify-content: center;
	}
	.sd-stage {
		position: relative;
		width: 100%;
		max-width: 960px;
		margin: 0 auto;
		aspect-ratio: 16 / 9;
		border-radius: 12px;
		overflow: hidden;
		box-shadow: 0 4px 18px rgb(0 0 0 / 0.25);
		container-type: inline-size;
	}
	.is-full .sd-stage {
		max-width: min(100%, calc((100dvh - 150px) * 16 / 9));
	}
	.sd-stage.is-menu {
		aspect-ratio: auto;
		min-height: min(540px, 56.25vw);
	}
	.sd-stage.is-menu svg {
		position: absolute;
		inset: 0;
	}
	.sd-stage.is-menu .sd-layer {
		position: relative;
		min-height: inherit;
	}
	.sd-stage svg {
		display: block;
		width: 100%;
		height: 100%;
		user-select: none;
	}
	.sd-you {
		font: 800 22px sans-serif;
		fill: #fff;
		stroke: #10324a;
		stroke-width: 4px;
		paint-order: stroke;
	}
	.sd-waves {
		animation: sd-waves 4s linear infinite;
	}
	@keyframes sd-waves {
		from { transform: translateX(0); }
		to { transform: translateX(-120px); }
	}
	.sd-warning {
		animation: sd-pulse 0.25s ease-in-out infinite alternate;
	}
	@keyframes sd-pulse {
		to { opacity: 0.55; }
	}
	.sd-stars {
		animation: sd-spin 0.8s linear infinite;
		fill: #ffd23f;
		stroke: #b07c00;
		stroke-width: 1px;
	}
	@keyframes sd-spin {
		to { transform: translate(0, -160px) rotate(360deg); }
	}
	.sd-burst ellipse {
		animation: sd-feather 0.7s ease-out forwards;
	}
	@keyframes sd-feather {
		from { transform: rotate(var(--turn)) translateX(0); opacity: 1; }
		to { transform: rotate(var(--turn)) translateX(70px) rotate(120deg); opacity: 0; }
	}
	.sd-burst.is-blocked ellipse {
		animation-duration: 0.4s;
	}
	.sd-splash ellipse {
		animation: sd-drop 0.9s ease-out forwards;
		animation-delay: 0.38s;
		opacity: 0;
	}
	@keyframes sd-drop {
		0% { transform: translate(0, 0); opacity: 1; }
		60% { opacity: 1; }
		100% { transform: translate(var(--x, 0), var(--y, -40px)); opacity: 0; }
	}

	/* the names, rounds and balance */
	.sd-hud {
		position: absolute;
		inset: 0 0 auto;
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		padding: 1.4cqw;
		pointer-events: none;
	}
	.sd-card {
		width: 30cqw;
		padding: 0.8cqw 1.2cqw;
		border-radius: 1cqw;
		background: rgb(255 255 255 / 0.85);
		border: 0.3cqw solid transparent;
	}
	.sd-card.is-seat1 {
		order: 3;
	}
	.sd-card.is-you {
		border-color: #ffc93c;
	}
	.sd-card__who {
		display: flex;
		align-items: center;
		gap: 0.6cqw;
		font-size: max(11px, 1.7cqw);
	}
	.sd-card__who img {
		width: 3.4cqw;
		height: 3.4cqw;
		object-fit: contain;
	}
	.sd-card__who strong {
		flex: 1;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.sd-card__wins {
		display: flex;
		gap: 0.4cqw;
	}
	.sd-card__wins i {
		width: 1.4cqw;
		height: 1.4cqw;
		border-radius: 50%;
		background: #cfdbe5;
	}
	.sd-card__wins i.is-won {
		background: #ffc93c;
		box-shadow: 0 0 0 0.2cqw #b8860b inset;
	}
	.sd-meter {
		position: relative;
		height: 1.4cqw;
		margin-top: 0.6cqw;
		border-radius: 1cqw;
		background: linear-gradient(90deg, #ff4d3d 0 12%, #ffd23f 25%, #4cd07d 42% 58%, #ffd23f 75%, #ff4d3d 88% 100%);
	}
	.sd-meter__mark {
		position: absolute;
		top: -0.5cqw;
		width: 0.8cqw;
		height: 2.4cqw;
		margin-left: -0.4cqw;
		border-radius: 0.4cqw;
		background: #10324a;
		border: 0.2cqw solid #fff;
	}
	.sd-round {
		order: 2;
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 0.6cqw 1.4cqw;
		border-radius: 1cqw;
		background: rgb(16 50 74 / 0.75);
		color: #fff;
		font-size: max(11px, 1.7cqw);
	}
	.sd-banner {
		position: absolute;
		left: 50%;
		top: 42%;
		transform: translate(-50%, -50%);
		display: flex;
		flex-direction: column;
		align-items: center;
		color: #fff;
		text-shadow: 0 0.3cqw 0 #10324a, 0 0 1cqw rgb(0 0 0 / 0.4);
		pointer-events: none;
		text-align: center;
	}
	.sd-banner__big {
		font-size: 9cqw;
		font-weight: 900;
		line-height: 1;
	}
	.sd-banner__title {
		font-size: 3.4cqw;
		font-weight: 800;
	}
	.sd-banner__hint {
		margin-top: 1cqw;
		font-size: max(11px, 1.8cqw);
	}

	/* the lobby and the end of a match */
	.sd-layer {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		padding: 2cqw;
		background: rgb(11 42 64 / 0.35);
		overflow: auto;
	}
	.sd-panel {
		width: min(440px, 100%);
		max-height: 100%;
		overflow: auto;
		padding: 16px 18px;
		border-radius: 12px;
		background: #fff;
		box-shadow: 0 6px 24px rgb(0 0 0 / 0.3);
		font-size: 14px;
	}
	.sd-panel--wide {
		width: min(560px, 100%);
	}
	.sd-panel h3 {
		margin: 0 0 8px;
		font-size: 18px;
	}
	.sd-panel p {
		margin: 0 0 10px;
	}
	.sd-panel__head {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	.sd-close {
		border: 0;
		background: none;
		font-size: 24px;
		line-height: 1;
		cursor: pointer;
		color: inherit;
	}
	.sd-rounds,
	.sd-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		margin: 10px 0;
	}
	.sd-list {
		display: flex;
		flex-direction: column;
		gap: 6px;
		margin-top: 8px;
	}
	.sd-list__game {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
		padding: 8px 10px;
		border-radius: 8px;
		background: #eef6fb;
	}
	.sd-list__game.is-you {
		box-shadow: 0 0 0 2px #ffc93c inset;
	}
	.sd-list__game small {
		display: block;
		color: #557086;
	}
	.sd-dot {
		display: inline-block;
		width: 12px;
		height: 12px;
		margin-right: 8px;
		border-radius: 50%;
		vertical-align: -1px;
	}
	.sd-badges {
		margin: 10px 0;
		padding: 10px 12px;
		border-radius: 10px;
		background: #fff6d6;
		box-shadow: 0 0 0 2px #ffc93c inset;
		text-align: center;
	}
	.sd-badges ul {
		list-style: none;
		margin: 8px 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 6px 14px;
	}
	.sd-badges li {
		display: flex;
		align-items: center;
		gap: 6px;
		font-weight: 700;
	}
	.sd-badges img {
		image-rendering: pixelated;
	}
	.sd-badges p {
		margin: 0 0 8px;
	}
	.sd-quiet {
		color: #557086;
	}
	.sd-score {
		display: flex;
		justify-content: center;
		gap: 16px;
		margin: 6px 0;
		font-size: 16px;
	}
	.sd-score .is-winner {
		font-weight: 800;
	}
	.sd-help {
		list-style: none;
		margin: 0 0 6px;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.sd-help li {
		display: flex;
		gap: 10px;
		align-items: flex-start;
	}
	.sd-help b {
		flex: 0 0 44px;
		text-align: center;
		padding: 2px 0;
		border-radius: 6px;
		background: #10324a;
		color: #fff;
	}
	.sd-btn {
		padding: 7px 14px;
		border: 0;
		border-radius: 8px;
		background: #dfeaf2;
		color: #10324a;
		font: inherit;
		font-weight: 700;
		cursor: pointer;
	}
	.sd-btn:disabled {
		opacity: 0.55;
		cursor: default;
	}
	.sd-btn--go {
		background: #2fa85d;
		color: #fff;
	}
	.sd-btn--stop {
		background: #d9463b;
		color: #fff;
	}

	/* the moves */
	.sd-controls {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 8px;
		width: 100%;
		max-width: 960px;
		margin: 0 auto;
	}
	.sd-move {
		position: relative;
		overflow: hidden;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 2px;
		min-height: 64px;
		padding: 8px 4px;
		border: 0;
		border-radius: 12px;
		background: #ff8a3d;
		color: #fff;
		font: inherit;
		font-weight: 800;
		cursor: pointer;
		touch-action: manipulation;
		user-select: none;
		-webkit-user-select: none;
		box-shadow: 0 4px 0 rgb(0 0 0 / 0.25);
	}
	.sd-move b {
		font-size: 22px;
		line-height: 1;
	}
	.sd-move::after {
		content: '';
		position: absolute;
		inset: 0;
		width: calc(var(--wait, 0) * 100%);
		background: rgb(0 0 0 / 0.25);
	}
	.sd-move:active:not(:disabled) {
		transform: translateY(3px);
		box-shadow: 0 1px 0 rgb(0 0 0 / 0.25);
	}
	.sd-move:disabled {
		filter: saturate(0.5);
		cursor: default;
	}
	.sd-move--block {
		background: #2f7fe0;
	}
	.sd-move--steady {
		background: #2fa85d;
	}
	.sd-topbar {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		justify-content: center;
	}
	.sd-toast {
		position: absolute;
		left: 50%;
		top: 12px;
		transform: translateX(-50%);
		padding: 8px 14px;
		border-radius: 8px;
		background: #10324a;
		color: #fff;
		z-index: 5;
	}
	@media (max-width: 560px) {
		.sd-move {
			min-height: 72px;
		}
		.sd-panel {
			font-size: 13px;
			padding: 12px;
		}
	}
</style>
