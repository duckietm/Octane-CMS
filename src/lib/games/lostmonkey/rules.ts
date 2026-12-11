import PATTERNS from './junglejam.json';

/**
 * The rules of the island's two games that the page and the server share: the page plays them, the server knows from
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

// ---- Banana Drama: things show up on a field of nine; click the good bananas to fill crates, before the time runs out

export const BANANADRAMA = {
	startMs: 2500,
	/** The time on the clock at the start; hourglasses add to it, snakes take from it. */
	clockMs: 40_000,
	/** A game never lasts longer than this, whatever the clock says. */
	longestMs: 120_000,
	/** What an hourglass gives and a snake takes. */
	hourglassMs: 3000,
	snakeMs: 5000,
	/** Bananas in a full crate, and what a full crate is worth. */
	crate: 12,
	crateBonus: 100,
	cells: 9,
	/** Things show up at most this often (the gap shrinks to it as the game goes on). */
	shortestGapMs: 250
};

export type BananaDramaKind = 'banana' | 'bunch' | 'rotten' | 'bomb' | 'snake' | 'hourglass';

/** Each thing: its points, the bananas it puts in the crate, and how often it shows up at the start and after a minute. */
export const BANANADRAMA_THINGS: Record<BananaDramaKind, { points: number; bananas: number; early: number; late: number }> = {
	banana: { points: 10, bananas: 1, early: 38, late: 30 },
	bunch: { points: 30, bananas: 3, early: 12, late: 10 },
	rotten: { points: -20, bananas: 0, early: 15, late: 21 },
	bomb: { points: 0, bananas: 0, early: 10, late: 16 },
	snake: { points: 0, bananas: 0, early: 9, late: 15 },
	hourglass: { points: 0, bananas: 0, early: 8, late: 5 }
};

const KINDS = Object.keys(BANANADRAMA_THINGS) as BananaDramaKind[];

/** How far into the game (0 to 1, a minute in). */
const progressAt = (playedMs: number) => Math.max(0, Math.min(1, playedMs / 60_000));

/** The time before the next thing shows up; random from 0 to 1. */
export const bananaDramaGap = (playedMs: number, random: number) => Math.max(BANANADRAMA.shortestGapMs, 450 - 200 * progressAt(playedMs)) * (1 + 0.5 * random);

/** How long a thing stays. */
export const bananaDramaLife = (playedMs: number) => Math.max(2000, 4200 - 2200 * progressAt(playedMs));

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

export interface BananaDramaThing {
	id: number;
	kind: BananaDramaKind;
	/** When it showed up and when it goes (ms of play). */
	from: number;
	until: number;
}

/** What a click did, for the page to show. */
export interface BananaDramaEffect {
	id: number;
	cell: number;
	kind: BananaDramaKind;
	at: number;
	points: number;
	timeMs: number;
	/** A crate filled up with this click. */
	crate: boolean;
}

/** A game of Banana Drama, played on the page (the times are ms since the game was opened, the count down included). */
export class BananaDramaGame {
	cells: (BananaDramaThing | null)[] = Array.from({ length: BANANADRAMA.cells }, () => null);
	score = 0;
	/** Bananas in the crate being filled, and the crates filled. */
	crate = 0;
	crates = 0;
	/** Time added (hourglasses) and taken (snakes). */
	bonusMs = 0;
	played = 0;
	ended = false;
	private next = 0;
	private ids = 0;

	constructor(private readonly random: () => number = Math.random) {}

	/** The time left on the clock. */
	get left(): number {
		return Math.max(0, BANANADRAMA.clockMs + this.bonusMs - this.played);
	}

	/** The game moves on to this time: things show up and go, the clock runs. */
	advance(at: number): void {
		if (this.ended) return;
		this.played = Math.max(0, at - BANANADRAMA.startMs);

		for (let cell = 0; cell < this.cells.length; cell++) {
			const thing = this.cells[cell];
			if (thing && thing.until <= this.played) this.cells[cell] = null;
		}

		while (this.played >= this.next && at >= BANANADRAMA.startMs) {
			const empty = this.cells.flatMap((thing, cell) => (thing ? [] : [cell]));
			// (After a pause of the page, the things that would have come and gone meanwhile are skipped.)
			if (empty.length && this.next + bananaDramaLife(this.next) > this.played) {
				const cell = empty[Math.floor(this.random() * empty.length)];
				this.cells[cell] = { id: ++this.ids, kind: bananaDramaKind(this.next, this.random()), from: this.next, until: this.next + bananaDramaLife(this.next) };
			}
			this.next += bananaDramaGap(this.next, this.random());
		}

		if (this.left <= 0 || this.played >= BANANADRAMA.longestMs) this.ended = true;
	}

	/** A click on a cell: what it did, or null for an empty cell. */
	pick(cell: number, at: number): BananaDramaEffect | null {
		this.advance(at);
		const thing = this.cells[cell];
		if (this.ended || !thing || thing.from > this.played) return null;
		this.cells[cell] = null;

		const rule = BANANADRAMA_THINGS[thing.kind];
		const before = this.score;
		let timeMs = 0;
		let crate = false;

		this.score = Math.max(0, this.score + rule.points);
		this.crate += rule.bananas;
		if (this.crate >= BANANADRAMA.crate) {
			this.crate -= BANANADRAMA.crate;
			this.crates++;
			this.score += BANANADRAMA.crateBonus;
			crate = true;
		}
		if (thing.kind === 'bomb') this.crate = 0;
		if (thing.kind === 'hourglass') timeMs = BANANADRAMA.hourglassMs;
		if (thing.kind === 'snake') timeMs = -BANANADRAMA.snakeMs;
		this.bonusMs += timeMs;
		if (this.left <= 0) this.ended = true;

		return { id: thing.id, cell, kind: thing.kind, at, points: this.score - before, timeMs, crate };
	}
}

/**
 * More than a game can give: something shows up as often as the game ever lets it, for the longest game, and every one
 * is a bunch (30 points and a quarter of a full crate's bonus).
 */
export const BANANADRAMA_BEST = Math.ceil(
	(Math.floor(BANANADRAMA.longestMs / BANANADRAMA.shortestGapMs) + 1) * (BANANADRAMA_THINGS.bunch.points + (BANANADRAMA_THINGS.bunch.bananas / BANANADRAMA.crate) * BANANADRAMA.crateBonus)
);

/** The best score of each game, and how long a whole game lasts. */
export const ISLAND_GAMES = {
	junglejam: { best: JUNGLEJAM_BEST, ms: JUNGLEJAM.startMs + JUNGLEJAM.gameMs },
	bananadrama: { best: BANANADRAMA_BEST, ms: BANANADRAMA.startMs + BANANADRAMA.longestMs }
} as const;
