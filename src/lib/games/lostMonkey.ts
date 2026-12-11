/**
 * Lost Monkey (Habbo's iPhone game, ported from the hotel: Polaris LostMonkeyIsland/LostMonkeyManager and CopyWriter,
 * Octane LostMonkeyView, JungleJamGame, BananaDramaGame and CopyWriterView): what the browser and the server share.
 * The island is each player's own and kept in the database; its games (Jungle Jam, Banana Drama) are played in the
 * browser and scored on the server; Copy Writer is played at a table with others or robots.
 */

/** The player's island, as the server shows it (/api/games/lostmonkey). */
export interface LostMonkeyIslandView {
	hunger: number;
	energy: number;
	hygiene: number;
	fun: number;
	bananas: number;
	coins: number;
	/** The parts of the rocket built, 0 to rocketReady. */
	rocket: number;
	rocketReady: number;
	parts: number[];
	launches: number;
	colour: number;
	/** The monkey's name, chosen with its colour on the first visit (created). */
	name: string;
	created: boolean;
	asleep: boolean;
	/** The bunches on each banana tree (0 to 3), and when the next grows (ms). */
	trees: number[];
	nextBunch: number[];
	bananaPrice: number;
	/** 0 (happy) to 4 (miserable). */
	mood: number;
	tvIn: number;
	coinsToday: number;
	dailyCoins: number;
	launchReward: number;
	/** The most coins one game gives. */
	gameCoins: number;
	/** After a game: the coins it gave, the score that counted, and why it gave less than a tenth of it (if it did). */
	coinsWon?: number;
	scoreCounted?: number;
	scoreNote?: LostMonkeyScoreNote;
}

/** short: the game was too short (or too long) to count; game: a game gives no more than gameCoins; daily: the day's coins are all won. */
export type LostMonkeyScoreNote = 'short' | 'game' | 'daily';

export const LOSTMONKEY_ACTIONS = ['create', 'colour', 'harvest', 'feed', 'wash', 'tv', 'sleep', 'wake', 'bananas', 'build', 'launch', 'play', 'score'] as const;
export type LostMonkeyAction = (typeof LOSTMONKEY_ACTIONS)[number];

/** The island's own games, played in the browser. */
export const LOSTMONKEY_GAMES = ['junglejam', 'bananadrama'] as const;
export type LostMonkeyGame = (typeof LOSTMONKEY_GAMES)[number];

/** The monkey's name: 2 to 16 letters or numbers (spaces, - _ and ' allowed), starting with a letter or number. */
export const LOSTMONKEY_NAME = /^[\p{L}\p{N}][\p{L}\p{N} '_-]{1,15}$/u;

/** What a refused action says (English: the page translates it). */
export const LOSTMONKEY_REFUSALS: Record<string, string> = {
	asleep: 'Shh... your monkey is asleep. Wake him up first!',
	no_bananas: 'No banana left: pick some from the trees, or buy some at the machine.',
	not_hungry: 'Your monkey is not hungry.',
	too_soon: 'The TV is warming up, try again in a moment.',
	no_coins: "Not enough coins: play the island's games to win some!",
	rocket_ready: 'The rocket is ready: launch it!',
	rocket_not_ready: 'The rocket is not finished.',
	too_tired: 'Your monkey is too tired to play: let him sleep in the hammock.',
	bad_name: "Your monkey's name: 2 to 16 letters or numbers (spaces, - _ and ' allowed).",
	not_created: 'Choose your monkey first!',
	no_game: 'Something went wrong, try again.',
	no_tree: 'Something went wrong, try again.',
	bad_count: 'Something went wrong, try again.'
};

// ---- Copy Writer: the parrot shows a row of letters on the five coins, everybody types it back

export const COPYWRITER_LETTERS = 'ABXYZ';
export const COPYWRITER_SEATS = { min: 1, max: 8, default: 4 };

export interface CopyWriterSeatView {
	userId: number;
	name: string;
	/** The monkey's colour (0 to 8). */
	colour: number;
	bot: boolean;
	wins: number;
	you: boolean;
	awake: boolean;
	answered: boolean;
	/** The longest row typed back. */
	reached: number;
}

export interface CopyWriterTableView {
	id: number;
	state: 'waiting' | 'playing' | 'finished';
	size: number;
	host: boolean;
	round: number;
	phase: 'intro' | 'show' | 'answer' | 'result' | 'end' | '';
	/** The row's length this round (0 before the first). */
	length: number;
	/** The row: while the parrot shows it and after, never while one types it. */
	row: string;
	stepMs: number;
	timeLeft: number;
	elapsed: number;
	answerMs: number;
	players: CopyWriterSeatView[];
	winners: number[];
	/** Who left or slept through their turns ("left:name", "timeout:name"). */
	note: string;
}

export interface CopyWriterSummary {
	id: number;
	host: string;
	players: number;
	size: number;
	state: 'waiting' | 'playing' | 'finished';
}

export interface CopyWriterView {
	userId: number;
	table: CopyWriterTableView | null;
	tables: CopyWriterSummary[];
}

export const COPYWRITER_ACTIONS = ['create', 'join', 'leave', 'size', 'bot', 'bot-remove', 'start', 'type'] as const;
export type CopyWriterAction = (typeof COPYWRITER_ACTIONS)[number];

export const COPYWRITER_REFUSALS: Record<string, string> = {
	no_table: 'That table is gone.',
	table_full: 'That table is full.',
	already_started: 'That game has already started.',
	not_host: 'Only the host can do that.',
	too_many_tables: 'There are too many tables right now, join one!',
	no_bot: 'There is no robot to take away.',
	not_enough_players: 'Not enough players.'
};

/** Refusals the player does not need to read (a move that came too late). */
export const COPYWRITER_SILENT = ['not_your_turn', 'not_started', 'bad_move'];
