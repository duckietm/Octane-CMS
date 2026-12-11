/**
 * Plate Drop: an original Octane CMS game. Every player drops dishes from the sky onto their own table; a dish
 * needs its parachute opened in time to land softly, and the later it opens the faster the dish is served. The
 * first to serve the agreed number of dishes wins. What is shared by the server (which decides everything) and the
 * browser (which only draws, moving the dishes on between two answers of the server) lives here.
 */

export interface PlateDropRules {
	/** Players at the table: 2 to 4. */
	seats: number;
	/** Dishes to serve to win: 3 to 8. */
	dishes: number;
	robots: boolean;
	powers: boolean;
}

export const DEFAULT_RULES: PlateDropRules = { seats: 4, dishes: 5, robots: true, powers: true };

export const readRules = (raw: unknown): PlateDropRules => {
	const value = (raw ?? {}) as Partial<Record<keyof PlateDropRules, unknown>>;
	const whole = (input: unknown, low: number, high: number, fallback: number) => (typeof input === 'number' && Number.isInteger(input) ? Math.min(high, Math.max(low, input)) : fallback);
	return {
		seats: whole(value.seats, 2, 4, DEFAULT_RULES.seats),
		dishes: whole(value.dishes, 3, 8, DEFAULT_RULES.dishes),
		robots: typeof value.robots === 'boolean' ? value.robots : DEFAULT_RULES.robots,
		powers: typeof value.powers === 'boolean' ? value.powers : DEFAULT_RULES.powers
	};
};

/** A kind of dish: heavier ones fall faster and need a stronger brake. Heights (1 = the sky, 0 = the table) a second. */
export interface DishKind {
	key: 'soup' | 'pizza' | 'burger' | 'cake';
	gravity: number;
	brake: number;
	terminal: number;
}

export const PHYSICS = {
	stepMs: 20,
	/** The fastest a dish may touch the table without breaking. */
	safeSpeed: 0.5,
	/** A dish served within this long of the fastest possible flight is a perfect one: it earns a power. */
	perfectMs: 220,
	/** The big parachute brakes this much harder. */
	jumboBrake: 5,
	/** The next dish after a served one, and after a broken one. */
	nextDishMs: 900,
	brokenDishMs: 2400,
	rocketFlightMs: 800,
	shieldMs: 15_000,
	countdownMs: 3000,
	dishes: [
		{ key: 'soup', gravity: 1.2, brake: 1.5, terminal: 0.16 },
		{ key: 'pizza', gravity: 1.5, brake: 1.9, terminal: 0.18 },
		{ key: 'burger', gravity: 1.8, brake: 2.3, terminal: 0.2 },
		{ key: 'cake', gravity: 2.1, brake: 2.7, terminal: 0.22 }
	] satisfies DishKind[]
} as const;

export const POWERS = ['rocket', 'shield', 'jumbo'] as const;
export type Power = (typeof POWERS)[number];

/** ready: hanging, waiting to be dropped. falling: no parachute yet. chute: under it. torn: its parachute was shot off. */
export type DishPhase = 'ready' | 'falling' | 'chute' | 'torn';

/**
 * Moves a dish on for `ms` in the game's own steps: without a parachute it speeds up, under one it slows down to
 * the parachute's own speed. Returns where it is and how fast; y 0 means it touched the table (v is the landing speed).
 */
export const fly = (kind: DishKind, y: number, v: number, ms: number, chute: boolean, jumbo: boolean): { y: number; v: number; ms: number } => {
	const dt = PHYSICS.stepMs / 1000;
	let steps = Math.max(0, Math.floor(ms / PHYSICS.stepMs));
	let used = 0;

	while (steps-- > 0 && y > 0) {
		if (chute) v = Math.max(kind.terminal, v - kind.brake * (jumbo ? PHYSICS.jumboBrake : 1) * dt);
		else v += kind.gravity * dt;
		y -= v * dt;
		used += PHYSICS.stepMs;
	}

	return { y: Math.max(0, y), v, ms: used };
};

/**
 * The latest moment (milliseconds after the drop) a parachute still lands this dish safely, and how long that
 * fastest flight takes from drop to table.
 */
export const fastestFlight = (kind: DishKind, jumbo: boolean): { open: number; total: number } => {
	let best = { open: 0, total: fly(kind, 1, 0, 600_000, true, jumbo).ms };

	for (let open = PHYSICS.stepMs; open < 10_000; open += PHYSICS.stepMs) {
		const fall = fly(kind, 1, 0, open, false, false);
		if (fall.y <= 0) break;
		const rest = fly(kind, fall.y, fall.v, 600_000, true, jumbo);
		if (rest.v <= PHYSICS.safeSpeed) best = { open, total: open + rest.ms };
	}

	return best;
};

// ---- what the server tells a player ----

export interface DishView {
	kind: number;
	phase: DishPhase;
	y: number;
	v: number;
	jumbo: boolean;
	/** Milliseconds until it may be dropped (ready dishes only). */
	readyIn: number;
}

export interface PlayerView {
	id: number;
	name: string;
	look: string;
	robot: boolean;
	you: boolean;
	seat: number;
	served: number;
	broken: number;
	power: Power | null;
	shield: boolean;
	dish: DishView | null;
}

export interface GameEvent {
	seq: number;
	type: 'served' | 'perfect' | 'broken' | 'power' | 'rocket' | 'hit' | 'blocked' | 'shield' | 'jumbo' | 'joined' | 'left' | 'win';
	player: number;
	/** The other player of a rocket, or the power's index. */
	other: number;
}

export interface GameSummary {
	id: number;
	host: string;
	players: number;
	rules: PlateDropRules;
	state: 'waiting' | 'countdown' | 'playing' | 'finished';
}

export interface GameView extends Omit<GameSummary, 'players'> {
	youAreHost: boolean;
	/** Milliseconds until the game starts (countdown). */
	startsIn: number;
	winner: number | null;
	players: PlayerView[];
	rockets: { from: number; to: number; hitsIn: number }[];
	events: GameEvent[];
}

export interface PlateDropView {
	game: GameView | null;
	games: GameSummary[];
}

export type PlateDropAction = 'create' | 'join' | 'leave' | 'rules' | 'robot' | 'robot-remove' | 'start' | 'again' | 'drop' | 'chute' | 'power';

/** Why an action was refused, in words for the player. */
export const REFUSALS: Record<string, string> = {
	no_game: 'This game does not exist any more.',
	full: 'This game is full.',
	started: 'This game has already started.',
	too_many: 'Too many games are open: join one of them.',
	not_host: 'Only the host can do that.',
	need_players: 'You need at least two players: invite a friend or add a robot.',
	no_robots: 'Robots are not allowed in this game.',
	no_robot: 'There is no robot to remove.',
	no_target: 'There is no dish in the air to aim at.'
};
