import PATTERNS from './junglejam.json';

/**
 * The rules of the island's three games that the page and the server share: the page plays them, the server knows from
 * them the best score a game can give (a score above it is cut down to it).
 */

// ---- Jungle Jam: fruits fall on the bongos following the game's own beats, faster and faster. Two bongos first, a third
// after half a minute, a fourth after a minute. Hit a bongo when its fruit lands on it: "Perfect!" (10 points) or
// "Good!" (5), times the multiplier (x1, one more for every six perfect hits in a row, up to x8; a good hit or a missed
// fruit brings it back to x1). Sixteen missed fruits and the game is over.

export const JUNGLEJAM = {
	/** "Get ready..." and the count down. */
	startMs: 4000,
	gameMs: 90_000,
	/** When the third and the fourth bongo come (ms after the start). */
	phasesMs: [30_000, 60_000],
	/** The fruits' fall, shorter and shorter. */
	fallMs: [1400, 900],
	/** No fruit lands this long before and after a bongo comes. */
	quietMs: [800, 1800],
	perfectMs: 90,
	goodMs: 190,
	perfectPoints: 10,
	goodPoints: 5,
	/** Perfect hits in a row for each step of the multiplier. */
	perfectsPerStep: 6,
	mostMultiplier: 8,
	mostMisses: 16
};

export type JungleJamFruit = 'melon' | 'mango';

export interface JungleJamBeat {
	/** The bongo, of the bongos there are then (lanes). */
	lane: number;
	lanes: number;
	/** When the fruit lands. */
	at: number;
	fruit: JungleJamFruit;
}

/** How many bongos there are at a time (ms since the game was opened, the count down included). */
export const jungleJamLanes = (at: number) => 2 + JUNGLEJAM.phasesMs.filter((phase) => at >= JUNGLEJAM.startMs + phase).length;

/** How long a fruit landing then falls. */
export const jungleJamFallMs = (at: number) => {
	const [first, last] = JUNGLEJAM.fallMs;
	return first + (last - first) * Math.min(1, Math.max(0, (at - JUNGLEJAM.startMs) / JUNGLEJAM.gameMs));
};

/** The beats of a game: the patterns one after the other (their 1 and 2 moving over the bongos), the tempo rising from 50 to 110 beats a minute. */
export const jungleJamBeats = (): JungleJamBeat[] => {
	const patterns = PATTERNS as string[][];
	const { startMs, gameMs, phasesMs, quietMs } = JUNGLEJAM;
	const beats: JungleJamBeat[] = [];
	let time = startMs + 1200;
	let index = 0;

	while (time < startMs + gameMs - 1000) {
		const progress = (time - startMs) / gameMs;
		const pattern = patterns[Math.min(patterns.length - 1, Math.floor(progress * patterns.length * 0.6) + (index % 4))] ?? ['1', '2', '1', '2'];
		const beat = 60_000 / (50 + 60 * progress);

		for (const step of pattern) {
			const lanes = jungleJamLanes(time);
			const quiet = phasesMs.some((phase) => time > startMs + phase - quietMs[0] && time < startMs + phase + quietMs[1]);
			if (!quiet && time < startMs + gameMs - 1000) {
				for (const lane of step) {
					if (lane === '0') continue;
					// Each bongo has its fruit: mangos on the first (and third), melons on the second (and fourth).
					const on = (Number(lane) - 1 + index) % lanes;
					beats.push({ lane: on, lanes, at: Math.round(time), fruit: on % 2 === 0 ? 'mango' : 'melon' });
				}
			}
			time += beat;
		}
		index++;
	}

	return beats;
};

/** The multiplier after so many perfect hits in a row. */
export const jungleJamMultiplier = (perfects: number) => Math.min(JUNGLEJAM.mostMultiplier, 1 + Math.floor(perfects / JUNGLEJAM.perfectsPerStep));

/** Every fruit hit perfectly. */
export const JUNGLEJAM_BEST = jungleJamBeats().reduce((total, _, index) => total + JUNGLEJAM.perfectPoints * jungleJamMultiplier(index), 0);

export interface JungleJamEffect {
	id: number;
	action: 'perfect' | 'good' | 'miss';
	lane: number;
	lanes: number;
	at: number;
	points: number;
}

export interface JungleJamBall extends JungleJamBeat {
	done: boolean;
	missed: boolean;
}

/** A game of Jungle Jam, played on the page (the times are ms since the game was opened, the count down included). */
export class JungleJamGame {
	balls: JungleJamBall[] = jungleJamBeats().map((beat) => ({ ...beat, done: false, missed: false }));
	score = 0;
	/** Perfect hits in a row. */
	perfects = 0;
	misses = 0;
	ended = false;
	private effects = 0;
	/** The first ball not yet hit or missed (the balls are in order). */
	private first = 0;
	/** What a hit's own move to its time did, for the next advance to hand to the page. */
	private queued: JungleJamEffect[] = [];

	get multiplier() {
		return jungleJamMultiplier(this.perfects);
	}

	/** The fruits missed so far, and the end of the game (its time over, or too many missed). */
	advance(at: number): JungleJamEffect[] {
		const effects: JungleJamEffect[] = this.queued.splice(0);
		if (this.ended) return effects;

		while (this.first < this.balls.length && (this.balls[this.first].done || this.balls[this.first].at + JUNGLEJAM.goodMs < at)) {
			const ball = this.balls[this.first++];
			if (ball.done) continue;
			ball.done = ball.missed = true;
			this.misses++;
			this.perfects = 0;
			effects.push({ id: ++this.effects, action: 'miss', lane: ball.lane, lanes: ball.lanes, at, points: 0 });
		}

		if (this.misses >= JUNGLEJAM.mostMisses || at >= JUNGLEJAM.startMs + JUNGLEJAM.gameMs) this.ended = true;
		return effects;
	}

	/** A bongo hit: the fruit landing on it then, if there is one. */
	hit(lane: number, at: number): JungleJamEffect | null {
		// The fruits missed before this moment are missed first: the game is the same however often the page moved it.
		this.queued = this.advance(at);
		if (this.ended || at < JUNGLEJAM.startMs) return null;
		let best: JungleJamBall | null = null;

		for (let index = this.first; index < this.balls.length && this.balls[index].at - JUNGLEJAM.goodMs <= at; index++) {
			const ball = this.balls[index];
			if (ball.done || ball.lane !== lane || Math.abs(ball.at - at) > JUNGLEJAM.goodMs) continue;
			if (!best || Math.abs(ball.at - at) < Math.abs(best.at - at)) best = ball;
		}
		if (!best) return null;

		best.done = true;
		const perfect = Math.abs(best.at - at) <= JUNGLEJAM.perfectMs;
		const points = (perfect ? JUNGLEJAM.perfectPoints : JUNGLEJAM.goodPoints) * this.multiplier;
		this.score += points;
		this.perfects = perfect ? this.perfects + 1 : 0;
		return { id: ++this.effects, action: perfect ? 'perfect' : 'good', lane, lanes: best.lanes, at, points };
	}
}

// ---- Banana Drama: things show up on the nine spots of a tree stump. Click the bananas and the hourglasses into the
// crate, then click the crate (or Space) to pack it: five things and the most points, a full crate gives time too.
// Swipe the snakes and the bombs away (move over them) without clicking them: a bomb left alone blows up (time lost),
// a snake left alone bites (it takes the last thing from the crate).

export const BANANADRAMA = {
	/** No count down: the clock runs and things show up as the game opens (as in the hotel client). */
	startMs: 0,
	/** How long the hint at the bottom shows at the start. */
	hintMs: 3000,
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
	/** What a click's own move to its time did, for the next advance to hand to the page. */
	private queued: BananaDramaEffect[] = [];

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

	/**
	 * The game moves on to this time: things show up and go (bombs blow up, snakes bite), the clock runs. Each comes
	 * at its own moment, in order, so the game is the same whether the page moves it every frame or only now and then
	 * (the server plays the game again from the player's clicks alone).
	 */
	advance(at: number): BananaDramaEffect[] {
		const effects = this.queued.splice(0);
		if (this.ended) return effects;
		const played = Math.max(0, at - BANANADRAMA.startMs);
		const end = () => Math.min(BANANADRAMA.clockMs + this.bonusMs, BANANADRAMA.longestMs);

		for (;;) {
			// The next thing to happen: a thing's time is up (the first spot of the earliest), or a new thing comes.
			let cell = -1;
			for (let each = 0; each < this.cells.length; each++) {
				const thing = this.cells[each];
				if (thing && (cell < 0 || thing.until < this.cells[cell]!.until)) cell = each;
			}
			const leaves = cell < 0 ? Infinity : this.cells[cell]!.until;
			const comes = at >= BANANADRAMA.startMs ? this.next : Infinity;
			const time = Math.min(leaves, comes);
			if (time > played || time >= end()) break;
			this.played = time;

			if (leaves <= comes) {
				const thing = this.cells[cell]!;
				if (thing.kind === 'bomb') effects.push(this.boom(cell, at));
				else if (thing.kind === 'snake') effects.push(this.bite(cell, at));
				else this.cells[cell] = null;
			} else {
				const empty = this.cells.flatMap((thing, spot) => (thing ? [] : [spot]));
				const kind = bananaDramaKind(this.next, this.random());
				const until = this.next + bananaDramaLife(kind, this.next);
				if (empty.length) this.cells[empty[Math.floor(this.random() * empty.length)]] = { id: ++this.ids, kind, from: this.next, until };
				this.next += bananaDramaGap(this.next, this.random());
			}
		}

		this.played = Math.max(this.played, played);
		this.check();
		return effects;
	}

	/** A click on a spot: what it did, or null for an empty spot. */
	pick(cell: number, at: number): BananaDramaEffect | null {
		this.queued = this.advance(at);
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
		this.queued = this.advance(at);
		const thing = this.cells[cell];
		if (this.ended || !thing || thing.from > this.played || !bananaDramaDanger(thing.kind)) return null;
		this.cells[cell] = null;
		return this.effect(cell, thing.kind, 'swipe', at);
	}

	/** The crate is packed: its points, and time for a full crate and for each hourglass in it. */
	pack(at: number): BananaDramaEffect | null {
		this.queued = this.advance(at);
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
	/** No count down: the row is on the paper and the clock runs as the game opens (as in the hotel client). */
	startMs: 0,
	/** How long the hint under the paper shows at the start. */
	hintMs: 2500,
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
		// (Never back: a key's time is rounded up, the next frame may come a moment before it.)
		this.played = Math.max(this.played, at - COPYWRITER.startMs);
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
