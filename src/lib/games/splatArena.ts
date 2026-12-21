/**
 * Splat Arena: two to four players bounce over a floating arena of tiles, one colour each. Every landing paints the
 * tile under you a step deeper in your colour; the third landing of yours locks it, and a locked tile is yours for
 * good. A tile that is not locked can be painted over by anyone. Power-ups pop up on the arena now and then: walk onto
 * one to take it, use it when you like. When the time is up, the one with the most points wins: a tile of yours is
 * worth 1, a locked one 3. What the server (which decides everything) and the browser (which only draws) share lives
 * here.
 */

export interface SplatArenaRules {
	/** The match's length, in minutes: 1, 2 or 3. */
	minutes: number;
	/** The arena played on (a key of SPLATARENA_ARENAS). */
	arena: SplatArenaName;
}

export const SPLATARENA_ARENA_NAMES = ['park', 'pond', 'cross', 'classic', 'summit', 'beach', 'garden', 'castle'] as const;
export type SplatArenaName = (typeof SPLATARENA_ARENA_NAMES)[number];

export const SPLATARENA_DEFAULT_RULES: SplatArenaRules = { minutes: 2, arena: 'park' };

/** The rules asked for, kept within bounds; what was not sent stays as in `base`. */
export const readSplatArenaRules = (raw: unknown, base: SplatArenaRules = SPLATARENA_DEFAULT_RULES): SplatArenaRules => {
	const value = (raw ?? {}) as Partial<Record<keyof SplatArenaRules, unknown>>;
	const minutes = typeof value.minutes === 'number' && Number.isFinite(value.minutes) ? Math.min(3, Math.max(1, Math.trunc(value.minutes))) : base.minutes;
	const arena = SPLATARENA_ARENA_NAMES.find((name) => name === value.arena) ?? base.arena;
	return { minutes, arena };
};

/**
 * The arenas: `#` a tile, `.` open air, on an arena with heights `0` to `9` a tile that high and `a` to `e`
 * stairs, paths and lawns 0 to 4 high (bounced over, never painted). Next to each other they differ one step at most.
 * Each arena has its own size (arenaSize); x runs along a row, y down the rows. `starts` are the four players' first tiles, in seat order (seats 0 and 1 face each other).
 */
export const SPLATARENA_ARENAS: Record<SplatArenaName, { rows: string[]; starts: [number, number][] }> = {
	park: {
		rows: [
			'#############',
			'#############',
			'##.#######.##',
			'#############',
			'####.###.####',
			'#############',
			'######.######',
			'#############',
			'####.###.####',
			'#############',
			'##.#######.##',
			'#############',
			'#############'
		],
		starts: [
			[0, 0],
			[12, 12],
			[12, 0],
			[0, 12]
		]
	},
	pond: {
		rows: [
			'....#####....',
			'..#########..',
			'.###########.',
			'.###########.',
			'#####...#####',
			'####.....####',
			'####.....####',
			'####.....####',
			'#####...#####',
			'.###########.',
			'.###########.',
			'..#########..',
			'....#####....'
		],
		starts: [
			[6, 0],
			[6, 12],
			[12, 6],
			[0, 6]
		]
	},
	cross: {
		rows: [
			'....#####....',
			'....#####....',
			'....#####....',
			'....#####....',
			'#############',
			'#############',
			'######.######',
			'#############',
			'#############',
			'....#####....',
			'....#####....',
			'....#####....',
			'....#####....'
		],
		starts: [
			[6, 0],
			[6, 12],
			[12, 6],
			[0, 6]
		]
	},
	/** Drawn over bb_arena.png: these tiles are the ones on that picture. */
	classic: {
		rows: [
			'....###############....',
			'....###############....',
			'....###############....',
			'....###############....',
			'#######################',
			'#######################',
			'#######################',
			'#######################',
			'#######################',
			'#######################',
			'#######################',
			'#######################',
			'#######################',
			'#######################',
			'#######################',
			'#######################',
			'#######################',
			'#######################',
			'#######################',
			'....###############....',
			'....###############....',
			'....###############....',
			'....###############....'
		],
		starts: [
			[11, 0],
			[11, 22],
			[22, 11],
			[0, 11]
		]
	},
	/** Drawn over bb_arena_1.png: four platforms around the middle, two up the stairs and two down. */
	summit: {
		rows: [
			'.............444444.........',
			'.............444444.........',
			'.............444444.........',
			'...22222222..444444.........',
			'...22222222..eeeeee.........',
			'...22222222..dddddd.........',
			'...22222222..cccccc.........',
			'...222222222222222222.......',
			'...222222222222222222.......',
			'...222222222222222222cba0000',
			'...222222222222222222cba0000',
			'.......22222222222222cba0000',
			'.......22222222222222cba0000',
			'4444edc22222222222222cba0000',
			'4444edc22222222222222cba0000',
			'4444edc22222222222222.......',
			'4444edc22222222222222.......',
			'4444edc222222222222222222...',
			'4444edc222222222222222222...',
			'.......222222222222222222...',
			'.......222222222222222222...',
			'.........cccccc..22222222...',
			'.........bbbbbb..22222222...',
			'.........aaaaaa..22222222...',
			'.........000000..22222222...',
			'.........000000.............',
			'.........000000.............',
			'.........000000.............'
		],
		starts: [
			[0, 16],
			[27, 11],
			[16, 0],
			[11, 27]
		]
	},
	/** Drawn over bb2_arena_2.png: two decks with the stream between them, and a high platform on either side. */
	beach: {
		rows: [
			'.......00000000...00000000.......',
			'.......00000000...00000000.......',
			'.......00000000...00000000.......',
			'.......00000000aaa00000000.......',
			'.......00000000aaa00000000.......',
			'.......00000000aaa00000000.......',
			'.......00000000...00000000.......',
			'2222...00000000...00000000...2222',
			'2222...00000000...00000000...2222',
			'2222cba00000000...00000000abc2222',
			'2222cba00000000...00000000abc2222',
			'2222...00000000...00000000...2222',
			'2222...00000000...00000000...2222',
			'.......00000000...00000000.......',
			'.......00000000aaa00000000.......',
			'.......00000000aaa00000000.......',
			'.......00000000aaa00000000.......',
			'.......00000000...00000000.......',
			'.......00000000...00000000.......',
			'.......00000000...00000000.......'
		],
		starts: [
			[0, 9],
			[32, 10],
			[11, 0],
			[21, 19]
		]
	},
	/** Drawn over bb_arena_3.png: the hill in the middle, with bridges and a hedge maze (splatArenaGarden.ts) around it. */
	garden: {
		rows: [
			'0000aaa.aaa.0000.................',
			'0..0a.a.a.aa0000abbbaaa..........',
			'0..0a.a.a.aa0000abbbaaaa.........',
			'0000..aaa...0000......aaa........',
			'aaa....................aaa.......',
			'a.......................aaa......',
			'aaaa.....................aaa.....',
			'...a...1111111b1111111...a.a.....',
			'aaaa...1111111b1111111...a.a.a...',
			'a......1111111b1111111...a.a.a...',
			'aaa....1111111b1111111baaa.aaaaa.',
			'.aa....1111bbbbbbb1111baaa.a.a...',
			'0000...1111bcccccb1111.......aaaa',
			'0000...1111bc222cb1111...000....a',
			'0000...bbbbbc222cbbbbb...000aaa.a',
			'0000...1111bc222cb1111...000..a.a',
			'.aa....1111bcccccb1111.......aaaa',
			'.bb....1111bbbbbbb1111baaaaaaa...',
			'.bb....1111111b1111111baaaaaaa...',
			'.bb....1111111b1111111...a.......',
			'.aa....1111111b1111111...aaa.....',
			'.aa....1111111b1111111...........',
			'.aaa......bb.....bb..............',
			'..aaa.....aa.....aa..............',
			'...aaa....aa.....aa..............',
			'....aaaaaaaa.000.aaaa............',
			'.....aa......000.aa.a............',
			'......aaaaaa.000.aa.a............',
			'..........a...a..aa..............',
			'........aaaaa.a.aaa..............',
			'..........a.a.aaa................',
			'..........a.a...a................',
			'............aaaaa................'
		],
		starts: [
			[7, 12],
			[21, 16],
			[16, 7],
			[12, 21]
		]
	},
	/** Drawn over bb2_arena_4.png: a great floor, with carpets and ledges down to the ones around it. */
	castle: {
		rows: [
			'.......222222222222222........',
			'.......222222222222222........',
			'.......222222222222222........',
			'.......222222222222222........',
			'.......222222222222222........',
			'aaabccc222222222222222ccb1111.',
			'aaabccc222222222222222ccb1111.',
			'aaabccc222222222222222ccb1111.',
			'aaabccc222222222222222ccb1111.',
			'00.....222222222222222...bbbb.',
			'000....222222222222222...aaaa.',
			'0000...222222222222222.0000000',
			'0000...222222222222222b0000000',
			'0000...222222222222222b0000000',
			'0000...222222222222222.0000000',
			'0000...222222222222222........',
			'00000..222222222222222........',
			'000000....bb..bb..bb..........',
			'.0000000000000000000000.......',
			'..000000000000000000000.......',
			'...00000000000000000000.......',
			'....0000000000000000000.......'
		],
		starts: [
			[14, 0],
			[14, 16],
			[7, 8],
			[21, 8]
		]
	}
};

/** How many tiles an arena is wide and deep. */
export const arenaSize = (arena: SplatArenaName): { width: number; height: number } => {
	const { rows } = SPLATARENA_ARENAS[arena];
	return { width: rows[0].length, height: rows.length };
};

/** How high a tile or stair of an arena lies, in steps. */
export const arenaHeight = (arena: SplatArenaName, x: number, y: number): number => {
	const cell = SPLATARENA_ARENAS[arena].rows[y]?.[x] ?? '.';
	if (cell >= '0' && cell <= '9') return Number(cell);
	return cell >= 'a' && cell <= 'e' ? cell.charCodeAt(0) - 97 : 0;
};

export const SPLATARENA = {
	maxPlayers: 4,
	stepMs: 50,
	countdownMs: 3000,
	/** One bounce, from tile to tile (or on the spot); with turbo shoes on. */
	hopMs: 420,
	turboHopMs: 260,
	/** A tile's landings to lock it. */
	lockAt: 3,
	/** A tile of yours is worth this much, a locked one that much. */
	tilePoints: 1,
	lockedPoints: 3,
	/** A power-up pops up this often, up to `maxPowers` on the arena at once. */
	powerEveryMs: 5000,
	maxPowers: 3,
	/** How long the power-ups last, and how far they reach (in tiles). */
	turboMs: 5000,
	shieldMs: 6000,
	freezeMs: 2500,
	freezeReach: 3,
	gustReach: 2,
	dazeMs: 700,
	bombReach: 1
} as const;

/** The power-ups. */
export const SPLATARENA_POWERS = ['bomb', 'turbo', 'gust', 'shield', 'freeze'] as const;
export type SplatArenaPower = (typeof SPLATARENA_POWERS)[number];

/** The players' colours, by seat: [tile painted once, twice, locked, dark edge]. */
export const SPLATARENA_COLOURS = [
	{ name: 'Coral', light: '#ffb3a8', mid: '#ff7a68', full: '#e8473c', dark: '#a52a20' },
	{ name: 'Sky', light: '#a9d8ff', mid: '#5cb2ff', full: '#2f7fe0', dark: '#1b4f94' },
	{ name: 'Lime', light: '#c8f2a2', mid: '#8fdb5a', full: '#4caf2a', dark: '#2d6e16' },
	{ name: 'Violet', light: '#dcc2ff', mid: '#b58aff', full: '#8a4fe0', dark: '#55279a' }
] as const;

/** What is no tile in the board: open air, and stairs, paths or lawn (to bounce over, not to paint). */
export const AIR = -1;
export const STAIRS = -2;

/** A tile's number in the board: its owner's seat + 1 (0: nobody) times 4, plus its level (0 to 3, 3: locked); below 0: AIR or STAIRS. */
export const tileOwner = (tile: number): number => (tile < 0 ? -1 : Math.floor(tile / 4) - 1);
export const tileLevel = (tile: number): number => (tile < 0 ? 0 : tile % 4);
export const makeTile = (seat: number, level: number): number => (seat + 1) * 4 + level;

/** The board a match starts with: every tile blank. */
export const blankBoard = (arena: SplatArenaName): number[] =>
	SPLATARENA_ARENAS[arena].rows.flatMap((row) => [...row].map((cell) => (cell === '.' ? AIR : cell >= 'a' && cell <= 'e' ? STAIRS : 0)));

/** The points on a board, by seat: 1 for a tile of yours, 3 for a locked one. */
export const boardPoints = (board: number[], seats = SPLATARENA.maxPlayers): number[] => {
	const points = new Array<number>(seats).fill(0);
	for (const tile of board) {
		const owner = tileOwner(tile);
		if (owner >= 0 && owner < seats) points[owner] += tileLevel(tile) >= SPLATARENA.lockAt ? SPLATARENA.lockedPoints : SPLATARENA.tilePoints;
	}
	return points;
};

/** The way a player faces when moving by (dx, dy), as the avatar imager numbers it (2: down to the right, along x). */
export const facingOf = (dx: number, dy: number, previous = 2): number => {
	const key = `${Math.sign(dx)},${Math.sign(dy)}`;
	const ways: Record<string, number> = { '1,0': 2, '1,1': 3, '0,1': 4, '-1,1': 5, '-1,0': 6, '-1,-1': 7, '0,-1': 0, '1,-1': 1 };
	return ways[key] ?? previous;
};

// ---- the arenas' pictures

/** A small picture on an arena's own, at (x, y) on it. */
export interface Scenery {
	/** More than one is a film, each shown `ms`. */
	pictures: string[];
	x: number;
	y: number;
	ms?: number;
	/** Mirrored left to right. */
	flip?: boolean;
	/** Stands on the arena: players on tiles with a smaller x + y are behind it. Without it, everything is drawn over it. */
	depth?: number;
}

// ---- what the server tells a player

export type SplatArenaState = 'waiting' | 'countdown' | 'playing' | 'finished';

export interface SplatArenaPlayerView {
	userId: number;
	name: string;
	look: string;
	bot: boolean;
	you: boolean;
	seat: number;
	points: number;
	/** The bounce: from this tile to that one (the same tile: on the spot), how long it still takes and takes in all, ms. */
	fromX: number;
	fromY: number;
	toX: number;
	toY: number;
	hopLeft: number;
	hopMs: number;
	facing: number;
	/** The power-up held (one at a time). */
	power: SplatArenaPower | null;
	/** How long turbo shoes, frozen and dazed still last, ms. */
	turboLeft: number;
	frozenLeft: number;
	dazedLeft: number;
	/** How long the player's tiles are still shielded, ms. */
	shieldLeft: number;
}

export interface SplatArenaPowerView {
	x: number;
	y: number;
	kind: SplatArenaPower;
}

export interface SplatArenaEvent {
	seq: number;
	ago: number;
	type: 'join' | 'leave' | 'countdown' | 'go' | 'lock' | 'pickup' | 'use' | 'end';
	userId: number;
	/** lock: the tile (y * the arena's width + x); pickup / use: the power-up's number in SPLATARENA_POWERS. */
	a: number;
}

export interface SplatArenaSummary {
	id: number;
	host: string;
	players: number;
	state: SplatArenaState;
	rules: SplatArenaRules;
}

export interface SplatArenaGameView extends Omit<SplatArenaSummary, 'players'> {
	youAreHost: boolean;
	/** The countdown's or the match's time left, ms. */
	timeLeft: number;
	/** The winners (more than one on a tie). */
	winners: number[];
	board: number[];
	powers: SplatArenaPowerView[];
	players: SplatArenaPlayerView[];
	log: SplatArenaEvent[];
}

export interface SplatArenaView {
	userId: number;
	game: SplatArenaGameView | null;
	games: SplatArenaSummary[];
}

export type SplatArenaAction = 'create' | 'robot' | 'join' | 'leave' | 'rules' | 'bot' | 'bot-remove' | 'start' | 'move' | 'goto' | 'use';
export const SPLATARENA_ACTIONS: SplatArenaAction[] = ['create', 'robot', 'join', 'leave', 'rules', 'bot', 'bot-remove', 'start', 'move', 'goto', 'use'];

/** Why an action was refused, for the player. The game's own refusals (nothing to use, ...) stay silent. */
export const SPLATARENA_REFUSALS: Record<string, string> = {
	no_table: 'This game does not exist any more.',
	table_full: 'This game is full.',
	already_started: 'The game has already started.',
	too_many_games: 'Too many games are open: join one of them.',
	not_host: 'Only the host can do that.',
	not_enough_players: 'Two players to start: wait for a friend or add a robot.',
	no_bot: 'There is no robot to remove.'
};
export const SPLATARENA_SILENT = ['not_started', 'no_power', 'frozen'];
