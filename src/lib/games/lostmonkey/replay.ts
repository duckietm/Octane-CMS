import type { LostMonkeyGame } from '../lostMonkey';
import { BananaDramaGame, COPYWRITER, CopyWriterGame, JungleJamGame } from './rules';

/**
 * The island's games are played in the browser and played again on the server: the server gives each game a seed
 * (its chance), the page records what the player did (each key or click that did something, with its time), and the
 * score is the server's own, from those moves alone. A page that sends a score it did not play gets nothing for it.
 */

/** One move: when (ms since the game opened) and what (see the codes below). */
export type IslandMove = [at: number, code: number];

/** A game as the page played it: its moves, and when it ended (ms since it opened). */
export interface IslandPlay {
	moves: IslandMove[];
	endAt: number;
}

/** Banana Drama's moves: a click on a spot (0 to 8), the pointer over a spot (10 to 18), the crate packed (20). */
export const DRAMA_PICK = 0;
export const DRAMA_SWIPE = 10;
export const DRAMA_PACK = 20;
/** Jungle Jam's moves: the bongo hit (0 to 3). Copy Writer's: the key (0 X, 1 Y, 2 Z). */

/** More moves than any game can take (a letter every 100 ms for the longest game, and room). */
export const MOST_MOVES = 4000;

/** The chance of a game, the same on the page and on the server for the same seed (mulberry32). */
export const seededRandom = (seed: number): (() => number) => {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
};

/** A new seed for a game (the server's). */
export const newSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0];

/** A game on the page and its moves, for the server to play again. */
export class MoveLog {
	readonly moves: IslandMove[] = [];

	/** Records a move that did something (a move that did nothing changes nothing, and is left out). */
	add(at: number, code: number, did: unknown): void {
		if (did && this.moves.length < MOST_MOVES) this.moves.push([at, code]);
	}
}

const isMove = (move: unknown): move is IslandMove =>
	Array.isArray(move) && move.length === 2 && Number.isSafeInteger(move[0]) && move[0] >= 0 && Number.isSafeInteger(move[1]) && move[1] >= 0;

/**
 * The score of a game played again from its seed and moves, to `endAt` (ms since it opened); null when the moves can
 * not be a game: not a list of [time, code], out of order, after the end, too many, or a code the game has not.
 */
export const replayScore = (game: LostMonkeyGame, seed: number, moves: unknown, endAt: unknown): number | null => {
	if (!Array.isArray(moves) || moves.length > MOST_MOVES || !Number.isSafeInteger(endAt) || (endAt as number) < 0) return null;
	const end = endAt as number;
	let last = 0;
	for (const move of moves) {
		if (!isMove(move) || move[0] < last || move[0] > end) return null;
		last = move[0];
	}
	const list = moves as IslandMove[];
	const random = seededRandom(seed);

	if (game === 'junglejam') {
		const played = new JungleJamGame();
		for (const [at, lane] of list) {
			if (lane > 3) return null;
			played.hit(lane, at);
		}
		played.advance(end);
		return played.score;
	}

	if (game === 'bananadrama') {
		const played = new BananaDramaGame(random);
		for (const [at, code] of list) {
			if (code === DRAMA_PACK) played.pack(at);
			else if (code >= DRAMA_SWIPE && code < DRAMA_SWIPE + 9) played.swipe(code - DRAMA_SWIPE, at);
			else if (code < 9) played.pick(code, at);
			else return null;
		}
		played.advance(end);
		return played.score;
	}

	const played = new CopyWriterGame(random);
	for (const [at, key] of list) {
		if (key >= COPYWRITER.letters.length) return null;
		played.press(COPYWRITER.letters[key], at);
	}
	played.advance(end);
	return played.score;
};
