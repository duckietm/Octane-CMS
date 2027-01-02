import { SNOW_ARENA_MAPS, type SnowThing } from './snowStormArenas.ts';

/**
 * SnowStorm (SnowWar), what the server and the browser share: the rules, the arenas and how a snowball flies. The
 * numbers are those of the hotel's own SnowWar (Polaris), which has them from Habbo's: distances in units of 1/3200
 * tile, times in steps of 50 ms.
 */
export const SNOW = {
	stepMs: 50,
	tile: 3200,
	/** How far one walks in a step. */
	stride: 534,
	maxPlayers: 10,
	perTeam: 5,
	health: 5,
	maxBalls: 5,
	/** Steps: making a snowball, lying in the snow, and not to be hit after that. */
	makeSteps: 20,
	stunSteps: 100,
	safeSteps: 60,
	throwEveryMs: 300,
	hitPoints: 1,
	stunPoints: 5,
	ballRadius: 400,
	playerRadius: 1600,
	playerHeight: 5000,
	treeRadius: 2799,
	treeHeight: 3200,
	treeHits: 3,
	machineRadius: 1200,
	machineHeight: 2400,
	/** What one block is high for a snowball. */
	blockHeight: 2300,
	/** Steps: a new snowball in the machine, and between two one takes from it or from a pile. */
	machineSteps: 100,
	pickSteps: 20,
	machineBalls: 5,
	pileBalls: 12,
	countdownMs: 5000
} as const;

export const SNOW_ARENA_NAMES = ['arctic', 'dragon', 'fight'] as const;
export type SnowArenaName = (typeof SNOW_ARENA_NAMES)[number];
export const SNOW_MINUTES = [2, 3, 5] as const;

export interface SnowRules {
	minutes: number;
	arena: SnowArenaName;
}
export const SNOW_DEFAULT_RULES: SnowRules = { minutes: 3, arena: 'arctic' };

/** What a browser sends as rules, made whole: anything unknown stays as it was. */
export const readSnowRules = (raw: unknown, base: SnowRules = SNOW_DEFAULT_RULES): SnowRules => {
	const value = (raw ?? {}) as Partial<Record<keyof SnowRules, unknown>>;
	return { minutes: SNOW_MINUTES.find((minutes) => minutes === value.minutes) ?? base.minutes, arena: SNOW_ARENA_NAMES.find((name) => name === value.arena) ?? base.arena };
};

// ---- the arenas

export type SnowTile = [x: number, y: number];

export interface SnowArena {
	name: SnowArenaName;
	size: number;
	/** 1: ground one can stand on (all of it hangs together), 0: not. */
	walk: Uint8Array;
	/** 1: there is ground, whatever stands on it. */
	floor: Uint8Array;
	/** How high what stands there is for a snowball. */
	height: Uint16Array;
	things: SnowThing[];
	trees: SnowThing[];
	machines: SnowThing[];
	piles: SnowThing[];
}

const SIZE = 50;
export const snowIndex = (x: number, y: number): number => (x >= 0 && y >= 0 && x < SIZE && y < SIZE ? y * SIZE + x : -1);
const AROUND: SnowTile[] = [
	[0, -1],
	[1, -1],
	[1, 0],
	[1, 1],
	[0, 1],
	[-1, 1],
	[-1, 0],
	[-1, -1]
];

const buildArena = (name: SnowArenaName): SnowArena => {
	const map = SNOW_ARENA_MAPS[name];
	const floor = new Uint8Array(SIZE * SIZE);
	map.ground.forEach((row, y) => row.forEach(([from, count]) => floor.fill(1, y * SIZE + from, y * SIZE + from + count)));
	const free = floor.slice();
	const height = new Uint16Array(SIZE * SIZE);
	for (const [what, x, y, , high] of map.things) {
		// The machine is three tiles wide.
		for (let wide = 0; wide < (what === 'machine' ? 3 : 1); wide++) {
			free[snowIndex(x + wide, y)] = 0;
			if (what === 'machine') height[snowIndex(x + wide, y)] = SNOW.machineHeight;
		}
		if (what === 'block' || what === 'iceblock') height[snowIndex(x, y)] = SNOW.blockHeight * high;
	}

	// The largest stretch of ground: a tile cut off from it is no place to stand.
	const walk = new Uint8Array(SIZE * SIZE);
	const seen = new Uint8Array(SIZE * SIZE);
	let most: number[] = [];
	for (let start = 0; start < free.length; start++) {
		if (!free[start] || seen[start]) continue;
		seen[start] = 1;
		const part = [start];
		for (const at of part) {
			for (const [dx, dy] of AROUND) {
				const next = snowIndex((at % SIZE) + dx, Math.floor(at / SIZE) + dy);
				if (dx && dy) continue;
				if (next >= 0 && free[next] && !seen[next]) {
					seen[next] = 1;
					part.push(next);
				}
			}
		}
		if (part.length > most.length) most = part;
	}
	for (const at of most) walk[at] = 1;

	const of = (kind: SnowThing[0]) => map.things.filter(([what]) => what === kind);
	return { name, size: SIZE, walk, floor, height, things: map.things, trees: of('tree'), machines: of('machine'), piles: of('ballpile') };
};

const built = new Map<SnowArenaName, SnowArena>();
export const snowArena = (name: SnowArenaName): SnowArena => {
	let arena = built.get(name);
	if (!arena) built.set(name, (arena = buildArena(name)));
	return arena;
};

export const snowWalkable = (arena: SnowArena, x: number, y: number): boolean => arena.walk[snowIndex(x, y)] === 1;
export const snowToTile = (units: number): number => Math.floor((units + SNOW.tile / 2) / SNOW.tile);

/** Where one takes snowballs: in front of a machine, beside a pile. */
export const snowPickSpots = (arena: SnowArena, [what, x, y]: SnowThing): SnowTile[] =>
	(what === 'machine' ? ([[x, y + 1]] as SnowTile[]) : AROUND.filter(([dx, dy]) => !dx || !dy).map(([dx, dy]): SnowTile => [x + dx, y + dy])).filter(([px, py]) => snowWalkable(arena, px, py));

/** The tile a player goes to for a click on (x, y): that one, or where the snowballs of what stands there are taken. */
export const snowGoal = (arena: SnowArena, x: number, y: number, from: SnowTile): SnowTile | null => {
	if (snowWalkable(arena, x, y)) return [x, y];
	const source = [...arena.machines, ...arena.piles].find((thing) => thing[2] === y && x >= thing[1] && x < thing[1] + (thing[0] === 'machine' ? 3 : 1));
	const far = ([px, py]: SnowTile) => (px - from[0]) ** 2 + (py - from[1]) ** 2;
	return source ? (snowPickSpots(arena, source).sort((one, other) => far(one) - far(other))[0] ?? null) : null;
};

/**
 * The shortest way (a diagonal step is as quick as a straight one), without the tile one is on; null: there is none.
 * taken: tiles somebody stands on.
 */
export const snowPath = (arena: SnowArena, from: SnowTile, to: SnowTile, taken: ReadonlySet<number> = new Set()): SnowTile[] | null => {
	const start = snowIndex(...from);
	const end = snowIndex(...to);
	if (start < 0 || end < 0 || !arena.walk[end]) return null;
	if (start === end) return [];
	if (taken.has(end)) return null;
	const free = (x: number, y: number) => {
		const at = snowIndex(x, y);
		return at >= 0 && (at === start || (arena.walk[at] === 1 && !taken.has(at)));
	};
	const steps = new Int16Array(SIZE * SIZE).fill(-1);
	steps[end] = 0;
	const queue = [end];
	for (const at of queue) {
		if (at === start) break;
		const x = at % SIZE;
		const y = Math.floor(at / SIZE);
		for (const [dx, dy] of AROUND) {
			const next = snowIndex(x + dx, y + dy);
			if (!free(x + dx, y + dy) || steps[next] >= 0 || (dx && dy && !free(x + dx, y) && !free(x, y + dy))) continue;
			steps[next] = steps[at] + 1;
			queue.push(next);
		}
	}
	if (steps[start] < 0) return null;

	const path: SnowTile[] = [];
	let [x, y] = from;
	while (x !== to[0] || y !== to[1]) {
		const here = steps[snowIndex(x, y)];
		let best: SnowTile | null = null;
		let nearest = Infinity;
		for (const [dx, dy] of AROUND) {
			const nx = x + dx;
			const ny = y + dy;
			if (!free(nx, ny) || steps[snowIndex(nx, ny)] !== here - 1 || (dx && dy && !free(nx, y) && !free(x, ny))) continue;
			// Of the ways that are as short, the one straight at it.
			const far = (nx - to[0]) ** 2 + (ny - to[1]) ** 2;
			if (far < nearest) {
				nearest = far;
				best = [nx, ny];
			}
		}
		if (!best) return null;
		path.push(best);
		[x, y] = best;
	}
	return path;
};

/** Which of the eight ways (0 is up and right on the screen, clockwise) leads from here to there. */
export const snowDirection = (dx: number, dy: number, otherwise = 2): number => (dx || dy ? (Math.round((Math.atan2(dy, dx) * 4) / Math.PI) + 10) % 8 : otherwise);

/** Walks on for some steps along a path (changed in place): each axis goes `stride` a step, as in the hotel. */
export const snowWalk = (at: { x: number; y: number }, path: SnowTile[], steps: number): void => {
	const toward = (from: number, to: number, most: number) => from + Math.max(-most, Math.min(most, to - from));
	while (steps > 0 && path.length) {
		const [x, y] = [path[0][0] * SNOW.tile, path[0][1] * SNOW.tile];
		const needed = Math.max(Math.abs(x - at.x), Math.abs(y - at.y)) / SNOW.stride;
		const now = Math.min(steps, Math.max(needed, Number.EPSILON));
		at.x = toward(at.x, x, now * SNOW.stride);
		at.y = toward(at.y, y, now * SNOW.stride);
		steps -= now;
		if (now >= needed) path.shift();
	}
};

// ---- the snowballs

/** How a snowball is thrown: straight, in a short or a long curve, or (auto) whichever gets that far. */
export const SNOW_THROWS = ['quick', 'short', 'long', 'auto'] as const;
export type SnowThrow = (typeof SNOW_THROWS)[number];
const RANGE: Record<SnowThrow, number> = { quick: 20_000, short: 60_000, long: 100_000, auto: 100_000 };

export interface SnowFlight {
	kind: Exclude<SnowThrow, 'auto'>;
	/** Units a step. */
	vx: number;
	vy: number;
	/** Steps until it is where it was thrown (it may fly on until it falls). */
	life: number;
}

export const snowFlight = (fromX: number, fromY: number, toX: number, toY: number, how: SnowThrow): SnowFlight => {
	const dx = toX - fromX;
	const dy = toY - fromY;
	const full = Math.hypot(dx, dy) || 1;
	const far = Math.min(full, RANGE[how]);
	const kind = how !== 'auto' ? how : far <= 42_000 ? 'quick' : far <= RANGE.short ? 'short' : 'long';
	const life = kind === 'quick' ? 10 : Math.max(1, Math.floor(far * (kind === 'short' ? 0.000559 : 0.0007072135785)));
	const speed = kind === 'quick' ? 2000 : far / life;
	return { kind, vx: (dx / full) * speed, vy: (dy / full) * speed, life };
};

/** How high a snowball is after some steps. */
export const snowHeight = ({ kind, life }: Pick<SnowFlight, 'kind' | 'life'>, steps: number): number => {
	const half = Math.floor(life / 2);
	const off = life - steps - half;
	const height = 3000 + (kind === 'quick' ? 10 : kind === 'short' ? 25 : 50) * (half * half - off * off);
	return kind === 'quick' ? Math.min(3000, height) : height;
};

export const snowOverlap = (ax: number, ay: number, aRadius: number, bx: number, by: number, bRadius: number): boolean => (ax - bx) ** 2 + (ay - by) ** 2 < (aRadius + bRadius) ** 2;

// ---- what the browser gets

export type SnowState = 'waiting' | 'countdown' | 'playing' | 'finished';
export type SnowDoing = 'normal' | 'making' | 'stunned' | 'safe';

export interface SnowPlayerView {
	id: number;
	name: string;
	look: string;
	bot: boolean;
	team: number;
	/** Where they were at `tick`, in units, and the tiles they walk on to. */
	x: number;
	y: number;
	path: SnowTile[];
	direction: number;
	health: number;
	/** Your own only: how many another holds is not told (0). */
	balls: number;
	doing: SnowDoing;
	/** When that ends (0: it does not). */
	until: number;
	thrownAt: number;
	/** Fell backwards. */
	back: boolean;
	points: number;
	hits: number;
	stuns: number;
}

export interface SnowBallView extends SnowFlight {
	id: number;
	by: number;
	/** When and where it was thrown. */
	at: number;
	x: number;
	y: number;
}

export interface SnowEvent {
	seq: number;
	at: number;
	type: 'go' | 'end' | 'throw' | 'hit' | 'stun' | 'splash' | 'make' | 'pick' | 'tree';
	/** Whom it is about, and the place of it (units, and how high). */
	id: number;
	x: number;
	y: number;
	z: number;
}

export interface SnowSummary {
	id: number;
	host: string;
	players: number;
	state: SnowState;
	rules: SnowRules;
}

export interface SnowGameView extends Omit<SnowSummary, 'players'> {
	youAreHost: boolean;
	/** When the countdown or the match is over. */
	endsAt: number;
	/** The moment of the match the places of the players are of. */
	tick: number;
	points: [number, number];
	/** The team that won; -1: a draw. */
	winner: number;
	players: SnowPlayerView[];
	balls: SnowBallView[];
	/** How often each tree was hit, how many snowballs are in each machine and pile (as in the arena's lists). */
	trees: number[];
	machines: number[];
	piles: number[];
	log: SnowEvent[];
}

export interface SnowView {
	userId: number;
	/** The server's clock. */
	now: number;
	game: SnowGameView | null;
	games: SnowSummary[];
}

export const SNOW_ACTIONS = ['create', 'robot', 'join', 'leave', 'team', 'rules', 'bot', 'bot-remove', 'start', 'walk', 'throw', 'make'] as const;
export type SnowAction = (typeof SNOW_ACTIONS)[number];

/** Why an action was refused, for the player; what is not in here stays silent. */
export const SNOW_REFUSALS: Record<string, string> = {
	restarting: 'The website restarts soon: no new games for now.',
	no_table: 'This game does not exist any more.',
	table_full: 'This game is full.',
	already_started: 'The game has already started.',
	too_many_games: 'Too many games are open: join one of them.',
	not_host: 'Only the host can do that.',
	not_enough_players: 'A match needs players in at least two teams: wait for a friend or add a robot.',
	team_full: 'That team is full.',
	no_bot: 'There is no robot to remove.'
};
export const SNOW_SILENT = ['not_started', 'no_way', 'no_ball', 'not_now'];

/** Whether a held arrow key has to send a player on again: a throw or a fall ended their way while the key stayed down. */
export const snowStopped = (player: Pick<SnowPlayerView, 'path' | 'doing'>, sentAgo: number): boolean => !player.path.length && player.doing !== 'making' && player.doing !== 'stunned' && sentAgo > 300;
