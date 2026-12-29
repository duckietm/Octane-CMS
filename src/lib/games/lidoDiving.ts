import { LIDO_ROOMS, type LidoArea } from './lidoDivingRooms';

/**
 * Lido Diving: what the server and the browser both know of the game. The two rooms of the public pool, the way
 * through them, and the dive itself: run down the high board, jump at its very end, show tricks on the way down and
 * go into the water well. The server plays every dive (server/games/lidoDiving.ts); the browser runs the same steps
 * in between its answers, so that a dive looks smooth and answers the keys at once.
 *
 * All times are in milliseconds. A dive moves in steps of a tenth of a second, on the 722 pixels wide pictures of
 * the tower and the pool.
 */

export type { LidoArea } from './lidoDivingRooms';

export const LIDO = {
	/** A step of a dive, and a tile walked or swum. */
	tickMs: 100,
	walkMs: 300,
	/** In the lift, and in the splash. */
	liftMs: 1500,
	splashMs: 1500,
	/** The next in the queue goes up this long after a dive: the jury and the big screen show its points first. */
	nextMs: 4500,
	/** Who still stands on the board after this long falls off. */
	boardMs: 15_000,
	/** The last part of it is counted down for them. */
	hurryMs: 5000,
	/** A jump this long after running off the end still counts: the answer of a key takes a moment to arrive. */
	lateMs: 250,
	/** A trick counts once it is shown this long; into the water in one not shown this long is a belly flop. */
	trickMs: 700,
	entryMs: 300,
	/** The keys held keep running this long without a word from the browser. */
	runMs: 1200,
	topSpeed: 3.2,
	/** The board starts at x 545, and ends at 396. */
	boardStart: 545,
	boardEnd: 396,
	/** How long the others can give points. */
	voteMs: 12_000,
	/** A cheer is seen this long, and the next can come this long after it. */
	cheerMs: 2600,
	cheerEveryMs: 1500,
	maxQueue: 10,
	maxPlayers: 30,
	/** A dive the jury gives this much (of 10) is a win in the scores. */
	greatScore: 8
} as const;

/** The tricks, by the key that shows each. S also turns the diver upside down, or back up. */
export const LIDO_TRICKS = ['w', 'e', 'a', 's', 'd', 'z', 'x'] as const;
export type LidoTrick = (typeof LIDO_TRICKS)[number];

export const LIDO_TRICK_NAMES: Record<LidoTrick, string> = { w: 'Star', e: 'Guitar', a: 'Muscles', s: 'Somersault', d: 'Cannonball', z: 'Punch', x: 'Dive' };

/** The swimwear: its colours and its two kinds. */
export const LIDO_SUITS = ['#de3d35', '#48a9df', '#e8cd36', '#5cab49', '#9c5ec4', '#ef7fb2', '#f08a2c', '#3a3a44'] as const;
export const LIDO_CUTS = ['swimsuit', 'trunks'] as const;
export type LidoCut = (typeof LIDO_CUTS)[number];

export const LIDO_ACTIONS = ['join', 'leave', 'move', 'go', 'stop', 'suit', 'clothes', 'run', 'key', 'vote', 'cheer'] as const;
export type LidoAction = (typeof LIDO_ACTIONS)[number];

/** What a visitor can do to cheer, for everybody to see. */
export const LIDO_CHEERS = ['clap', 'wave', 'wow'] as const;
export type LidoCheer = (typeof LIDO_CHEERS)[number];

/** Where a player can ask to be brought: the diving queue, a changing stall, the other pool. */
export const LIDO_GOALS = ['dive', 'change', 'door'] as const;
export type LidoGoal = (typeof LIDO_GOALS)[number];

/** Why the server refused something, in words (translated on the page). */
export const LIDO_REFUSALS: Record<string, string> = {
	restarting: 'The website restarts soon: no new games for now.',
	not_in: 'You are not in the Lido any more. Step in again!',
	in_water: 'Get out of the water to change.',
	queue_full: 'The queue for the diving board is full. Try again in a moment.',
	no_way: 'You can not get there from here.',
	seat_taken: 'Somebody already sits there. Choose another seat.',
	no_vote: 'This dive can not be rated any more.'
};

/** The regulars, who rate every dive: each in the middle of a bench, which is two tiles wide. */
export const LIDO_JURY = [
	{ name: 'Splash Sam', look: 'hr-893-48.hd-180-2.ch-3030-81.lg-275-82.sh-290-91', suit: '#48a9df', cut: 'trunks', x: 22.25, y: 3, direction: 4 },
	{ name: 'Sunny', look: 'hr-515-33.hd-600-1.ch-635-73.lg-716-82.sh-735-68', suit: '#e8cd36', cut: 'swimsuit', x: 20.5, y: 3, direction: 4 },
	{ name: 'Captain Duck', look: 'hr-828-45.hd-180-1.ch-3215-92.lg-3023-110.sh-305-62', suit: '#5cab49', cut: 'trunks', x: 18.5, y: 3, direction: 4 },
	{ name: 'Coral', look: 'hr-890-45.hd-600-1.ch-665-92.lg-720-82.sh-907-62', suit: '#ef7fb2', cut: 'swimsuit', x: 16, y: 5.5, direction: 2 },
	{ name: 'Old Finn', look: 'hr-100-61.hd-180-3.ch-210-66.lg-270-82.sh-290-91', suit: '#f08a2c', cut: 'trunks', x: 16, y: 9.5, direction: 2 }
] as const;

/** The spectators on the other benches, who cheer when the jury shows its points. The free places are for the players. */
export const LIDO_CROWD = [
	{ look: 'hr-893-37.hd-180-10', suit: '#de3d35', cut: 'trunks', x: 14, y: 9, direction: 2 },
	{ look: 'hr-515-45.hd-600-8', suit: '#5cab49', cut: 'swimsuit', x: 14, y: 10, direction: 2 },
	{ look: 'hr-100-42.hd-180-1', suit: '#48a9df', cut: 'trunks', x: 14, y: 12, direction: 2 },
	{ look: 'hr-890-61.hd-600-1', suit: '#9c5ec4', cut: 'swimsuit', x: 14, y: 14, direction: 2 },
	{ look: 'hr-515-61.hd-600-10', suit: '#f08a2c', cut: 'swimsuit', x: 16, y: 7, direction: 2 },
	{ look: 'hr-828-33.hd-180-8', suit: '#e8cd36', cut: 'trunks', x: 16, y: 11, direction: 2 },
	{ look: 'hr-890-33.hd-600-3', suit: '#ef7fb2', cut: 'swimsuit', x: 16, y: 14, direction: 2 }
] as const;

// ---- the rooms

export type LidoTile = [x: number, y: number];

/** Tiles this high and up are dry. */
export const LIDO_DRY = 7;
/** Furniture one can stand on. */
const PASSABLE = ['poolEnter', 'poolExit', 'poolBooth', 'poolLift', 'queue_tile2'];

/** The lift of the tower, and from there the queue for it. */
export const LIDO_QUEUE: LidoTile[] = [
	[26, 4],
	[26, 5],
	[26, 6],
	[26, 7],
	[25, 7],
	[24, 7],
	[23, 7],
	[22, 7],
	[21, 7],
	[21, 8],
	[21, 9]
];

/** Where the hotel's door brings a player in, and where the two rooms meet: the tile walked to, and where one comes out. */
export const LIDO_SPAWN: LidoTile = [2, 25];
export const LIDO_DOORS: Record<LidoArea, { to: LidoArea; tile: LidoTile; out: LidoTile; direction: number }> = {
	pool: { to: 'diving', tile: [25, 9], out: [9, 21], direction: 2 },
	diving: { to: 'pool', tile: [8, 21], out: [24, 9], direction: 6 }
};
export const LIDO_BOOTHS: LidoTile[] = [
	[17, 11],
	[17, 9]
];

const same = (one: LidoTile, other: LidoTile) => one[0] === other[0] && one[1] === other[1];

/** Whether a tile is the way to the other room. */
export const lidoDoorAt = (area: LidoArea, [x, y]: LidoTile): boolean => (area === 'pool' ? x === 25 && (y === 9 || y === 10) : x - y <= -13 && (lidoHeight(area, x, y) ?? 0) >= LIDO_DRY);
export const lidoBoothAt = (area: LidoArea, tile: LidoTile): boolean => area === 'pool' && LIDO_BOOTHS.some((booth) => same(booth, tile));

/** The height of a tile; null where there is no floor. */
export const lidoHeight = (area: LidoArea, x: number, y: number): number | null => {
	const height = LIDO_ROOMS[area].heights[y]?.[x];
	return height !== undefined && height >= '0' && height <= '9' ? Number(height) : null;
};

const blocked = Object.fromEntries((['pool', 'diving'] as const).map((area) => [area, new Set(LIDO_ROOMS[area].furniture.filter(([sprite]) => !PASSABLE.includes(sprite)).map(([, x, y]) => `${x},${y}`))])) as Record<LidoArea, Set<string>>;
const ladders = Object.fromEntries((['pool', 'diving'] as const).map((area) => [area, new Set(LIDO_ROOMS[area].furniture.filter(([sprite]) => sprite === 'poolEnter' || sprite === 'poolExit').map(([, x, y]) => `${x},${y}`))])) as Record<LidoArea, Set<string>>;

export const lidoWalkable = (area: LidoArea, x: number, y: number): boolean => lidoHeight(area, x, y) !== null && !blocked[area].has(`${x},${y}`);

/** The chairs and benches a player can sit on, with the way each faces; not those of the jury and the spectators. */
export const LIDO_SEATS = Object.fromEntries(
	(['pool', 'diving'] as const).map((area) => [
		area,
		LIDO_ROOMS[area].furniture
			.filter(([sprite, x, y]) => /^pool_(chair|2sofa)/.test(sprite) && (area === 'pool' || ![...LIDO_JURY, ...LIDO_CROWD].some((other) => Math.abs(other.x - x) < 1 && Math.abs(other.y - y) < 1)))
			.map(([, x, y, , direction]) => ({ x, y, direction }))
	])
) as Record<LidoArea, { x: number; y: number; direction: number }[]>;

/** The seat on a tile; undefined where there is none. */
export const lidoSeatAt = (area: LidoArea, x: number, y: number) => LIDO_SEATS[area].find((seat) => seat.x === x && seat.y === y);

const STEPS: LidoTile[] = [
	[0, -1],
	[1, 0],
	[0, 1],
	[-1, 0],
	[1, -1],
	[1, 1],
	[-1, 1],
	[-1, -1]
];

/** The shortest way to a tile, without the tile one is on; null when there is none. Into the water only in swimwear, and by the steps; onto a seat only to sit there. */
export const lidoPath = (area: LidoArea, from: LidoTile, to: LidoTile, swimwear: boolean): LidoTile[] | null => {
	const [tx, ty] = to;
	const target = lidoHeight(area, tx, ty);
	if (same(from, to)) return [];
	const seat = lidoSeatAt(area, tx, ty) !== undefined;
	if (target === null || !(seat || lidoWalkable(area, tx, ty)) || (!swimwear && target < LIDO_DRY)) return null;

	const before = new Map<string, LidoTile | null>([[from.join(), null]]);
	const open: LidoTile[] = [from];
	for (let index = 0; index < open.length; index++) {
		const [x, y] = open[index];
		if (x === tx && y === ty) break;
		const height = lidoHeight(area, x, y) ?? 0;
		for (const [dx, dy] of STEPS) {
			const next: LidoTile = [x + dx, y + dy];
			const key = next.join();
			if (before.has(key) || !(lidoWalkable(area, next[0], next[1]) || (seat && same(next, to)))) continue;
			const there = lidoHeight(area, next[0], next[1]) ?? 0;
			if (!swimwear && there < LIDO_DRY) continue;
			if (Math.abs(height - there) > 1 && !ladders[area].has(`${x},${y}`) && !ladders[area].has(key)) continue;
			if (dx && dy && (!lidoWalkable(area, x + dx, y) || !lidoWalkable(area, x, y + dy))) continue;
			before.set(key, [x, y]);
			open.push(next);
		}
	}

	if (!before.has(to.join())) return null;
	const way: LidoTile[] = [];
	for (let tile: LidoTile = to; !same(tile, from); tile = before.get(tile.join())!) way.push(tile);
	return way.reverse();
};

/** The middle of a tile (or of a place between two) on the room's picture. */
export const lidoPoint = (area: LidoArea, x: number, y: number, z: number): [x: number, y: number] => {
	const room = LIDO_ROOMS[area];
	return [room.ox + 16 + (x - y) * 16, room.oy - 2 + (x + y) * 8 - z * 8];
};

/** The tile at a point of the room's picture; null beside the floor. */
export const lidoTileAt = (area: LidoArea, px: number, py: number, fits: (height: number, x: number, y: number) => boolean = () => true, reach = 1.25): LidoTile | null => {
	let best: LidoTile | null = null;
	let nearest = reach;
	LIDO_ROOMS[area].heights.forEach((row, y) => {
		for (let x = 0; x < row.length; x++) {
			const height = lidoHeight(area, x, y);
			if (height === null || !fits(height, x, y)) continue;
			const [sx, sy] = lidoPoint(area, x, y, height);
			const distance = Math.abs((px - sx) / 16) + Math.abs((py - sy) / 8);
			if (distance < nearest) {
				nearest = distance;
				best = [x, y];
			}
		}
	});
	return best;
};

/** The way one faces after a step: 0 is up and right on the screen, then clockwise. */
export const lidoDirection = (dx: number, dy: number, otherwise: number): number => {
	if (!dx && !dy) return otherwise;
	if (dx > 0) return 2 + Math.sign(dy);
	if (dx < 0) return 6 - Math.sign(dy);
	return dy > 0 ? 4 : 0;
};

// ---- the dive

export type LidoPhase = 'lift' | 'run' | 'air' | 'splash';

export interface LidoDive {
	id: number;
	userId: number;
	phase: LidoPhase;
	phaseAt: number;
	/** When it stepped onto the board: hops there do not give more time. */
	boardedAt: number;
	/** Up at the tower, or already down at the pool. */
	tower: boolean;
	x: number;
	y: number;
	speed: number;
	/** How fast it goes up (or down). */
	velocity: number;
	/** The right way up, or upside down. */
	up: boolean;
	/** The pose shown: std, run, jmp, or j + u(p) or d(own) + the trick. */
	action: string;
	poseAt: number;
	/** Runs until then: the keys held say so again and again. */
	runUntil: number;
	/** When it ran off the end of the board without a jump. */
	offAt: number;
	/** How good the jump was (0-1), and the tricks shown long enough. */
	jump: number;
	tricks: LidoTrick[];
}

export const newLidoDive = (id: number, userId: number, now: number): LidoDive => ({
	id,
	userId,
	phase: 'lift',
	phaseAt: now,
	boardedAt: now,
	tower: true,
	x: LIDO.boardStart,
	y: 99,
	speed: 0,
	velocity: 0,
	up: true,
	action: 'std',
	poseAt: now,
	runUntil: 0,
	offAt: 0,
	jump: 0,
	tricks: []
});

/** The board under a place, and the water under a place. */
const boardAt = (x: number) => 99 + (LIDO.boardStart - x) / 2;
const waterAt = (x: number) => 310 + (429 - x) / 2;

/** The trick a pose shows. */
export const lidoTrickOf = (action: string): LidoTrick | null => (/^j[ud]/.test(action) ? ((LIDO_TRICKS as readonly string[]).includes(action[2]) ? (action[2] as LidoTrick) : null) : null);

const fly = (dive: LidoDive, at: number, velocity: number) => {
	dive.phase = 'air';
	dive.phaseAt = at;
	dive.poseAt = at;
	dive.action = 'jmp';
	dive.velocity = velocity;
};

/** How good a jump from this place at this speed is: the very end at full speed is 1. */
const jumpAt = (x: number, speed: number) => Math.min(1, Math.max(0, (LIDO.boardStart - x) / (LIDO.boardStart - LIDO.boardEnd - 7)) ** 3) * (speed / LIDO.topSpeed);

/** A step of a dive. `running` says whether the keys are held; left out, what the server last heard of them counts. */
export const stepLidoDive = (dive: LidoDive, at: number, running = at <= dive.runUntil): void => {
	if (dive.phase === 'lift') {
		if (at - dive.phaseAt >= LIDO.liftMs) {
			dive.phase = 'run';
			dive.phaseAt = at;
			dive.boardedAt = at;
		}
	} else if (dive.phase === 'run') {
		dive.speed = running ? Math.min(LIDO.topSpeed, dive.speed + 0.5) : Math.max(0, dive.speed - 0.5);
		dive.x -= 2 * dive.speed;
		dive.y += dive.speed;
		dive.action = dive.speed > 0.01 ? 'run' : 'std';
		if (dive.x <= LIDO.boardEnd) {
			fly(dive, at, 1);
			dive.offAt = at;
		} else if (at - dive.boardedAt > LIDO.boardMs) {
			dive.x = 393;
			dive.y = 175;
			fly(dive, at, 1);
		}
	} else if (dive.phase === 'air') {
		dive.x -= 2 * dive.speed;
		dive.y += dive.speed - dive.velocity;
		dive.velocity = Math.max(-12, dive.velocity - 1.5);
		dive.speed = Math.max(0, dive.speed - 0.08);

		const trick = lidoTrickOf(dive.action);
		if (trick && at - dive.poseAt >= LIDO.trickMs && !dive.tricks.includes(trick)) dive.tricks = [...dive.tricks, trick];

		// A little hop comes down on the board again: it starts all over, or hops there would count as tricks.
		if (dive.tower && dive.x > 393 && dive.y >= boardAt(dive.x)) {
			dive.y = boardAt(dive.x);
			dive.phase = 'run';
			dive.action = 'std';
			dive.velocity = 0;
			dive.up = true;
			dive.jump = 0;
			dive.tricks = [];
		}
		if (dive.tower && dive.y > 511) {
			dive.tower = false;
			dive.y = -20;
		}
		if (!dive.tower && dive.y >= waterAt(dive.x)) {
			dive.y = waterAt(dive.x);
			dive.phase = 'splash';
			dive.phaseAt = at;
		}
	}
};

/** A key of the diver: space jumps, the others show a trick in the air. */
export const pressLidoDive = (dive: LidoDive, key: string, at: number): void => {
	if (key === 'space') {
		const late = dive.phase === 'air' && dive.offAt > 0 && at - dive.offAt <= LIDO.lateMs;
		if (dive.phase !== 'run' && !late) return;
		if (dive.phase === 'run' && at - dive.boardedAt > LIDO.boardMs) return;
		dive.jump = jumpAt(dive.x, dive.speed);
		dive.offAt = 0;
		fly(dive, at, 5 + Math.max(0, (523 - Math.max(dive.x, LIDO.boardEnd)) / 22) * dive.speed);
		return;
	}
	const trick = LIDO_TRICKS.find((each) => each === key);
	if (!trick || dive.phase !== 'air') return;
	// The same trick again goes on (but a flip turns again, once it is round).
	if (lidoTrickOf(dive.action) === trick && (trick !== 's' || at - dive.poseAt < LIDO.trickMs)) return;
	dive.offAt = 0;
	if (trick === 's') dive.up = !dive.up;
	dive.action = `j${dive.up ? 'u' : 'd'}${trick}`;
	dive.poseAt = at;
};

// ---- the points

/** How a dive goes into the water. */
export type LidoEntry = 'dive' | 'bomb' | 'plain' | 'flop';

export const LIDO_ENTRY_NAMES: Record<LidoEntry, string> = { dive: 'A perfect dive!', bomb: 'What a splash!', plain: 'Feet first', flop: 'Belly flop!' };

const ENTRY_POINTS: Record<LidoEntry, number> = { dive: 3, bomb: 2.4, plain: 0.8, flop: 0 };

/** Head first and stretched is a dive, a cannonball a bomb; still turning, or a trick begun too late, is a belly flop. */
export const lidoEntry = (dive: LidoDive, at: number): LidoEntry => {
	const trick = lidoTrickOf(dive.action);
	if (!trick) return 'plain';
	if (trick === 's' || at - dive.poseAt < LIDO.entryMs) return 'flop';
	if (trick === 'x' && !dive.up) return 'dive';
	if (trick === 'd') return 'bomb';
	return dive.up ? 'plain' : 'flop';
};

/** What a dive is worth, 0-10: the jump 3, the tricks 4, going into the water 3. */
export const lidoPoints = (jump: number, tricks: number, entry: LidoEntry): number => jump * 3 + Math.min(4, tricks * 0.6) + ENTRY_POINTS[entry];

export interface LidoResult {
	id: number;
	userId: number;
	name: string;
	jump: number;
	tricks: LidoTrick[];
	entry: LidoEntry;
	/** The points of each of the jury (in its order), and their average. */
	jury: number[];
	score: number;
	/** When it went into the water, and until when the others can give points. */
	at: number;
	until: number;
	/** The average the other players gave, how many did, and what you gave. */
	crowd: number | null;
	votes: number;
	yours: number | null;
	/** The best dive the hotel ever saw. */
	record: boolean;
}

export interface LidoPlayerView {
	id: number;
	name: string;
	look: string;
	area: LidoArea;
	x: number;
	y: number;
	/** The tiles still to walk; the first is reached LIDO.walkMs after stepAt. */
	path: LidoTile[];
	stepAt: number;
	direction: number;
	/** The swimwear worn; null in their own clothes. */
	suit: string | null;
	cut: LidoCut;
	/** The cheer going on, and since when. */
	cheer: { kind: LidoCheer; at: number } | null;
}

export interface LidoBest {
	name: string;
	look: string;
	score: number;
}

export interface LidoView {
	userId: number;
	/** The server's clock, which all times here are on. */
	now: number;
	/** The pool one is in; null before stepping in. */
	pool: {
		players: LidoPlayerView[];
		/** Who waits for the board, the first first. */
		queue: number[];
		dive: LidoDive | null;
		/** The moment the dive is told of. */
		tick: number;
		last: LidoResult | null;
		/** Standing in a stall (or at the lift in clothes): choose the swimwear. */
		changing: boolean;
		/** Being brought to the board. */
		going: boolean;
	} | null;
	/** How many are in the Lido, and the best dives of today. */
	inside: number;
	best: LidoBest[];
	/** The best dive ever; null before the first. */
	record: LidoBest | null;
}

/** Where a player is on the way at a moment, and whether they sit there. */
export const lidoWhere = (player: LidoPlayerView, now: number): { x: number; y: number; z: number; direction: number; moving: boolean; sits: boolean } => {
	const gone = Math.max(0, now - player.stepAt);
	const steps = Math.min(player.path.length, Math.floor(gone / LIDO.walkMs));
	const [x, y] = steps ? player.path[steps - 1] : [player.x, player.y];
	const next = player.path[steps];
	const z = lidoHeight(player.area, x, y) ?? 0;
	if (!next) {
		const seat = lidoSeatAt(player.area, x, y);
		if (seat) return { x, y, z, direction: seat.direction, moving: false, sits: true };
		const before = steps > 1 ? player.path[steps - 2] : [player.x, player.y];
		return { x, y, z, direction: steps ? lidoDirection(x - before[0], y - before[1], player.direction) : player.direction, moving: false, sits: false };
	}
	const part = (gone - steps * LIDO.walkMs) / LIDO.walkMs;
	const nextZ = lidoHeight(player.area, next[0], next[1]) ?? z;
	return { x: x + (next[0] - x) * part, y: y + (next[1] - y) * part, z: z + (nextZ - z) * part, direction: lidoDirection(next[0] - x, next[1] - y, player.direction), moving: true, sits: false };
};

/** How high the water stands above the bottom, in heights of the room: up to the chest. */
export const LIDO_WATER_DEEP = 2.25;

/**
 * How a player is to the water: how deep their feet are under it (0 or less is out of it) and the tile where the water
 * is. Null for who is nowhere near. A step from the edge into the water is a fall: it only is water from the surface on.
 */
export const lidoWade = (player: LidoPlayerView, now: number): { deep: number; tile: LidoTile; edge: 'in' | 'out' | null } | null => {
	const steps = Math.min(player.path.length, Math.floor(Math.max(0, now - player.stepAt) / LIDO.walkMs));
	const from: LidoTile = steps ? player.path[steps - 1] : [player.x, player.y];
	const to = player.path[steps] ?? from;
	const [fromZ, toZ] = [from, to].map(([x, y]) => lidoHeight(player.area, x, y) ?? LIDO_DRY);
	if (fromZ >= LIDO_DRY && toZ >= LIDO_DRY) return null;
	if (fromZ < LIDO_DRY && toZ < LIDO_DRY) return { deep: LIDO_WATER_DEEP, tile: to, edge: null };
	const [tile, low] = toZ < fromZ ? [to, toZ] : [from, fromZ];
	return { deep: Math.min(LIDO_WATER_DEEP, low + LIDO_WATER_DEEP - lidoWhere(player, now).z), tile, edge: toZ < fromZ ? 'in' : 'out' };
};
