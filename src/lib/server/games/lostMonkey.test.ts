import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import drama from '#lib/games/lostmonkey/drama.json';
import island from '#lib/games/lostmonkey/island.json';
import { BANANADRAMA, BANANADRAMA_BEST, BananaDramaGame, bananaDramaPack, JUNGLEJAM_BEST, jungleJamBeats, type BananaDramaKind } from '#lib/games/lostmonkey/rules.ts';
import { DAILY_COINS, mostScore, LostMonkeyIsland, LostMonkeyIslands, LostMonkeyRefusal, ROCKET_READY, type LostMonkeyScore } from './lostMonkey';
import { CopyWriter, CopyWriterRefusal, CopyWriterTable, CopyWriterTables, type CopyWriterResult } from './copyWriter';

const NOW = 1_000_000_000;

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

	it('scores a game no faster than it could be played, and only a game of a sensible length', async () => {
		const scores: LostMonkeyScore[] = [];
		const islands = new LostMonkeyIslands(store(), (score) => scores.push(score));
		await islands.act(1, 'create', { colour: 0, name: 'Coco' }, NOW);

		await expect(islands.act(1, 'score', { score: 900 }, NOW)).rejects.toMatchObject({ code: 'no_game' });
		await expect(islands.act(1, 'play', { game: 'tetris' }, NOW)).rejects.toMatchObject({ code: 'no_game' });

		// Too short: nothing.
		await islands.act(1, 'play', { game: 'junglejam' }, NOW);
		expect(islands.playing()).toBe(1);
		expect(await islands.act(1, 'score', { score: 5000 }, NOW + 5000)).toMatchObject({ coinsWon: 0, scoreCounted: 0, scoreNote: 'short' });
		expect(islands.playing()).toBe(0);

		// Twenty seconds of Banana Drama's longest 122.5: at most that part of its best score.
		await islands.act(1, 'play', { game: 'bananadrama' }, NOW + 10_000);
		const view = await islands.act(1, 'score', { score: 99_999 }, NOW + 30_000);
		expect(scores).toEqual([{ userId: 1, game: 'bananadrama', score: Math.ceil((BANANADRAMA_BEST * 20_000) / 122_500), won: true }]);
		expect(view).toMatchObject({ coinsWon: 80, scoreNote: 'game' });
		expect(view.scoreCounted).toBe(scores[0].score);
	});

	it('says why a game gave fewer coins than a tenth of its score', async () => {
		const islands = new LostMonkeyIslands(store(), () => {});
		await islands.act(1, 'create', { colour: 0, name: 'Coco' }, NOW);
		const game = async (score: number, at: number) => {
			await islands.act(1, 'play', { game: 'junglejam' }, at);
			return islands.act(1, 'score', { score }, at + 60_000);
		};

		const plain = await game(500, NOW);
		expect(plain).toMatchObject({ coinsWon: 50, scoreCounted: 500 });
		expect(plain.scoreNote).toBeUndefined();
		// 50 + 4 × 80 = 370 of the day's 400: the next game gives the 30 left.
		for (let n = 1; n <= 4; n++) await game(5000, NOW + n * 100_000);
		expect(await game(500, NOW + 500_000)).toMatchObject({ coinsWon: 30, scoreNote: 'daily' });
		expect(await game(500, NOW + 600_000)).toMatchObject({ coinsWon: 0, scoreNote: 'daily', coinsToday: 400 });
	});

	it("each game's best score: a whole Jungle Jam played perfectly counts in full, never more", () => {
		// 138 balls, each 100 points times the streak's multiplier (up to four times).
		expect(jungleJamBeats()).toHaveLength(138);
		expect(JUNGLEJAM_BEST).toBe(49_500);
		expect(mostScore('junglejam', 64_000)).toBe(JUNGLEJAM_BEST);
		expect(mostScore('junglejam', 31_250)).toBe(JUNGLEJAM_BEST / 2);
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

describe('Copy Writer', () => {
	/** Moves the game on until the parrot has shown the row and waits for the answers. */
	const toAnswer = (game: CopyWriter, from: number) => {
		let now = from;
		while (game.phase !== 'answer' && !game.finished && now < from + 120_000) game.tick((now += 100));
		return now;
	};

	it('the row grows a letter a round; a mistake sends the monkey to sleep and the last awake wins', () => {
		const game = new CopyWriter(seeded());
		game.start(2);
		let now = toAnswer(game, NOW);
		expect(game.view().row).toBe('');
		expect(game.rowNow()).toHaveLength(3);

		game.play(0, game.rowNow());
		game.play(1, game.rowNow().toLowerCase());
		expect(() => game.play(0, 'A')).toThrow(CopyWriterRefusal);
		game.tick((now += 1));
		expect(game.phase).toBe('result');
		expect(game.reached).toEqual([3, 3]);

		now = toAnswer(game, now);
		expect(game.rowNow()).toHaveLength(4);
		game.play(0, game.rowNow());
		game.play(1, game.rowNow()[0] === 'A' ? 'B' : 'A');
		game.tick((now += 1));
		expect(game.finished).toBe(true);
		expect(game.winners).toEqual([0]);
	});

	it('the time running out counts as a mistake; when the last ones fall asleep together they share the win', () => {
		const game = new CopyWriter(seeded(3));
		game.start(3);
		const now = toAnswer(game, NOW);
		game.tick(now + game.answerMs() + 1);
		expect(game.finished).toBe(true);
		expect(game.winners).toEqual([0, 1, 2]);
	});

	it('refuses letters that are not on the coins', () => {
		const game = new CopyWriter(seeded());
		game.start(1);
		toAnswer(game, NOW);
		expect(() => game.play(0, 'ABC')).toThrow(CopyWriterRefusal);
		expect(() => game.play(0, '')).toThrow(CopyWriterRefusal);
		expect(() => game.play(0, 'AAAAAAAA')).toThrow(CopyWriterRefusal);
	});

	it('alone, one plays until they fall asleep', () => {
		const game = new CopyWriter(seeded());
		game.start(1);
		let now = NOW;
		for (let round = 0; round < 3; round++) {
			now = toAnswer(game, now);
			game.play(0, game.rowNow());
			game.tick((now += 1));
			expect(game.finished).toBe(false);
		}
		now = toAnswer(game, now);
		game.play(0, 'Z');
		game.tick((now += 1));
		expect(game.finished).toBe(true);
		expect(game.winners).toEqual([0]);
		expect(game.reached).toEqual([5]);
	});
});

describe('Copy Writer tables', () => {
	it('a host plays against robots to the end, and the game is counted once', () => {
		const results: CopyWriterResult[] = [];
		const tables = new CopyWriterTables(seeded(11), (result) => results.push(result));
		const me = { id: 9, name: 'Me', colour: -1 };

		let view = tables.act(me, 'create', { size: 3 }, NOW);
		expect(view.table).toMatchObject({ host: true, size: 3, state: 'waiting' });
		tables.act(me, 'bot', {}, NOW);
		tables.act(me, 'bot', {}, NOW);
		expect(() => tables.act(me, 'bot', {}, NOW)).toThrow(CopyWriterRefusal);
		view = tables.act(me, 'start', {}, NOW);
		expect(view.table?.state).toBe('playing');

		// The player types every row back as soon as it is theirs to type.
		let now = NOW;
		let shown = '';
		while (view.table?.state === 'playing' && now < NOW + 600_000) {
			now += 100;
			view = tables.view(me, now);
			const table = view.table!;
			if (table.phase === 'show' && table.row) shown = table.row;
			const mine = table.players.find((player) => player.you)!;
			if (table.phase === 'answer' && mine.awake && !mine.answered) view = tables.act(me, 'type', { keys: shown }, now);
		}

		expect(view.table?.state).toBe('finished');
		expect(results).toHaveLength(1);
		expect(results[0].players[0].id).toBe(9);
		expect(results[0].players[0].reached).toBeGreaterThanOrEqual(3);
		tables.view(me, now + 100);
		expect(results).toHaveLength(1);
	});

	it('only the host starts; a player who goes away is taken out and the next one hosts', () => {
		const tables = new CopyWriterTables(seeded());
		const host = { id: 1, name: 'Host', colour: -1 };
		const guest = { id: 2, name: 'Guest', colour: -1 };
		const id = tables.act(host, 'create', {}, NOW).table!.id;

		expect(tables.act(guest, 'join', { tableId: id }, NOW).table?.players).toHaveLength(2);
		expect(() => tables.act(guest, 'start', {}, NOW)).toThrow(CopyWriterRefusal);

		// Only the guest keeps asking.
		const view = tables.view(guest, NOW + 25_000);
		expect(view.table?.players.map((player) => player.name)).toEqual(['Guest']);
		expect(view.table?.host).toBe(true);
	});

	it("every monkey at a table has its own colour: the player's own when it is free", () => {
		const tables = new CopyWriterTables(seeded());
		const first = { id: 1, name: 'First', colour: 7 };
		const second = { id: 2, name: 'Second', colour: 7 };
		const id = tables.act(first, 'create', { size: 5 }, NOW).table!.id;
		tables.act(second, 'join', { tableId: id }, NOW);
		tables.act(first, 'bot', {}, NOW);
		const view = tables.act(first, 'bot', {}, NOW);
		const colours = view.table!.players.map((player) => player.colour);
		expect(colours[0]).toBe(7);
		expect(new Set(colours).size).toBe(4);
	});

	it('somebody leaving in the middle of a game falls asleep, and the other wins', () => {
		const results: CopyWriterResult[] = [];
		const table = new CopyWriterTable(1, 2, seeded());
		table.join(1, 'A', -1, NOW);
		table.join(2, 'B', -1, NOW);
		table.start(1, NOW);
		table.leave(2, NOW + 10);
		// The game is over: the other sees the results, and the one who left is gone when the next one starts.
		expect(table.state).toBe('finished');
		expect(table.show(1).winners).toEqual([1]);
		expect(table.summary().players).toBe(1);
		const result = table.takeRecord();
		if (result) results.push(result);
		expect(results[0].players).toEqual([
			{ id: 1, won: true, reached: 0 },
			{ id: 2, won: false, reached: 0 }
		]);
	});
});

describe('the island sheets', () => {
	it.each([
		['island.json', 'lm-island.png', island],
		['drama.json', 'lm-drama.png', drama]
	])("%s belongs to this %s: its version is the picture's sha1, and every frame lies inside it", (_, picture, atlas) => {
		const png = readFileSync(`static/assets/games/lostmonkey/${picture}`);
		expect(createHash('sha1').update(png).digest('hex').startsWith(atlas.version)).toBe(true);
		expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([atlas.width, atlas.height]);
		for (const [x, y, w, h] of Object.values(atlas.frames) as number[][]) expect(x >= 0 && y >= 0 && x + w <= atlas.width && y + h <= atlas.height).toBe(true);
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

