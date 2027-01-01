import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import drama from '#lib/games/lostmonkey/drama.json';
import island from '#lib/games/lostmonkey/island.json';
import { LOSTMONKEY_PET } from '#lib/games/lostMonkey.ts';
import { PET, petDirection, petFrame, petPostureMs } from '#lib/games/lostmonkey/pet.ts';
import { BANANADRAMA, BANANADRAMA_BEST, BananaDramaGame, bananaDramaPack, COPYWRITER, COPYWRITER_BEST, CopyWriterGame, JUNGLEJAM, JUNGLEJAM_BEST, jungleJamBeats, JungleJamGame, type BananaDramaKind } from '#lib/games/lostmonkey/rules.ts';
import { DRAMA_PACK, DRAMA_PICK, DRAMA_SWIPE, MoveLog, replayScore, seededRandom } from '#lib/games/lostmonkey/replay.ts';
import { CHEST_COINS, DAILY_COINS, mostScore, LostMonkeyIsland, LostMonkeyIslands, LostMonkeyRefusal, ROCKET_READY, type LostMonkeyScore } from './lostMonkey';

const NOW = 1_000_000_000;

/** A Jungle Jam played perfectly for its first `hits` fruits, as the page sends it. */
const jamPlay = (hits: number) => {
	const balls = jungleJamBeats().slice(0, hits);
	return { moves: balls.map((ball) => [ball.at, ball.lane]), endAt: (balls.at(-1)?.at ?? 0) + 1000 };
};

/** The same numbers every run. */
const seeded = (seed = 7) => {
	let state = seed;
	return () => {
		state = (state * 1103515245 + 12345) % 2147483648;
		return state / 2147483648;
	};
};

// The hotel's own tests (Polaris LostMonkeyIslandTest), one for one.
describe('Lost Monkey island', () => {
	it('the needs go down and the trees grow back', () => {
		const island = LostMonkeyIsland.fresh(NOW, 3);

		island.harvest(0);
		expect(island.bananas).toBe(3 + 9);
		expect(() => island.harvest(0)).toThrow(LostMonkeyRefusal);

		island.advance(NOW + 5 * 3_600_000);
		expect(island.hunger).toBeCloseTo(30, 2);
		expect(island.treeBunches[0]).toBe(3);

		island.feed();
		expect(island.hunger).toBeCloseTo(50, 2);
		expect(island.bananas).toBe(11);
	});

	it('sleeping gives the energy back and wakes the monkey up', () => {
		const island = LostMonkeyIsland.fresh(NOW, 0);

		island.energy = 10;
		island.sleep();
		expect(() => island.feed()).toThrow(LostMonkeyRefusal);

		island.advance(NOW + 30 * 60_000);
		expect(island.asleep).toBe(false);
		expect(island.energy).toBeCloseTo(100, 2);
	});

	it('the monkey is named on the first visit', () => {
		const island = LostMonkeyIsland.fresh(NOW, 0);

		expect(island.created).toBe(false);
		expect(() => island.create(2, '!')).toThrow(LostMonkeyRefusal);
		island.create(11, '  Bobo   le singe ');
		expect(island.created).toBe(true);
		expect(island.name).toBe('Bobo le singe');
		expect(island.colour).toBe(2);
		expect(LostMonkeyIsland.fromJson(island.toJson(), NOW).name).toBe('Bobo le singe');
	});

	it('the rocket is built part by part, then flies', () => {
		const island = LostMonkeyIsland.fresh(NOW, 0);

		island.coins = 10_000;
		expect(() => island.launch()).toThrow(LostMonkeyRefusal);
		for (let part = 0; part < ROCKET_READY; part++) island.buildRocket();
		expect(() => island.buildRocket()).toThrow(LostMonkeyRefusal);
		island.launch();
		expect(island.rocket).toBe(0);
		expect(island.launches).toBe(1);
	});

	it("the games' coins have a daily limit and the island is saved", () => {
		const island = LostMonkeyIsland.fresh(NOW, 0);
		const before = island.coins;
		let won = 0;

		for (let game = 0; game < 10; game++) won += island.reward(5000, 7);

		expect(won).toBe(DAILY_COINS);
		expect(island.coins).toBe(before + won);
		expect(island.reward(5000, 8)).toBe(80);

		const again = LostMonkeyIsland.fromJson(island.toJson(), NOW);
		expect(again.coins).toBe(island.coins);
		expect(again.view(NOW).parts).toHaveLength(ROCKET_READY);
	});

	it('a damaged island starts again', () => {
		expect(LostMonkeyIsland.fromJson({ hunger: 'lots' }, NOW).toJson()).toEqual(LostMonkeyIsland.fresh(NOW, 0).toJson());
		expect(LostMonkeyIsland.fromJson(null, NOW).created).toBe(false);
	});
});

describe('Lost Monkey islands', () => {
	const store = () => {
		const saved = new Map<number, string>();
		return { saved, load: async (userId: number) => saved.get(userId) ?? null, save: async (userId: number, state: string) => void saved.set(userId, state) };
	};

	it('does not save a new island over one that could not be read', async () => {
		const kept = store();
		await new LostMonkeyIslands(kept).act(1, 'create', { colour: 4, name: 'Coco' }, NOW);
		const before = kept.saved.get(1);
		let down = true;
		const after = new LostMonkeyIslands({ ...kept, load: async (userId) => (down ? Promise.reject(new Error('database away')) : kept.load(userId)) });

		await expect(after.act(1, 'create', { colour: 1, name: 'Other' }, NOW)).rejects.toThrow('database away');
		expect(kept.saved.get(1)).toBe(before);
		down = false;
		expect(await after.view(1, NOW)).toMatchObject({ name: 'Coco', colour: 4 });
	});

	it('keeps the island, asks for the monkey first, and saves every action', async () => {
		const kept = store();
		const islands = new LostMonkeyIslands(kept);

		await expect(islands.act(5, 'feed', {}, NOW)).rejects.toMatchObject({ code: 'not_created' });
		const view = await islands.act(5, 'create', { colour: 4, name: 'Bongo' }, NOW);
		expect(view).toMatchObject({ created: true, name: 'Bongo', colour: 4, bananas: 3 });

		await islands.act(5, 'harvest', { tree: 1 }, NOW + 1000);
		expect(JSON.parse(kept.saved.get(5)!).bananas).toBe(12);

		// Another server process (or a restart) reads it back.
		const again = new LostMonkeyIslands(kept);
		expect((await again.view(5, NOW + 2000)).trees).toEqual([3, 0, 3]);
	});

	it('the treasure chest gives its coins once a day, and is full again the next day', async () => {
		const islands = new LostMonkeyIslands(store());
		const day = Math.floor(NOW / 86_400_000);
		const before = await islands.act(6, 'create', { colour: 1, name: 'Kiki' }, NOW);
		expect(before).toMatchObject({ chestFull: true, chestCoins: CHEST_COINS, chestIn: 0 });

		const opened = await islands.act(6, 'chest', {}, NOW + 1000);
		expect(opened.coins).toBe(before.coins + CHEST_COINS);
		expect(opened.coinsToday).toBe(0);
		expect(opened).toMatchObject({ chestFull: false, chestIn: (day + 1) * 86_400_000 - NOW - 1000 });
		await expect(islands.act(6, 'chest', {}, NOW + 2000)).rejects.toMatchObject({ code: 'chest_empty' });

		const tomorrow = (day + 1) * 86_400_000 + 1;
		expect((await islands.view(6, tomorrow)).chestFull).toBe(true);
		expect((await islands.act(6, 'chest', {}, tomorrow)).coins).toBe(opened.coins + CHEST_COINS);

		// The day the chest was opened is saved with the island.
		const island = LostMonkeyIsland.fromJson({ ...LostMonkeyIsland.fresh(NOW, 0).toJson(), chestDay: day }, NOW);
		expect(island.view(NOW).chestFull).toBe(false);
	});

	it('the coins earned are its XP: each level reached gives its badge, in order, once, and one the hotel refused is given at the next action', async () => {
		const saved = store();
		const islands = new LostMonkeyIslands(saved);
		const given: string[] = [];
		let hotelDown = false;
		islands.giveBadge = async (userId, code) => {
			if (hotelDown) throw new Error('down');
			given.push(`${userId}:${code}`);
		};

		const created = await islands.act(8, 'create', { colour: 2, name: 'Bobo' }, NOW);
		expect(created).toMatchObject({ level: 1, xp: 0, badgeLevel: 1, newBadges: [1] });
		expect(given).toEqual(['8:ACH_BadMonkeyLevelUp1']);
		expect((await islands.act(8, 'wash', {}, NOW + 1000)).newBadges).toBeUndefined();

		// Three days of chests: 45 XP, still level 1; the fourth reaches level 2 (50) while the hotel is down.
		const day = (n: number) => (Math.floor(NOW / 86_400_000) + n) * 86_400_000 + 1;
		for (const n of [1, 2, 3]) await islands.act(8, 'chest', {}, day(n));
		hotelDown = true;
		const reached = await islands.act(8, 'chest', {}, day(4));
		expect(reached).toMatchObject({ level: 2, xp: 4 * CHEST_COINS, badgeLevel: 1 });
		expect(reached.newBadges).toBeUndefined();

		hotelDown = false;
		expect(await islands.act(8, 'wash', {}, day(4) + 1000)).toMatchObject({ badgeLevel: 2, newBadges: [2] });
		expect(given).toEqual(['8:ACH_BadMonkeyLevelUp1', '8:ACH_BadMonkeyLevelUp2']);

		// Kept with the island.
		const again = new LostMonkeyIslands(saved);
		expect(await again.view(8, day(4) + 2000)).toMatchObject({ level: 2, xp: 4 * CHEST_COINS, badgeLevel: 2 });
	});

	it('the furni come at their level and in their month, each once, and one the hotel refused does not hold back the others', async () => {
		const saved = store();
		const islands = new LostMonkeyIslands(saved);
		const given: string[] = [];
		const missing = new Set(['lm_bananadrink']);
		islands.giveFurni = async (userId, item) => {
			if (missing.has(item)) throw new Error(`${item} is not in items_base`);
			given.push(`${userId}:${item}`);
		};

		// In May: nothing for a level 1 monkey.
		const may = Date.UTC(2026, 4, 3);
		expect((await islands.act(9, 'create', { colour: 0, name: 'Momo' }, may)).newFurni).toBeUndefined();

		// Level 6 (800 XP): the skull; the drink machine the hotel does not have waits.
		saved.saved.set(9, JSON.stringify({ ...JSON.parse(saved.saved.get(9)!), xp: 800 }));
		const later = new LostMonkeyIslands(saved);
		later.giveFurni = islands.giveFurni;
		const six = await later.act(9, 'wash', {}, may + 1000);
		expect(six).toMatchObject({ level: 6, newFurni: ['lm_crystal_skull'], furni: ['lm_crystal_skull'] });
		expect((await later.act(9, 'wash', {}, may + 2000)).newFurni).toBeUndefined();

		missing.clear();
		expect((await later.act(9, 'wash', {}, may + 3000)).newFurni).toEqual(['lm_bananadrink']);

		// December: the Christmas Penguin, once.
		const december = Date.UTC(2026, 11, 12);
		expect((await later.act(9, 'wash', {}, december)).newFurni).toEqual(['penguin_elf']);
		expect((await later.act(9, 'wash', {}, december + 1000)).newFurni).toBeUndefined();
		expect(given).toEqual(['9:lm_crystal_skull', '9:lm_bananadrink', '9:penguin_elf']);
	});

	it('at level 10 the monkey itself becomes a hotel pet, with its name and colour, once', async () => {
		const saved = store();
		const islands = new LostMonkeyIslands(saved);
		const pets: string[] = [];
		islands.givePet = async (userId, name, colour) => void pets.push(`${userId}:${name}:${colour}`);
		islands.giveFurni = async () => undefined;

		await islands.act(10, 'create', { colour: 5, name: 'Coco' }, NOW);
		expect(pets).toEqual([]);
		saved.saved.set(10, JSON.stringify({ ...JSON.parse(saved.saved.get(10)!), xp: 3000 }));
		const later = new LostMonkeyIslands(saved);
		later.givePet = islands.givePet;
		later.giveFurni = islands.giveFurni;
		const ten = await later.act(10, 'wash', {}, NOW + 1000);
		expect(ten.level).toBe(10);
		expect(ten.newFurni).toEqual(expect.arrayContaining(['nest_with_statue', LOSTMONKEY_PET]));
		await later.act(10, 'wash', {}, NOW + 2000);
		expect(pets).toEqual(['10:Coco:5']);
	});

	it('an island from before the levels gets the XP of its rockets', () => {
		const old = LostMonkeyIsland.fromJson({ ...LostMonkeyIsland.fresh(NOW, 0).toJson(), launches: 1, rocket: 2, created: true, xp: undefined, badgeLevel: undefined }, NOW);
		expect(old.xp).toBe(25 + 40 + 60 + 80 + 110 + 150 + 200 + 100 + 25 + 40);
		expect(old.level()).toBe(6);
		expect(old.badgeLevel).toBe(0);
	});

	it('scores a game no faster than it could be played, and only a game of a sensible length', async () => {
		const scores: LostMonkeyScore[] = [];
		const islands = new LostMonkeyIslands(store(), (score) => scores.push(score));
		await islands.act(1, 'create', { colour: 0, name: 'Coco' }, NOW);

		await expect(islands.act(1, 'score', { score: 900 }, NOW)).rejects.toMatchObject({ code: 'no_game' });
		await expect(islands.act(1, 'play', { game: 'tetris' }, NOW)).rejects.toMatchObject({ code: 'no_game' });

		// Too short: nothing.
		await islands.act(1, 'play', { game: 'junglejam' }, NOW);
		expect(islands.playing(NOW)).toBe(1);
		// Left without its end: it does not count as being played for ever.
		expect(islands.playing(NOW + 11 * 60_000)).toBe(0);
		expect(await islands.act(1, 'score', { score: 5000, ...jamPlay(3) }, NOW + 5000)).toMatchObject({ coinsWon: 0, scoreCounted: 0, scoreNote: 'short' });
		expect(islands.playing(NOW + 5000)).toBe(0);

		// Twenty seconds of Jungle Jam: the score of the fruits hit in that time, whatever the page claims.
		await islands.act(1, 'play', { game: 'junglejam' }, NOW + 10_000);
		const played = jamPlay(jungleJamBeats().filter((ball) => ball.at < 19_000).length);
		const view = await islands.act(1, 'score', { score: 99_999, ...played }, NOW + 30_000);
		const real = replayScore('junglejam', 0, played.moves, played.endAt)!;
		expect(real).toBeGreaterThan(0);
		expect(scores).toEqual([{ userId: 1, game: 'junglejam', score: real, won: real >= 1500 }]);
		expect(view.scoreCounted).toBe(real);
	});

	it('counts only a game the page played: a claimed score, or moves that are no game, count for nothing', async () => {
		const scores: LostMonkeyScore[] = [];
		const islands = new LostMonkeyIslands(store(), (score) => scores.push(score));
		await islands.act(1, 'create', { colour: 0, name: 'Coco' }, NOW);
		const send = async (body: Record<string, unknown>, at: number, after = 60_000) => {
			await islands.act(1, 'play', { game: 'junglejam' }, at);
			return islands.act(1, 'score', body, at + after);
		};
		const game = jamPlay(30);

		// A score alone, without moves: nothing.
		expect(await send({ score: 7360 }, NOW)).toMatchObject({ coinsWon: 0, scoreCounted: 0, scoreNote: 'moves' });
		// Moves out of order, after the end, unknown, too many, not numbers: nothing.
		for (const moves of [
			[...game.moves].reverse(),
			[[game.endAt + 5, 0]],
			[[1000, 7]],
			Array.from({ length: 5000 }, (_, n) => [n, 0]),
			[['5000', 0]],
			[[5000.5, 0]],
			'everything'
		]) {
			expect(await send({ score: 7360, moves, endAt: game.endAt }, NOW + 100_000)).toMatchObject({ coinsWon: 0, scoreCounted: 0, scoreNote: 'moves' });
		}
		// A game that would have lasted longer than the time that passed on the server: nothing.
		expect(await send({ ...jamPlay(113) }, NOW + 200_000, 60_000)).toMatchObject({ coinsWon: 0, scoreCounted: 0, scoreNote: 'moves' });
		// The same moves twice the fruit (a hit sent twice) count once: the game itself says what a move did.
		const twice = { moves: game.moves.flatMap((move) => [move, move]), endAt: game.endAt };
		expect((await send(twice, NOW + 300_000)).scoreCounted).toBe(replayScore('junglejam', 0, game.moves, game.endAt));
		expect(scores).toHaveLength(1);
	});

	it("the server plays the page's game again to the same score, however often the page moved it", () => {
		for (let run = 0; run < 12; run++) {
			const frames = seededRandom(1000 + run);
			const seed = 77 + run;
			for (const name of ['junglejam', 'bananadrama', 'copywriter'] as const) {
				const log = new MoveLog();
				const jam = new JungleJamGame();
				const drama = new BananaDramaGame(seededRandom(seed));
				const writer = new CopyWriterGame(seededRandom(seed));
				let frame = 0;
				let ended = false;
				// A page: a frame every 10 to 40 ms (at fractions of a ms), a move now and then, at the next whole ms.
				while (!ended && frame < 130_000) {
					frame += 10 + frames() * 30;
					const at = Math.ceil(frame + frames());
					if (name === 'junglejam') {
						jam.advance(frame);
						const ball = jam.balls.find((each) => !each.done && Math.abs(each.at - at) < 120);
						if (ball && frames() < 0.6) log.add(at, ball.lane, jam.hit(ball.lane, at));
						else if (frames() < 0.02) log.add(at, 1, jam.hit(1, at));
						ended = jam.ended;
					} else if (name === 'bananadrama') {
						drama.advance(frame);
						const cell = Math.floor(frames() * 9);
						const thing = drama.cells[cell];
						if (drama.crate.length >= 3 && frames() < 0.3) log.add(at, DRAMA_PACK, drama.pack(at));
						else if (thing && (thing.kind === 'bomb' || thing.kind === 'snake') && frames() < 0.5) log.add(at, DRAMA_SWIPE + cell, drama.swipe(cell, at));
						else if (thing && frames() < 0.3) log.add(at, DRAMA_PICK + cell, drama.pick(cell, at));
						ended = drama.ended;
					} else {
						writer.advance(frame);
						if (frames() < 0.5) {
							const right = writer.row[writer.typed];
							const key = frames() < 0.08 ? COPYWRITER.letters[(COPYWRITER.letters.indexOf(right) + 1) % 3] : right;
							log.add(at, COPYWRITER.letters.indexOf(key), writer.press(key, at));
						}
						ended = writer.ended;
					}
				}
				const score = name === 'junglejam' ? jam.score : name === 'bananadrama' ? drama.score : writer.score;
				expect(score, name).toBeGreaterThan(0);
				expect(replayScore(name, seed, log.moves, Math.ceil(frame) + 1), `${name} run ${run}`).toBe(score);
			}
		}
	});

	it('says why a game gave fewer coins than a tenth of its score', async () => {
		const islands = new LostMonkeyIslands(store(), () => {});
		await islands.act(1, 'create', { colour: 0, name: 'Coco' }, NOW);
		// 22 fruits hit perfectly: 6 × 10 + 6 × 20 + 6 × 30 + 4 × 40 = 520 points; the whole game: its best, 7360.
		const game = async (hits: number, at: number) => {
			await islands.act(1, 'play', { game: 'junglejam' }, at);
			return islands.act(1, 'score', { score: 0, ...jamPlay(hits) }, at + 100_000);
		};

		const plain = await game(22, NOW);
		expect(plain).toMatchObject({ coinsWon: 52, scoreCounted: 520 });
		expect(plain.scoreNote).toBeUndefined();
		// 52 + 4 × 80 = 372 of the day's 400: the next game gives the 28 left.
		for (let n = 1; n <= 4; n++) expect(await game(113, NOW + n * 200_000)).toMatchObject({ coinsWon: 80, scoreCounted: 7360, scoreNote: 'game' });
		expect(await game(22, NOW + 1_000_000)).toMatchObject({ coinsWon: 28, scoreNote: 'daily' });
		expect(await game(22, NOW + 1_200_000)).toMatchObject({ coinsWon: 0, scoreNote: 'daily', coinsToday: 400 });
	});

	it("each game's best score: a whole Jungle Jam played perfectly counts in full, never more", () => {
		// 113 fruits, each 10 points times the multiplier (one more every six perfect hits in a row, up to x8).
		expect(jungleJamBeats()).toHaveLength(113);
		expect(JUNGLEJAM_BEST).toBe(7360);
		expect(mostScore('junglejam', 94_000)).toBe(JUNGLEJAM_BEST);
		expect(mostScore('junglejam', 47_000)).toBe(JUNGLEJAM_BEST / 2);
		// Banana Drama is random: its bound, every thing a bunch in a full crate (3 × 40) as often as things ever show up
		// for two minutes.
		expect(BANANADRAMA_BEST).toBe(401 * 120);
	});


	it('a tired monkey does not play', async () => {
		const islands = new LostMonkeyIslands(store());
		await islands.act(1, 'create', { colour: 0, name: 'Pip' }, NOW);
		// Fourteen hours awake: no energy left.
		await expect(islands.act(1, 'play', { game: 'junglejam' }, NOW + 14 * 3_600_000)).rejects.toMatchObject({ code: 'too_tired' });
	});
});

describe('Jungle Jam', () => {
	const { startMs: START, phasesMs: PHASES, perfectMs, goodMs } = JUNGLEJAM;

	it('two bongos, then three, then four, with no fruit landing as a bongo comes', () => {
		const beats = jungleJamBeats();
		expect(beats.every((beat) => beat.lane < beat.lanes)).toBe(true);
		expect(beats.filter((beat) => beat.at < START + PHASES[0]).every((beat) => beat.lanes === 2)).toBe(true);
		expect(beats.filter((beat) => beat.at >= START + PHASES[1]).every((beat) => beat.lanes === 4)).toBe(true);
		expect(new Set(beats.map((beat) => beat.lanes))).toEqual(new Set([2, 3, 4]));
		for (const phase of PHASES) expect(beats.some((beat) => Math.abs(beat.at - START - phase) < 800)).toBe(false);
		expect(new Set(beats.map((beat) => beat.fruit))).toEqual(new Set(['melon', 'mango']));
	});

	it('perfect hits raise the multiplier every six, a good hit or a miss brings it back to x1', () => {
		const game = new JungleJamGame();
		const balls = game.balls;
		for (let n = 0; n < 6; n++) expect(game.hit(balls[n].lane, balls[n].at + perfectMs)).toMatchObject({ action: 'perfect', points: 10 });
		expect(game.multiplier).toBe(2);
		expect(game.hit(balls[6].lane, balls[6].at - perfectMs)).toMatchObject({ action: 'perfect', points: 20 });
		expect(game.hit(balls[7].lane, balls[7].at + goodMs)).toMatchObject({ action: 'good', points: 10 });
		expect(game.multiplier).toBe(1);
		expect(game.score).toBe(90);
		// Nothing on the bongo, or too late.
		expect(game.hit(balls[8].lane, balls[8].at - goodMs - 1)).toBeNull();
		expect(game.advance(balls[8].at + goodMs + 1)).toMatchObject([{ action: 'miss', lane: balls[8].lane }]);
		expect(game.misses).toBe(1);
	});

	it('sixteen missed fruits and the game is over', () => {
		const game = new JungleJamGame();
		game.advance(game.balls[14].at + goodMs + 1);
		expect(game.ended).toBe(false);
		game.advance(game.balls[15].at + goodMs + 1);
		expect(game.misses).toBe(16);
		expect(game.ended).toBe(true);
		expect(game.hit(game.balls[16].lane, game.balls[16].at)).toBeNull();
	});
});

describe('Copy Writer', () => {
	const START = COPYWRITER.startMs;
	/** A game whose rows are all X (then, after a mistake, still X). */
	const plain = () => new CopyWriterGame(() => 0);

	it('a row typed in order gives its letters and its series in points, and time back, never past the start', () => {
		const game = plain();
		expect(game.row).toBe('XXX');
		expect(game.press('X', START - 1)).toBeNull();
		expect(game.press('A', START)).toBeNull();

		game.advance(START + 3000);
		expect(game.press('X', START + 3000)).toMatchObject({ action: 'good' });
		game.press('X', START + 3000);
		// 3 × 10 + 5 for a series of one, as in the game: +35, then +40.
		expect(game.press('X', START + 3000)).toMatchObject({ action: 'row', points: 35, timeMs: 1500, series: 1 });
		expect(game.left).toBe(COPYWRITER.clockMs - 1500);
		for (let n = 0; n < 3; n++) game.press('X', START + 3000);
		expect(game.score).toBe(75);
		// Two good rows: the next is one longer; the clock shows no more than at the start.
		expect(game.row).toBe('XXXX');
		expect(game.left).toBe(COPYWRITER.clockMs);
		expect(game.series).toBe(2);
	});

	it('a mistake costs time, ends the series and brings a new row, one shorter', () => {
		const game = new CopyWriterGame(seeded(4));
		game.length = 5;
		game.series = 3;
		game.advance(START + 1000);
		const wrong = 'XYZ'.split('').find((letter) => letter !== game.row[0])!;
		expect(game.press(wrong, START + 1000)).toMatchObject({ action: 'miss', timeMs: -1500, series: 0 });
		expect([game.series, game.length, game.row.length, game.typed]).toEqual([0, 4, 4, 0]);
		expect(game.left).toBe(COPYWRITER.clockMs - 1000 - 1500);
		for (const letter of game.row) game.press(letter, START + 1000);
		expect(game.score).toBe(4 * 10 + 5);
	});

	it('the game ends when the clock runs out, or after two minutes', () => {
		const game = plain();
		game.advance(START + COPYWRITER.clockMs - 1);
		expect(game.ended).toBe(false);
		game.advance(START + COPYWRITER.clockMs);
		expect(game.ended).toBe(true);
		expect(game.press('X', START + COPYWRITER.clockMs)).toBeNull();

		const long = plain();
		long.bonusMs = 999_999;
		long.advance(START + COPYWRITER.longestMs);
		expect(long.ended).toBe(true);
	});

	it('its best score is more than anyone types: a letter every tenth of a second for two minutes, in the best rows', () => {
		expect(COPYWRITER_BEST).toBe(32_000);
		const game = plain();
		let at = START;
		while (!game.ended) game.press('X', (at += COPYWRITER.fastestLetterMs));
		expect(game.score).toBeLessThan(COPYWRITER_BEST);
		expect(mostScore('copywriter', 64_000)).toBeLessThan(COPYWRITER_BEST);
	});
});

describe('the island sheets', () => {
	it.each([
		['island.json', 'lm-island.png', island],
		['drama.json', 'lm-drama.png', drama],
		['pet.json', 'lm-pet.png', PET]
	])("%s belongs to this %s: its version is the picture's sha1, and every frame lies inside it", (_, picture, atlas) => {
		const png = readFileSync(`static/assets/games/lostmonkey/${picture}`);
		expect(createHash('sha1').update(png).digest('hex').startsWith(atlas.version)).toBe(true);
		expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([atlas.width, atlas.height]);
		for (const [x, y, w, h] of Object.values(atlas.frames) as number[][]) expect(x >= 0 && y >= 0 && x + w <= atlas.width && y + h <= atlas.height).toBe(true);
	});
});

describe('the monkey, the hotel\'s pet', () => {
	it('has every frame of its postures and gestures in the eight directions, and a palette for each colour to choose', () => {
		for (let direction = 0; direction < 8; direction++) {
			for (const posture of Object.values(PET.postures)) for (const id of posture.frames) expect(PET.frames[`a_${direction}_${id}`]).toBeDefined();
			for (const id of Object.values(PET.gestures)) expect(PET.frames[`b_${direction}_${id}`]).toBeDefined();
		}
		expect(PET.palettes.length).toBeGreaterThanOrEqual(9);
		for (const palette of PET.palettes) expect(palette).toHaveLength(PET.used.length * 6);
	});

	it('faces the way it walks, and plays a posture in the hotel\'s ticks (24 a second)', () => {
		expect([petDirection(1, 0), petDirection(1, 1), petDirection(0, 1), petDirection(-1, 1), petDirection(-1, 0), petDirection(-1, -1), petDirection(0, -1), petDirection(1, -1)]).toEqual([1, 2, 3, 4, 5, 6, 7, 0]);
		// Walking: 100 to 103, three ticks each, over and over.
		expect([0, 125, 250, 375, 500].map((ms) => petFrame('mv', ms + 1))).toEqual([100, 101, 102, 103, 100]);
		// Falling asleep plays once and stays on its last frame.
		expect(petFrame('slp-in', petPostureMs('slp-in') * 2)).toBe(1406);
		expect(petFrame('nothing', 1000)).toBe(0);
	});
});

describe('Banana Drama', () => {
	/** A game whose random numbers come from a list (then 0.5). */
	const rigged = (...numbers: number[]) => new BananaDramaGame(() => numbers.shift() ?? 0.5);
	const START = BANANADRAMA.startMs;
	const put = (game: BananaDramaGame, cell: number, kind: BananaDramaKind, until = 999_999) => (game.cells[cell] = { id: cell, kind, from: 0, until });

	it('things show up in the empty spots after the count down, and go again', () => {
		const game = new BananaDramaGame(seeded(3));
		game.advance(START - 100);
		expect(game.cells.every((cell) => cell === null)).toBe(true);
		game.advance(START);
		expect(game.cells.filter(Boolean)).toHaveLength(1);
		game.advance(START + 10_000);
		const shown = game.cells.filter(Boolean);
		expect(shown.length).toBeGreaterThan(0);
		for (const thing of shown) expect(thing!.until).toBeGreaterThan(game.played);
	});

	it('clicked things go in the crate, five at most; packing it counts them times the multiplier, a full crate gives time', () => {
		const game = rigged();
		game.advance(START + 1000);
		expect(game.pack(START + 1000)).toBeNull();

		for (const [cell, kind] of [[0, 'banana'], [1, 'bunch'], [2, 'green'], [3, 'rotten'], [4, 'hourglass']] as const) {
			put(game, cell, kind);
			expect(game.pick(cell, START + 1000)).toMatchObject({ action: 'pick', kind });
		}
		put(game, 5, 'banana');
		expect(game.pick(5, START + 1000)).toMatchObject({ action: 'full' });
		expect(game.cells[5]).not.toBeNull();

		// (1 + 3 + 2 + 0 + 0) × 40, and three seconds for the full crate and three for the hourglass.
		expect(game.pack(START + 1000)).toMatchObject({ action: 'pack', points: 240, timeMs: 6000, multiplier: 40 });
		expect([game.score, game.packs, game.crate]).toEqual([240, 1, []]);
		expect(game.left).toBe(BANANADRAMA.clockMs + 6000 - 1000);

		// Two bananas: 2 × 12.
		for (const cell of [5, 6]) put(game, cell, 'banana'), game.pick(cell, START + 1000);
		expect(game.pack(START + 1000)).toMatchObject({ points: 24, timeMs: 0 });
		expect(bananaDramaPack(['bunch', 'bunch', 'bunch', 'bunch', 'bunch'])).toBe(600);
	});

	it('bombs and snakes are swiped away; clicked or left alone, a bomb takes time and a snake takes from the crate', () => {
		const game = rigged();
		game.advance(START + 1000);
		put(game, 0, 'bomb');
		put(game, 1, 'snake');
		put(game, 2, 'banana');
		expect(game.swipe(2, START + 1000)).toBeNull();
		expect(game.swipe(0, START + 1000)).toMatchObject({ action: 'swipe', kind: 'bomb' });
		expect(game.swipe(1, START + 1000)).toMatchObject({ action: 'swipe', kind: 'snake' });
		expect(game.left).toBe(BANANADRAMA.clockMs - 1000);

		game.pick(2, START + 1000);
		put(game, 0, 'bomb');
		put(game, 1, 'snake');
		expect(game.pick(1, START + 1000)).toMatchObject({ action: 'bite', took: 'banana' });
		expect(game.crate).toEqual([]);
		expect(game.pick(0, START + 1000)).toMatchObject({ action: 'boom', timeMs: -2000 });
		expect(game.left).toBe(BANANADRAMA.clockMs - 3000);

		put(game, 3, 'bomb', 2000);
		put(game, 4, 'snake', 2000);
		const effects = game.advance(START + 2000);
		expect(effects.map((effect) => effect.action)).toEqual(['boom', 'bite']);
		expect(effects[1].took).toBeUndefined();
		expect(game.left).toBe(BANANADRAMA.clockMs - 2000 - 4000);
	});

	it('the game ends when the clock runs out, or after two minutes', () => {
		// (Only bananas show up: nothing takes time.)
		const game = new BananaDramaGame(() => 0);
		game.advance(START + BANANADRAMA.clockMs - 1);
		expect(game.ended).toBe(false);
		game.advance(START + BANANADRAMA.clockMs);
		expect(game.ended).toBe(true);
		put(game, 0, 'banana');
		expect(game.pick(0, START + BANANADRAMA.clockMs)).toBeNull();

		const long = rigged();
		long.bonusMs = 999_999;
		long.advance(START + BANANADRAMA.longestMs);
		expect(long.ended).toBe(true);
	});

	it('an empty spot does nothing', () => {
		const game = rigged();
		game.advance(START + 100);
		const empty = game.cells.findIndex((cell) => cell === null);
		expect(game.pick(empty, START + 100)).toBeNull();
		expect(game.swipe(empty, START + 100)).toBeNull();
		expect(game.score).toBe(0);
	});
});

