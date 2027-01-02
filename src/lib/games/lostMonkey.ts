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
	/** The monkey's level (1 to LOSTMONKEY_LEVELS.length) and experience: every coin it earns is one point. */
	level: number;
	xp: number;
	/** The levels whose badge the hotel has given (the badges of the levels above are on their way). */
	badgeLevel: number;
	/** After an action: the levels reached whose badges were just given. */
	newBadges?: number[];
	/** Where the hotel's badge pictures are (the badges_path setting), ending in a slash. */
	badgesPath?: string;
	/** The furni of LOSTMONKEY_FURNI the hotel has given (their item names), and those just given by the last action. */
	furni: string[];
	newFurni?: string[];
	/** The furni icons (the furniture_icons_path setting, %name% for the item name; empty: none). */
	furniIcons?: string;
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

/** The experience each level starts at (level 1 from the start): every coin the monkey earns is a point. */
export const LOSTMONKEY_LEVELS = [0, 50, 150, 300, 500, 800, 1200, 1700, 2300, 3000] as const;

/** The level of this much experience. */
export const lostMonkeyLevel = (xp: number): number => LOSTMONKEY_LEVELS.filter((from) => xp >= from).length;

/** The hotel badge of a level, as Habbo gave it for the iPhone game (ACH_BadMonkeyLevelUp1 to 10). */
export const lostMonkeyBadge = (level: number): string => `ACH_BadMonkeyLevelUp${level}`;

/** The reward that is the monkey itself, as a hotel pet (in LOSTMONKEY_FURNI). */
export const LOSTMONKEY_PET = 'pet_monkey';

/** The hotel pet type of the monkey (its race is the island monkey's colour: the same palettes). */
export const LOSTMONKEY_PET_TYPE = 14;

/** The hotel furni the island gives, as Habbo gave them for the iPhone game: at a level, or once in a month of the year (its seasonal gift, given at the first action that month). */
export const LOSTMONKEY_FURNI: readonly { item: string; name: string; level?: number; month?: number; pet?: true }[] = [
	{ item: 'lm_crystal_skull', name: 'Crystal Skull', level: 6 },
	{ item: 'lm_bananadrink', name: 'Banana Drink Machine', level: 6 },
	{ item: 'nest_with_statue', name: 'Monkey Statue & Nest', level: 10 },
	/** Not a furni: the monkey itself, as a pet in the hotel (its name and colour). */
	{ item: LOSTMONKEY_PET, name: 'Your monkey as a pet', level: 10, pet: true },
	{ item: 'lm_pumpkin', name: 'Lost Monkey Pumpkin', month: 10 },
	{ item: 'penguin_elf', name: 'Christmas Penguin', month: 12 }
];

/** The monkey's name: 2 to 16 letters or numbers (spaces, - _ and ' allowed), starting with a letter or number. */
export const LOSTMONKEY_NAME = /^[\p{L}\p{N}][\p{L}\p{N} '_-]{1,15}$/u;

/** What a refused action says (English: the page translates it). */
export const LOSTMONKEY_REFUSALS: Record<string, string> = {
	restarting: 'The website restarts soon: no new games for now.',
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
