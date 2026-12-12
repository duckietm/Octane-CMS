/**
 * Splash Duel: two players on a plank over the pool, a pillow each. A hit pushes the other off balance (to the side
 * it was swung to), a block caught in time stops it and leaves the one who swung dizzy, steadying brings your own
 * balance back to the middle but leaves you open. Nobody stands still for long: a lean grows by itself, faster as the
 * round goes on. Lean too far and you fall in the water: the other wins the round. What the server (which decides
 * everything) and the browser (which only draws) share lives here.
 */

export interface SplashDuelRules {
	/** The rounds to win the match: 1, 2 (best of three) or 3 (best of five). */
	rounds: number;
}

export const SPLASHDUEL_DEFAULT_RULES: SplashDuelRules = { rounds: 2 };

/** The rules asked for, kept within bounds; what was not sent stays as in `base`. */
export const readSplashDuelRules = (raw: unknown, base: SplashDuelRules = SPLASHDUEL_DEFAULT_RULES): SplashDuelRules => {
	const value = (raw ?? {}) as Partial<Record<keyof SplashDuelRules, unknown>>;
	const rounds = typeof value.rounds === 'number' && Number.isFinite(value.rounds) ? Math.min(3, Math.max(1, Math.trunc(value.rounds))) : base.rounds;
	return { rounds };
};

export const SPLASHDUEL = {
	stepMs: 20,
	countdownMs: 3000,
	/** The pause after a fall, before the next round. */
	betweenMs: 3000,
	/** A round past this: the one leaning furthest falls. */
	roundMs: 90_000,
	/** The pillow up before it lands: long enough to see it coming (and block) over the internet. */
	windupMs: 500,
	/** From one swing to the next. */
	hitCooldownMs: 900,
	/** How long a block holds, and from one block to the next. */
	blockMs: 450,
	blockCooldownMs: 1300,
	/** Steadying: how long it takes (open to hits all along) and how much lean it takes away. */
	steadyMs: 600,
	steadyAmount: 0.45,
	steadyCooldownMs: 700,
	/** Dizzy after a blocked swing: nothing to do. */
	stunMs: 900,
	/** A hit's push, a blocked hit's, and the swing's own sway for the one who swings. */
	hitPush: 0.32,
	blockedPush: 0.04,
	swingSway: 0.06,
	/** The lean grows by itself: by this much of itself a second, plus this much more for every second of the round. */
	wobble: 0.35,
	wobbleGrowth: 0.012,
	/** A little shake now and then, so that nobody stands perfectly still. */
	shake: 0.05,
	/** Lean this far (either way) and you fall. */
	fall: 1
} as const;

/**
 * The hotel badges for matches won (the wins counted on the Games page): given in the hotel when a player reaches
 * them. Their pictures are in /assets/games/splashduel/badges, to copy into the hotel's badge folder.
 */
export const SPLASHDUEL_BADGES: readonly { code: string; wins: number; name: string }[] = [
	{ code: 'SPLASH1', wins: 1, name: 'Splash Duel: first win' },
	{ code: 'SPLASH10', wins: 10, name: 'Splash Duel: 10 wins' },
	{ code: 'SPLASH50', wins: 50, name: 'Splash Duel: 50 wins' },
	{ code: 'SPLASH100', wins: 100, name: 'Splash Duel: 100 wins' }
];

export const splashDuelBadgeImage = (code: string): string => `/assets/games/splashduel/badges/${code}.gif`;

// ---- what the server tells a player

export type SplashDuelState = 'waiting' | 'countdown' | 'playing' | 'between' | 'finished';
/** Doing nothing, the pillow up for a swing, guarding, steadying, dizzy, in the water. */
export type SplashDuelPose = 'idle' | 'windup' | 'block' | 'steady' | 'stunned' | 'fallen';

export interface SplashDuelPlayerView {
	userId: number;
	name: string;
	look: string;
	bot: boolean;
	you: boolean;
	/** 0: on the left of the plank, 1: on the right. */
	seat: number;
	/** The rounds won. */
	wins: number;
	/** The lean: -1 (falls to the left) to 1 (falls to the right), and how fast it grows (a second). */
	balance: number;
	drift: number;
	pose: SplashDuelPose;
	/** The swing's side: -1 to the left, 1 to the right. */
	side: number;
	/** How long the pose goes on, ms. */
	poseLeft: number;
	/** How long before a swing, a block, steadying are possible again, ms. */
	hitIn: number;
	blockIn: number;
	steadyIn: number;
}

export interface SplashDuelEvent {
	seq: number;
	ago: number;
	type: 'join' | 'leave' | 'countdown' | 'go' | 'swing' | 'hit' | 'blocked' | 'block' | 'steady' | 'fall' | 'round' | 'end';
	userId: number;
	a: number;
}

export interface SplashDuelSummary {
	id: number;
	host: string;
	players: number;
	state: SplashDuelState;
	rules: SplashDuelRules;
}

export interface SplashDuelGameView extends Omit<SplashDuelSummary, 'players'> {
	youAreHost: boolean;
	/** The round being played, from 1. */
	round: number;
	/** The countdown's, the pause's or the round's time left, ms. */
	timeLeft: number;
	winner: number;
	players: SplashDuelPlayerView[];
	log: SplashDuelEvent[];
}

export interface SplashDuelView {
	userId: number;
	game: SplashDuelGameView | null;
	games: SplashDuelSummary[];
	/** Badges just given in the hotel for the matches won (told once). */
	badges?: string[];
}

export type SplashDuelAction = 'create' | 'robot' | 'join' | 'leave' | 'rules' | 'bot' | 'bot-remove' | 'start' | 'hit' | 'block' | 'steady';
export const SPLASHDUEL_ACTIONS: SplashDuelAction[] = ['create', 'robot', 'join', 'leave', 'rules', 'bot', 'bot-remove', 'start', 'hit', 'block', 'steady'];

/** Why an action was refused, for the player. The game's own refusals (not ready yet, ...) stay silent. */
export const SPLASHDUEL_REFUSALS: Record<string, string> = {
	no_table: 'This game does not exist any more.',
	table_full: 'This game is full.',
	already_started: 'The game has already started.',
	too_many_games: 'Too many games are open: join one of them.',
	not_host: 'Only the host can do that.',
	not_enough_players: 'Two players to start: wait for a friend or add a robot.',
	no_bot: 'There is no robot to remove.'
};
export const SPLASHDUEL_SILENT = ['not_ready', 'busy', 'not_started'];
