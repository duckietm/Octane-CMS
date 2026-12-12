/**
 * Lost Monkey (Habbo's iPhone game, ported from the hotel: Polaris LostMonkeyIsland/LostMonkeyManager, Octane
 * LostMonkeyView, JungleJamGame and BananaDramaGame): what the browser and the server share. The island is each
 * player's own and kept in the database; its games (Jungle Jam, Banana Drama, Copy Writer) are played in the browser
 * and scored on the server.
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
	/** The treasure chest: whether it has its coins today, how many, and when it fills again (ms). */
	chestFull: boolean;
	chestCoins: number;
	chestIn: number;
	launchReward: number;
	/** The most coins one game gives. */
	gameCoins: number;
	/** After a game: the coins it gave, the score that counted, and why it gave less than a tenth of it (if it did). */
	coinsWon?: number;
	scoreCounted?: number;
	scoreNote?: LostMonkeyScoreNote;
	/** After play: the chance of the game, for the page to play it with (the server plays it again from the moves). */
	gameSeed?: number;
}

/**
 * short: the game was too short (or too long) to count; game: a game gives no more than gameCoins; daily: the day's
 * coins are all won; moves: the moves sent are not a game that could be played (a page out of date, or a cheat).
 */
export type LostMonkeyScoreNote = 'short' | 'game' | 'daily' | 'moves';

export const LOSTMONKEY_ACTIONS = ['create', 'colour', 'harvest', 'feed', 'wash', 'tv', 'sleep', 'wake', 'bananas', 'build', 'launch', 'chest', 'play', 'score'] as const;
export type LostMonkeyAction = (typeof LOSTMONKEY_ACTIONS)[number];

/** The island's own games, played in the browser. */
export const LOSTMONKEY_GAMES = ['junglejam', 'bananadrama', 'copywriter'] as const;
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
	chest_empty: 'The chest is empty: come back tomorrow for more coins!',
	bad_name: "Your monkey's name: 2 to 16 letters or numbers (spaces, - _ and ' allowed).",
	not_created: 'Choose your monkey first!',
	no_game: 'Something went wrong, try again.',
	no_tree: 'Something went wrong, try again.',
	bad_count: 'Something went wrong, try again.'
};
