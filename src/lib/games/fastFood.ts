/**
 * Fast Food, ported from the hotel's own game (Polaris `FastFoodMatch`, Octane `FastFoodView`): each player has a
 * table, two diners waiting and a plate hanging up high. Drop the plate, open its parachute as late as you dare: too
 * late, it lands too fast and the food is lost. A plate served safely is a star; the first to fill their stars wins.
 * What the server (which decides everything) and the browser (which only draws, moving the plates on between two
 * answers) share lives here.
 */

export interface FastFoodRules {
	/** The tables (players): 2 or 3. */
	tables: number;
	/** The plates to serve to win: 3 to 6. */
	plates: number;
	bots: boolean;
	powers: boolean;
}

export const FASTFOOD_DEFAULT_RULES: FastFoodRules = { tables: 3, plates: 6, bots: true, powers: true };

/** The rules asked for, kept within bounds; what was not sent stays as in `base`. */
export const readFastFoodRules = (raw: unknown, base: FastFoodRules = FASTFOOD_DEFAULT_RULES): FastFoodRules => {
	const value = (raw ?? {}) as Partial<Record<keyof FastFoodRules, unknown>>;
	const whole = (input: unknown, low: number, high: number, fallback: number) => (typeof input === 'number' && Number.isFinite(input) ? Math.min(high, Math.max(low, Math.trunc(input))) : fallback);
	return {
		tables: whole(value.tables, 2, 3, base.tables),
		plates: whole(value.plates, 3, 6, base.plates),
		bots: typeof value.bots === 'boolean' ? value.bots : base.bots,
		powers: typeof value.powers === 'boolean' ? value.powers : base.powers
	};
};

/** The power-ups. */
export const MISSILE = 1;
export const SHIELD = 2;
export const BIG_PARACHUTE = 3;

/** A food and how it falls: its gravity, its parachute's braking, its parachute's speed (heights a second). */
export interface Food {
	name: 'soup' | 'pizza' | 'burger' | 'tray' | 'cake';
	gravity: number;
	brake: number;
	terminal: number;
}

export const FASTFOOD = {
	stepMs: 10,
	countdownMs: 4000,
	/** How long the kitchen takes to make the next plate, and a false start's penalty on top. */
	plateTimerMs: 1600,
	falseStartPenaltyMs: 1500,
	/** A player's "open" may arrive this late: a landing is only decided that long after the plate touched. */
	lagMs: 350,
	missileMs: 900,
	gameMs: 300_000,
	/** The fastest a plate may touch the table and stay whole, in heights a second. */
	safeSpeed: 0.3,
	bigBrake: 10,
	bigTerminal: 0.08,
	powerChance: 0.4,
	/** The original's foods, a tray twice. */
	foods: [
		{ name: 'soup', gravity: 0.55, brake: 3.2, terminal: 0.12 },
		{ name: 'pizza', gravity: 0.55, brake: 3.4, terminal: 0.12 },
		{ name: 'burger', gravity: 0.6, brake: 3.2, terminal: 0.12 },
		{ name: 'tray', gravity: 0.62, brake: 3.0, terminal: 0.13 },
		{ name: 'cake', gravity: 0.7, brake: 2.8, terminal: 0.14 },
		{ name: 'tray', gravity: 0.62, brake: 3.0, terminal: 0.13 }
	] satisfies Food[]
} as const;

/**
 * Moves a plate on as the game does, in steps of `stepMs` (speed += acceleration, a parachute never slower than its
 * terminal speed, height -= speed), from y, v for `ms`. chute: under its parachute; big: the big parachute.
 */
export const fastFoodFly = (food: number, y: number, v: number, ms: number, chute: boolean, big: boolean): { y: number; v: number } => {
	const kind = FASTFOOD.foods[food] ?? FASTFOOD.foods[0];
	const dt = FASTFOOD.stepMs / 1000;
	let steps = Math.max(0, Math.floor(ms / FASTFOOD.stepMs));

	while (steps-- > 0 && y > 0) {
		if (chute) v = Math.max(v - kind.brake * (big ? FASTFOOD.bigBrake : 1) * dt, big ? FASTFOOD.bigTerminal : kind.terminal);
		else v += kind.gravity * dt;
		y -= v * dt;
	}

	return { y: Math.max(0, y), v };
};

// ---- what the server tells a player ----

/** Hanging up high, falling, under its parachute, falling with a burst one, served, lost. */
export type FastFoodPhase = 'hanging' | 'falling' | 'chute' | 'broken' | 'landed' | 'crashed';
export type FastFoodState = 'waiting' | 'countdown' | 'playing' | 'finished';

export interface FastFoodPlateView {
	id: number;
	/** An index of FASTFOOD.foods. */
	food: number;
	phase: FastFoodPhase;
	/** Its height, from 1 (up high) to 0 (the table), and its speed, as the server had them `ago` ms ago. */
	y: number;
	v: number;
	ago: number;
	/** How long ago it was dropped (-1: not yet). */
	elapsed: number;
	big: boolean;
	shield: boolean;
	falseStart: boolean;
	/** On the table, the landing not decided yet. */
	touched: boolean;
	speed: number;
	readyIn: number;
	endedAgo: number;
}

export interface FastFoodPlayerView {
	userId: number;
	name: string;
	look: string;
	bot: boolean;
	you: boolean;
	seat: number;
	stars: number;
	/** The power-up held: 0 none, or MISSILE, SHIELD, BIG_PARACHUTE. */
	held: number;
	plate: FastFoodPlateView | null;
}

export interface FastFoodEvent {
	seq: number;
	ago: number;
	type: 'join' | 'leave' | 'countdown' | 'go' | 'drop' | 'chute' | 'land' | 'crash' | 'falsestart' | 'powerup' | 'power' | 'missile' | 'hit' | 'end';
	userId: number;
	a: number;
	b: number;
	c: number;
}

export interface FastFoodSummary {
	id: number;
	host: string;
	players: number;
	maxPlayers: number;
	state: FastFoodState;
	rules: FastFoodRules;
}

export interface FastFoodGameView extends Omit<FastFoodSummary, 'players'> {
	youAreHost: boolean;
	timeLeft: number;
	winners: number[];
	players: FastFoodPlayerView[];
	missiles: { from: number; to: number; hitIn: number }[];
	log: FastFoodEvent[];
}

export interface FastFoodView {
	userId: number;
	/** The server's clock: an answer overtaken by a later one is not shown. */
	now: number;
	game: FastFoodGameView | null;
	games: FastFoodSummary[];
}

export type FastFoodAction = 'create' | 'join' | 'leave' | 'rules' | 'bot' | 'bot-remove' | 'start' | 'drop' | 'chute' | 'power';
export const FASTFOOD_ACTIONS: FastFoodAction[] = ['create', 'join', 'leave', 'rules', 'bot', 'bot-remove', 'start', 'drop', 'chute', 'power'];

/** Why an action was refused, for the player. The game's own refusals (too late, not ready, ...) stay silent. */
export const FASTFOOD_REFUSALS: Record<string, string> = {
	restarting: 'The website restarts soon: no new games for now.',
	no_table: 'This game does not exist any more.',
	table_full: 'This game is full.',
	already_started: 'The game has already started.',
	too_many_games: 'Too many games are open: join one of them.',
	not_host: 'Only the host can do that.',
	not_enough_players: 'Two players at least to start: invite a friend or add a robot.',
	no_bots: 'Robots are not allowed in this game.',
	no_bot: 'There is no robot to remove.',
	no_target: 'No plate in the air to aim at.'
};
export const FASTFOOD_SILENT = ['not_ready', 'no_plate', 'too_late', 'chute_broken', 'no_power', 'not_started'];
