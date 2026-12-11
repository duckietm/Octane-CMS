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

// ---- Banana Drama: bananas and bombs fall for a minute and a quarter, a banana caught in a row is worth more

export const BANANADRAMA = { gameMs: 75_000, startMs: 2500, lives: 3, shortestMs: 330, longestMs: 900, speedUpMs: 560, closest: 0.7 };

/** The time before the next banana or bomb, progress from 0 to 1, random from 0 to 1. */
export const bananaDramaGap = (progress: number, random: number) => Math.max(BANANADRAMA.shortestMs, BANANADRAMA.longestMs - BANANADRAMA.speedUpMs * progress) * (BANANADRAMA.closest + random * 0.6);

/** A banana caught: 10 points a banana in the row, at most 100. */
export const bananaDramaPoints = (streak: number) => 10 * Math.min(10, streak);

/**
 * More than a game can give: everything that falls a banana, falling as close together as the game ever lets it, all
 * caught at 100 points (the gap is never under 70% of 900 - 560 x progress, so at most this many things fall).
 */
export const BANANADRAMA_BEST = Math.ceil(
	100 * ((BANANADRAMA.gameMs / (BANANADRAMA.closest * BANANADRAMA.speedUpMs)) * Math.log(BANANADRAMA.longestMs / (BANANADRAMA.longestMs - BANANADRAMA.speedUpMs)) + 1)
);

/** The best score of each game, and how long a whole game lasts. */
export const ISLAND_GAMES = {
	junglejam: { best: JUNGLEJAM_BEST, ms: JUNGLEJAM.startMs + JUNGLEJAM.gameMs },
	bananadrama: { best: BANANADRAMA_BEST, ms: BANANADRAMA.startMs + BANANADRAMA.gameMs }
} as const;
