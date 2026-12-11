import PATTERNS from './junglejam.json';

/**
 * The rules of the island's three games that the page and the server share: the page plays them, the server knows from
 * them the best score a game can give (a score above it is cut down to it).
 */

// ---- Jungle Jam: balls fall on four drums following the game's own beats, faster and faster, for a minute

export const JUNGLEJAM = { gameMs: 60_000, startMs: 2500, perfectMs: 90, goodMs: 190 };

export interface JungleJamBeat {
	lane: number;
	at: number;
}

/** The beats of a game: the patterns one after the other, the tempo rising from 95 to 160 beats a minute. */
export const jungleJamBeats = (): JungleJamBeat[] => {
	const patterns = PATTERNS as string[][];
	const beats: JungleJamBeat[] = [];
	let time = JUNGLEJAM.startMs;
	let index = 0;

	while (time < JUNGLEJAM.gameMs + JUNGLEJAM.startMs - 1500) {
		const progress = (time - JUNGLEJAM.startMs) / JUNGLEJAM.gameMs;
		const pattern = patterns[Math.min(patterns.length - 1, Math.floor(progress * patterns.length * 0.6) + (index % 4))] ?? ['1', '2', '3', '4'];
		const beat = 60_000 / (95 + 65 * progress);

		for (const step of pattern) {
			for (const lane of step) if (lane !== '0') beats.push({ lane: Number(lane) - 1, at: time });
			time += beat;
		}
		index++;
	}

	return beats;
};

/** Ten good hits in a row double the points, then three, then four times. */
export const jungleJamMultiplier = (streak: number) => Math.min(4, 1 + Math.floor(streak / 10));

/** A hit's points: perfect (100) or good (50), times the multiplier of the streak with this hit. */
export const jungleJamPoints = (offMs: number, streak: number) => (Math.abs(offMs) <= JUNGLEJAM.perfectMs ? 100 : 50) * jungleJamMultiplier(streak);

/** Every ball hit perfectly. */
export const JUNGLEJAM_BEST = jungleJamBeats().reduce((total, _, index) => total + jungleJamPoints(0, index + 1), 0);

// ---- Banana Drama: things show up on the nine spots of a tree stump. Click the bananas and the hourglasses into the
// crate, then click the crate (or Space) to pack it: five things and the most points, a full crate gives time too.
// Swipe the snakes and the bombs away (move over them) without clicking them: a bomb left alone blows up (time lost),
// a snake left alone bites (it takes the last thing from the crate).

export const BANANADRAMA = {
	startMs: 2500,
	/** The time on the clock at the start; packing adds to it, bombs take from it. */
	clockMs: 45_000,
	/** A game never lasts longer than this, whatever the clock says. */
	longestMs: 120_000,
	/** What a full crate gives, what each hourglass packed gives and what a bomb takes. */
	fullMs: 3000,
	hourglassMs: 3000,
	bombMs: 2000,
	/** Things in a full crate, and the multiplier of a crate packed with so many things (0 to 5). */
	crate: 5,
	multipliers: [0, 5, 12, 20, 28, 40],
	cells: 9,
	/** Things show up at most this often (the gap shrinks towards it as the game goes on). */
	shortestGapMs: 300
};

export type BananaDramaKind = 'banana' | 'bunch' | 'green' | 'rotten' | 'hourglass' | 'bomb' | 'snake';

/**
 * Each thing: what it is worth in a packed crate, how long it stays (ms) and how often it shows up at the start and
 * after a minute. Bombs and snakes are not for the crate: their time is the fuse, or the snake's patience.
 */
export const BANANADRAMA_THINGS: Record<BananaDramaKind, { value: number; lifeMs: number; early: number; late: number }> = {
	banana: { value: 1, lifeMs: 12_000, early: 34, late: 28 },
	bunch: { value: 3, lifeMs: 8000, early: 8, late: 7 },
	green: { value: 2, lifeMs: 10_000, early: 8, late: 7 },
	rotten: { value: 0, lifeMs: 2500, early: 12, late: 14 },
	hourglass: { value: 0, lifeMs: 4000, early: 6, late: 5 },
	bomb: { value: 0, lifeMs: 2200, early: 16, late: 20 },
	snake: { value: 0, lifeMs: 2200, early: 16, late: 20 }
};

const KINDS = Object.keys(BANANADRAMA_THINGS) as BananaDramaKind[];

/** Bombs and snakes: swiped away, never clicked. */
export const bananaDramaDanger = (kind: BananaDramaKind) => kind === 'bomb' || kind === 'snake';

/** How far into the game (0 to 1, a minute in). */
const progressAt = (playedMs: number) => Math.max(0, Math.min(1, playedMs / 60_000));

/** The time before the next thing shows up; random from 0 to 1. */
export const bananaDramaGap = (playedMs: number, random: number) => Math.max(BANANADRAMA.shortestGapMs, (950 - 450 * progressAt(playedMs)) * (0.7 + 0.6 * random));

/** How long a thing stays (bombs and snakes wait less as the game goes on). */
export const bananaDramaLife = (kind: BananaDramaKind, playedMs: number) => BANANADRAMA_THINGS[kind].lifeMs * (bananaDramaDanger(kind) ? 1 - 0.3 * progressAt(playedMs) : 1);

/** The kind of the next thing; random from 0 to 1. */
export const bananaDramaKind = (playedMs: number, random: number): BananaDramaKind => {
	const progress = progressAt(playedMs);
	const weights = KINDS.map((kind) => BANANADRAMA_THINGS[kind].early + (BANANADRAMA_THINGS[kind].late - BANANADRAMA_THINGS[kind].early) * progress);
	let left = random * weights.reduce((sum, weight) => sum + weight, 0);
	for (let index = 0; index < KINDS.length; index++) {
		left -= weights[index];
		if (left < 0) return KINDS[index];
	}
	return 'banana';
};

/** The points of a crate packed with these things. */
export const bananaDramaPack = (crate: BananaDramaKind[]) => crate.reduce((sum, kind) => sum + BANANADRAMA_THINGS[kind].value, 0) * BANANADRAMA.multipliers[Math.min(crate.length, BANANADRAMA.crate)];

export interface BananaDramaThing {
	id: number;
	kind: BananaDramaKind;
	/** When it showed up and when it goes (ms of play). */
	from: number;
	until: number;
}

/**
 * What happened, for the page to show: a thing put in the crate (pick), not put in a full crate (full), swiped away,
 * a bomb blown up (boom), a snake's bite (bite, with the thing it took), the crate packed (pack, cell -1).
 */
export type BananaDramaAction = 'pick' | 'full' | 'swipe' | 'boom' | 'bite' | 'pack';

export interface BananaDramaEffect {
	id: number;
	cell: number;
	kind: BananaDramaKind;
	action: BananaDramaAction;
	at: number;
	points: number;
	timeMs: number;
	/** The crate's multiplier (pack), or the thing a snake took from the crate (bite). */
	multiplier?: number;
	took?: BananaDramaKind;
}

/** A game of Banana Drama, played on the page (the times are ms since the game was opened, the count down included). */
export class BananaDramaGame {
	cells: (BananaDramaThing | null)[] = Array.from({ length: BANANADRAMA.cells }, () => null);
	/** The things in the crate, in the order they went in. */
	crate: BananaDramaKind[] = [];
	score = 0;
	packs = 0;
	/** Time added (packing) and taken (bombs). */
	bonusMs = 0;
	played = 0;
	ended = false;
	private next = 0;
	private ids = 0;
	private effects = 0;

	constructor(private readonly random: () => number = Math.random) {}

	/** The time left on the clock. */
	get left(): number {
		return Math.max(0, BANANADRAMA.clockMs + this.bonusMs - this.played);
	}

	private effect(cell: number, kind: BananaDramaKind, action: BananaDramaAction, at: number, more: Partial<BananaDramaEffect> = {}): BananaDramaEffect {
		return { id: ++this.effects, cell, kind, action, at, points: 0, timeMs: 0, ...more };
	}

	private boom(cell: number, at: number): BananaDramaEffect {
		this.cells[cell] = null;
		this.bonusMs -= BANANADRAMA.bombMs;
		return this.effect(cell, 'bomb', 'boom', at, { timeMs: -BANANADRAMA.bombMs });
	}

	private bite(cell: number, at: number): BananaDramaEffect {
		this.cells[cell] = null;
		return this.effect(cell, 'snake', 'bite', at, { took: this.crate.pop() });
	}

	private check(): void {
		if (this.left <= 0 || this.played >= BANANADRAMA.longestMs) this.ended = true;
	}

	/** The game moves on to this time: things show up and go (bombs blow up, snakes bite), the clock runs. */
	advance(at: number): BananaDramaEffect[] {
		if (this.ended) return [];
		this.played = Math.max(0, at - BANANADRAMA.startMs);
		const effects: BananaDramaEffect[] = [];

		for (let cell = 0; cell < this.cells.length; cell++) {
			const thing = this.cells[cell];
			if (!thing || thing.until > this.played) continue;
			if (thing.kind === 'bomb') effects.push(this.boom(cell, at));
			else if (thing.kind === 'snake') effects.push(this.bite(cell, at));
			else this.cells[cell] = null;
		}

		while (this.played >= this.next && at >= BANANADRAMA.startMs) {
			const empty = this.cells.flatMap((thing, cell) => (thing ? [] : [cell]));
			const kind = bananaDramaKind(this.next, this.random());
			const until = this.next + bananaDramaLife(kind, this.next);
			// (After a pause of the page, the things that would have come and gone meanwhile are skipped.)
			if (empty.length && until > this.played) this.cells[empty[Math.floor(this.random() * empty.length)]] = { id: ++this.ids, kind, from: this.next, until };
			this.next += bananaDramaGap(this.next, this.random());
		}

		this.check();
		return effects;
	}

	/** A click on a spot: what it did, or null for an empty spot. */
	pick(cell: number, at: number): BananaDramaEffect | null {
		if (this.ended) return null;
		const thing = this.cells[cell];
		if (!thing || thing.from > this.played) return null;

		let effect: BananaDramaEffect;
		if (thing.kind === 'bomb') effect = this.boom(cell, at);
		else if (thing.kind === 'snake') effect = this.bite(cell, at);
		else if (this.crate.length >= BANANADRAMA.crate) return this.effect(cell, thing.kind, 'full', at);
		else {
			this.cells[cell] = null;
			this.crate.push(thing.kind);
			effect = this.effect(cell, thing.kind, 'pick', at);
		}
		this.check();
		return effect;
	}

	/** The pointer went over a spot: a bomb or a snake there is swiped away. */
	swipe(cell: number, at: number): BananaDramaEffect | null {
		const thing = this.cells[cell];
		if (this.ended || !thing || thing.from > this.played || !bananaDramaDanger(thing.kind)) return null;
		this.cells[cell] = null;
		return this.effect(cell, thing.kind, 'swipe', at);
	}

	/** The crate is packed: its points, and time for a full crate and for each hourglass in it. */
	pack(at: number): BananaDramaEffect | null {
		if (this.ended || !this.crate.length) return null;
		const points = bananaDramaPack(this.crate);
		const timeMs = (this.crate.length >= BANANADRAMA.crate ? BANANADRAMA.fullMs : 0) + this.crate.filter((kind) => kind === 'hourglass').length * BANANADRAMA.hourglassMs;
		const effect = this.effect(-1, this.crate[0], 'pack', at, { points, timeMs, multiplier: BANANADRAMA.multipliers[Math.min(this.crate.length, BANANADRAMA.crate)] });
		this.crate = [];
		this.packs++;
		this.score += points;
		this.bonusMs += timeMs;
		return effect;
	}
}

/**
 * More than a game can give: something shows up as often as the game ever lets it, for the longest game, and every one
 * goes in a full crate as a bunch (the most a thing is worth, times the most a crate is multiplied).
 */
export const BANANADRAMA_BEST =
	(Math.floor(BANANADRAMA.longestMs / BANANADRAMA.shortestGapMs) + 1) * Math.max(...KINDS.map((kind) => BANANADRAMA_THINGS[kind].value)) * BANANADRAMA.multipliers[BANANADRAMA.crate];

// ---- Copy Writer: type the row of letters on the paper, in order, on the typewriter's keys, before the time runs out

export const COPYWRITER = {
	startMs: 2500,
	/** The time on the clock at the start, and the most it ever shows. */
	clockMs: 40_000,
	/** A game never lasts longer than this, whatever the clock says. */
	longestMs: 120_000,
	/** The typewriter's keys. */
	letters: 'XYZ',
	/** The first row's length and the longest row; a row is one longer after two good rows in a row, one shorter after a mistake. */
	shortest: 3,
	longest: 8,
	/** A row typed: each letter's points, and its time back on the clock. */
	letterPoints: 10,
	letterMs: 500,
	/** And the series (good rows in a row, this one too): its points, and the most it counts. */
	seriesPoints: 5,
	mostSeries: 10,
	/** What a mistake costs. */
	mistakeMs: 1500,
	/** Nobody types faster than this (the bound of the score). */
	fastestLetterMs: 100
};

/** What a key did, for the page to show: a good letter, a row typed (with its points and time), a mistake. */
export interface CopyWriterEffect {
	id: number;
	action: 'good' | 'row' | 'miss';
	letter: string;
	at: number;
	points: number;
	timeMs: number;
	/** The series after this key. */
	series: number;
}

/** A game of Copy Writer, played on the page (the times are ms since the game was opened, the count down included). */
export class CopyWriterGame {
	/** The row on the paper, and how much of it is typed. */
	row = '';
	typed = 0;
	length: number = COPYWRITER.shortest;
	series = 0;
	rows = 0;
	score = 0;
	/** Time added (rows) and taken (mistakes). */
	bonusMs = 0;
	played = 0;
	ended = false;
	/** Good rows since the length last changed. */
	private good = 0;
	private effects = 0;

	constructor(private readonly random: () => number = Math.random) {
		this.next();
	}

	/** The time left on the clock. */
	get left(): number {
		return Math.max(0, COPYWRITER.clockMs + this.bonusMs - this.played);
	}

	private next(): void {
		const { letters } = COPYWRITER;
		this.row = Array.from({ length: this.length }, () => letters[Math.min(letters.length - 1, Math.floor(this.random() * letters.length))]).join('');
		this.typed = 0;
	}

	/** The game moves on to this time: the clock runs. */
	advance(at: number): void {
		if (this.ended) return;
		this.played = Math.max(0, at - COPYWRITER.startMs);
		if (this.left <= 0 || this.played >= COPYWRITER.longestMs) this.ended = true;
	}

	/** A key of the typewriter: what it did, or null before the start, after the end or for a key it has not. */
	press(letter: string, at: number): CopyWriterEffect | null {
		this.advance(at);
		if (this.ended || at < COPYWRITER.startMs || !COPYWRITER.letters.includes(letter)) return null;
		const effect = { id: ++this.effects, letter, at, points: 0, timeMs: 0 };

		if (letter !== this.row[this.typed]) {
			this.bonusMs -= COPYWRITER.mistakeMs;
			this.series = 0;
			this.good = 0;
			this.length = Math.max(COPYWRITER.shortest, this.length - 1);
			this.next();
			this.advance(at);
			return { ...effect, action: 'miss', timeMs: -COPYWRITER.mistakeMs, series: 0 };
		}

		this.typed++;
		if (this.typed < this.row.length) return { ...effect, action: 'good', series: this.series };

		// A row typed: its points, and time back (the clock never shows more than at the start).
		this.series++;
		this.rows++;
		const points = COPYWRITER.letterPoints * this.row.length + COPYWRITER.seriesPoints * Math.min(this.series, COPYWRITER.mostSeries);
		const before = this.left;
		this.bonusMs = Math.min(this.bonusMs + COPYWRITER.letterMs * this.row.length, this.played);
		this.score += points;
		if (++this.good >= 2) {
			this.good = 0;
			this.length = Math.min(COPYWRITER.longest, this.length + 1);
		}
		this.next();
		return { ...effect, action: 'row', points, timeMs: this.left - before, series: this.series };
	}
}

/**
 * More than a game can give: a letter as fast as anyone types, for the longest game, each in the shortest row with the
 * most a series counts.
 */
export const COPYWRITER_BEST = Math.ceil(Math.floor(COPYWRITER.longestMs / COPYWRITER.fastestLetterMs) * (COPYWRITER.letterPoints + (COPYWRITER.seriesPoints * COPYWRITER.mostSeries) / COPYWRITER.shortest));

/** The best score of each game, and how long a whole game lasts. */
export const ISLAND_GAMES = {
	junglejam: { best: JUNGLEJAM_BEST, ms: JUNGLEJAM.startMs + JUNGLEJAM.gameMs },
	bananadrama: { best: BANANADRAMA_BEST, ms: BANANADRAMA.startMs + BANANADRAMA.longestMs },
	copywriter: { best: COPYWRITER_BEST, ms: COPYWRITER.startMs + COPYWRITER.longestMs }
} as const;
