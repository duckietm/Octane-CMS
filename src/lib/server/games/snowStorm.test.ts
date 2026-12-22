import { describe, expect, it } from 'vitest';
import { SNOW, SNOW_ARENA_NAMES, readSnowRules, snowArena, snowDirection, snowFlight, snowGoal, snowHeight, snowIndex, snowPath, snowPickSpots, snowToTile, snowWalkable, type SnowAction, type SnowTile, type SnowView } from '#lib/games/snowStorm.ts';
import { SnowRefusal, SnowTables, type SnowLine } from './snowStorm';

const ANN = { id: 1, name: 'Ann', look: 'hd-1' };
const BOB = { id: 2, name: 'Bob', look: 'hd-2' };
const CAT = { id: 3, name: 'Cat', look: 'hd-3' };
const DAN = { id: 4, name: 'Dan', look: 'hd-4' };

/** Chance that is the same every time. */
const dice = (seed = 7) => () => {
	seed = (seed * 16807) % 2147483647;
	return (seed - 1) / 2147483646;
};

const setup = (random = dice()) => {
	const results: SnowLine[][] = [];
	const tables = new SnowTables(random, (players) => results.push(players));
	let now = 1_700_000_000_000;
	const act = (who: typeof ANN, action: SnowAction, input: Record<string, unknown> = {}): SnowView => tables.act(who, action, input, now);
	const view = (who = ANN) => tables.view(who, now);
	const wait = (ms: number, ...who: (typeof ANN)[]) => {
		for (const end = now + ms; now < end; ) {
			now = Math.min(end, now + 100);
			for (const each of who.length ? who : [ANN]) tables.view(each, now);
		}
	};
	const refused = (run: () => unknown): string => {
		try {
			run();
		} catch (cause) {
			if (cause instanceof SnowRefusal) return cause.code;
			throw cause;
		}
		return '';
	};
	/** The match itself, to put somebody somewhere. */
	const inside = (who = ANN) => (tables as any).find(who.id);
	const put = (who: { id: number }, [x, y]: SnowTile) => Object.assign(inside().player(who.id), { x: x * SNOW.tile, y: y * SNOW.tile, path: [] });
	/** A match of two that has begun. */
	const duel = (rules = { minutes: 2, arena: 'arctic' }) => {
		act(ANN, 'create', { rules });
		act(BOB, 'join', { gameId: view().game!.id });
		act(ANN, 'start');
		wait(SNOW.countdownMs + 100, ANN, BOB);
	};
	const of = (who: { id: number }) => view().game!.players.find((player) => player.id === who.id)!;
	return { tables, results, act, view, wait, refused, put, duel, of, inside, time: () => now };
};

/** A row of open snow in the arena, long enough to throw along. */
const lane = (length: number): SnowTile => {
	const arena = snowArena('arctic');
	const near = (x: number, y: number) => arena.things.some(([, tx, ty]) => Math.abs(tx - x) < 3 && Math.abs(ty - y) < 3);
	for (let y = 3; y < 47; y++) for (let x = 3; x < 47 - length; x++) if (Array.from({ length: length + 1 }, (_, step) => snowWalkable(arena, x + step, y) && !near(x + step, y)).every(Boolean)) return [x, y];
	throw new Error('no lane');
};

describe('the arenas of SnowStorm', () => {
	it('hang together, and every machine and pile can be reached', () => {
		for (const name of SNOW_ARENA_NAMES) {
			const arena = snowArena(name);
			const tiles: SnowTile[] = [];
			arena.walk.forEach((free, at) => free && tiles.push([at % arena.size, Math.floor(at / arena.size)]));
			expect(tiles.length).toBeGreaterThan(800);
			for (let index = 0; index < tiles.length; index += 97) expect(snowPath(arena, tiles[0], tiles[index]), `${name} ${tiles[index]}`).not.toBeNull();
			for (const source of [...arena.machines, ...arena.piles]) expect(snowPickSpots(arena, source).length, `${name} ${source}`).toBeGreaterThan(0);
			for (const [, x, y] of arena.things) expect(snowWalkable(arena, x, y)).toBe(false);
		}
		expect(snowArena('arctic').machines).toHaveLength(1);
		expect(snowArena('dragon').piles).toHaveLength(20);
	});

	it('let nobody walk on the ice of Arctic Island: only its four bridges lead to the machine', () => {
		const arena = snowArena('arctic');
		const bridges: SnowTile[] = [[25, 20], [21, 26], [21, 27], [31, 24], [31, 25], [28, 30]];
		for (const [x, y] of bridges) expect(snowWalkable(arena, x, y), `${x}, ${y}`).toBe(true);
		for (const [x, y] of [[21, 19], [22, 31], [30, 31], [33, 22], [23, 24], [27, 30], [32, 28]]) expect(snowWalkable(arena, x, y), `${x}, ${y}`).toBe(false);
		const [, mx, my] = arena.machines[0];
		const spot: SnowTile = [mx, my + 1];
		const shut = new Set(bridges.map(([x, y]) => snowIndex(x, y)));
		for (const from of [[25, 15], [16, 26], [36, 24], [28, 35]] as SnowTile[]) {
			expect(snowPath(arena, from, spot)).not.toBeNull();
			expect(snowPath(arena, from, spot, shut)).toBeNull();
		}
	});

	it('are walked by the shortest way, around what stands there; a machine is walked up to', () => {
		const arena = snowArena('arctic');
		const [x, y] = lane(8);
		expect(snowPath(arena, [x, y], [x + 8, y])).toHaveLength(8);
		const around = snowPath(arena, [x, y], [x + 8, y], new Set([snowIndex(x + 4, y)]))!;
		expect(around).toHaveLength(8);
		expect(around).not.toContainEqual([x + 4, y]);
		const [, mx, my] = arena.machines[0];
		expect(snowGoal(arena, mx + 2, my, [x, y])).toEqual([mx, my + 1]);
		expect(snowGoal(arena, -4, 2, [x, y])).toBeNull();
	});

	it('only takes rules it knows', () => {
		expect(readSnowRules({ minutes: 999, arena: '__proto__' })).toEqual({ minutes: 3, arena: 'arctic' });
		expect(readSnowRules({ minutes: 5, arena: 'fight' })).toEqual({ minutes: 5, arena: 'fight' });
		expect(readSnowRules('x')).toEqual({ minutes: 3, arena: 'arctic' });
	});
});

describe('how a snowball flies', () => {
	it('comes down where it was thrown, in a curve; straight it stays low', () => {
		for (const how of ['short', 'long'] as const) {
			const flight = snowFlight(0, 0, 50_000, 0, how);
			expect(flight.vx * flight.life).toBeCloseTo(50_000);
			expect(snowHeight(flight, Math.floor(flight.life / 2))).toBeGreaterThan(5000);
			expect(snowHeight(flight, flight.life + 3)).toBeLessThan(3000);
		}
		const quick = snowFlight(0, 0, 0, 90_000, 'quick');
		expect(quick).toMatchObject({ vx: 0, vy: 2000, life: 10 });
		expect(Math.max(...Array.from({ length: 15 }, (_, steps) => snowHeight(quick, steps)))).toBe(3000);
	});

	it('knows the eight ways, and takes the throw that gets there', () => {
		expect([[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]].map(([dx, dy]) => snowDirection(dx, dy))).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
		expect([40_000, 55_000, 90_000].map((far) => snowFlight(0, 0, far, 0, 'auto').kind)).toEqual(['quick', 'short', 'long']);
	});
});

describe('a match of SnowStorm', () => {
	it('walks in 6 steps a tile, and gives nobody a tile that is taken', () => {
		const { act, wait, duel, put, of } = setup();
		duel();
		const [x, y] = lane(8);
		put(BOB, [x + 8, y]);
		put(ANN, [x, y]);
		act(ANN, 'walk', { x: x + 4, y });
		wait(600, ANN, BOB);
		expect(snowToTile(of(ANN).x)).toBe(x + 2);
		wait(700, ANN, BOB);
		expect(of(ANN)).toMatchObject({ x: (x + 4) * SNOW.tile, path: [], direction: 2 });
		// Somebody steps in the way: around them.
		act(ANN, 'walk', { x: x + 7, y });
		put(BOB, [x + 6, y]);
		wait(1500, ANN, BOB);
		expect(of(ANN)).toMatchObject({ x: (x + 7) * SNOW.tile, y: y * SNOW.tile });
	});

	it('counts a hit, and more for who lies in the snow; who gets up is safe for a moment', () => {
		const { act, wait, duel, put, of, view, inside } = setup();
		duel();
		const [x, y] = lane(6);
		put(ANN, [x, y]);
		put(BOB, [x + 5, y]);
		for (let hit = 1; hit <= 4; hit++) {
			act(ANN, 'throw', { target: BOB.id });
			wait(700, ANN, BOB);
			expect(of(BOB).health).toBe(SNOW.health - hit);
		}
		act(ANN, 'throw', { x: x + 5, y });
		wait(700, ANN, BOB);
		expect(of(BOB)).toMatchObject({ health: 0, doing: 'stunned' });
		expect(of(ANN)).toMatchObject({ points: 10, hits: 5, stuns: 1, balls: 0 });
		expect(view().game!.points).toEqual([10, 0]);
		wait(SNOW.stunSteps * SNOW.stepMs, ANN, BOB);
		expect(of(BOB)).toMatchObject({ health: SNOW.health, doing: 'safe' });
		inside().player(ANN.id).balls = 1;
		act(ANN, 'throw', { target: BOB.id });
		wait(900, ANN, BOB);
		expect(of(BOB).health).toBe(SNOW.health);
	});

	it('throws no more than one has, nor quicker than one can, and does not hurt the own team', () => {
		const { act, wait, refused, put, of, view } = setup();
		act(ANN, 'create');
		for (const who of [BOB, CAT, DAN]) act(who, 'join', { gameId: view().game!.id });
		act(ANN, 'start');
		wait(SNOW.countdownMs + 100, ANN, BOB, CAT, DAN);
		expect(of(ANN).team).toBe(of(CAT).team);
		const [x, y] = lane(6);
		put(ANN, [x, y]);
		put(CAT, [x + 3, y]);
		put(BOB, [x + 6, y]);
		act(ANN, 'throw', { target: CAT.id, x: x + 6, y });
		expect(refused(() => act(ANN, 'throw', { x: x + 6, y }))).toBe('not_now');
		wait(1500, ANN, BOB, CAT, DAN);
		// The team mate in between has stopped it.
		expect([of(CAT).health, of(BOB).health]).toEqual([SNOW.health, SNOW.health]);
		for (let ball = 0; ball < 4; ball++) {
			act(ANN, 'throw', { x: x + 6, y });
			wait(400, ANN, BOB, CAT, DAN);
		}
		expect(refused(() => act(ANN, 'throw', { x: x + 6, y }))).toBe('no_ball');
		for (const wrong of [{}, { x: NaN, y: 1 }, { x: '3', y: 4 }, { target: ANN.id }, { target: 99 }]) expect(refused(() => act(ANN, 'throw', wrong))).not.toBe('');
	});

	it('makes a snowball in a second, and none for who walks away', () => {
		const { act, wait, duel, put, of, refused, inside } = setup();
		duel();
		const [x, y] = lane(6);
		put(ANN, [x, y]);
		expect(refused(() => act(ANN, 'make'))).toBe('not_now');
		inside().player(ANN.id).balls = 0;
		act(ANN, 'make');
		expect(refused(() => act(ANN, 'throw', { x: x + 4, y }))).toBe('not_now');
		wait(1100, ANN, BOB);
		expect(of(ANN).balls).toBe(1);
		act(ANN, 'make');
		wait(500, ANN, BOB);
		act(ANN, 'walk', { x: x + 2, y });
		wait(1500, ANN, BOB);
		expect(of(ANN)).toMatchObject({ balls: 1, doing: 'normal' });
	});

	it('gives snowballs at the machine and at a pile, one a second, until they are gone', () => {
		const { wait, duel, put, of, view, inside } = setup();
		duel();
		const [, x, y] = snowArena('arctic').machines[0];
		wait(16_000, ANN, BOB);
		expect(view().game!.machines[0]).toBeGreaterThanOrEqual(3);
		put(ANN, [x, y + 1]);
		inside().player(ANN.id).balls = 0;
		wait(2200, ANN, BOB);
		expect(of(ANN).balls).toBe(3);

		const dragon = setup();
		dragon.duel({ minutes: 2, arena: 'dragon' });
		const pile = snowArena('dragon').piles[0];
		dragon.put(ANN, snowPickSpots(snowArena('dragon'), pile)[0]);
		for (let turn = 0; turn < 4; turn++) {
			dragon.inside().player(ANN.id).balls = 0;
			dragon.wait(5500, ANN, BOB);
		}
		expect(dragon.view().game!.piles[0]).toBe(0);
	});

	it('stops a snowball at a tree three times, then it is bare', () => {
		const { act, wait, duel, put, view, inside } = setup();
		duel();
		const arena = snowArena('arctic');
		const index = arena.trees.findIndex(([, tx, ty]) => [1, 2, 3].every((step) => snowWalkable(arena, tx - step, ty)));
		const [, x, y] = arena.trees[index];
		put(ANN, [x - 3, y]);
		for (let turn = 0; turn < 4; turn++) {
			inside().player(ANN.id).balls = 5;
			act(ANN, 'throw', { x: x + 4, y, how: 'quick' });
			wait(1000, ANN, BOB);
		}
		expect(view().game!.trees[index]).toBe(SNOW.treeHits);
	});

	it('is played by robots, by the same rules, to the end', () => {
		for (const arena of SNOW_ARENA_NAMES) {
			const { act, wait, view, results, inside } = setup(dice(11));
			act(ANN, 'robot', { perTeam: 5, rules: { minutes: 2, arena } });
			expect(view().game!.players).toHaveLength(10);
			for (let second = 0; second < 126; second++) {
				if (second > 5 && second < 124) {
					const { x: ux, y: uy } = view().game!.players[0];
					const [x, y] = [snowToTile(ux) + (second % 2 ? 1 : -1), snowToTile(uy)];
					try {
						if (second % 10 === 9) act(ANN, 'throw', { x: 25, y: 5 });
						else act(ANN, 'walk', { x, y });
					} catch {
						// In the snow just then.
					}
				}
				wait(1000);
				const { players, state } = view().game!;
				if (state !== 'playing') continue;
				const tiles = players.map((player) => snowIndex(snowToTile(player.x), snowToTile(player.y)));
				expect(tiles.every((tile) => snowArena(arena).walk[tile] === 1)).toBe(true);
				expect((inside().players as typeof players).every((player) => player.balls >= 0 && player.balls <= SNOW.maxBalls)).toBe(true);
			}
			const { state, points, players } = view().game!;
			expect(state).toBe('finished');
			expect(points[0], arena).toBeGreaterThan(15);
			expect(points[1], arena).toBeGreaterThan(15);
			expect(points[0]).toBe(players.filter((player) => player.team === 0).reduce((sum, player) => sum + player.points, 0));
			expect(results).toHaveLength(1);
			expect(results[0].map((line) => line.id)).toEqual([ANN.id]);
		}
	});
});

describe('who runs a match of SnowStorm', () => {
	it('is the host only, before it starts; the teams hold five', () => {
		const { act, refused, view } = setup();
		act(ANN, 'create');
		const { id } = view().game!;
		act(BOB, 'join', { gameId: id });
		for (const action of ['start', 'bot', 'bot-remove', 'rules'] as const) expect(refused(() => act(BOB, action))).toBe('not_host');
		for (let count = 0; count < 8; count++) act(ANN, 'bot');
		expect(refused(() => act(ANN, 'bot'))).toBe('table_full');
		expect(refused(() => act(CAT, 'join', { gameId: id }))).toBe('table_full');
		expect(refused(() => act(BOB, 'team', { team: 0 }))).toBe('team_full');
		expect(refused(() => act(BOB, 'team', { team: 7 }))).toBe('team_full');
		act(ANN, 'start');
		expect(refused(() => act(ANN, 'rules', { rules: { arena: 'fight' } }))).toBe('already_started');
		expect(refused(() => act(CAT, 'join', { gameId: id }))).toBe('already_started');
	});

	it('needs both teams', () => {
		const { act, refused } = setup();
		act(ANN, 'create');
		expect(refused(() => act(ANN, 'start'))).toBe('not_enough_players');
	});
});

describe('the scores of SnowStorm', () => {
	/** Plays a match in which both walk about and throw, and Ann hits once. */
	const play = (game: ReturnType<typeof setup>, busy = [ANN, BOB], throwing = busy) => {
		const [x, y] = lane(6);
		game.put(ANN, [x, y]);
		game.put(BOB, [x + 5, y]);
		if (busy.includes(ANN)) game.act(ANN, 'throw', { target: BOB.id });
		for (let turn = 0; turn < 24; turn++) {
			for (const who of busy) game.act(who, 'walk', { x: x + (who === ANN ? 0 : 4) + (turn % 2), y });
			game.wait(4000, ANN, BOB);
			// Into the snow, each away from the other.
			if (turn % 7 === 5) for (const who of throwing) game.act(who, 'throw', { x: who === ANN ? x - 8 : x + 13, y });
			game.wait(1000, ANN, BOB);
		}
		game.wait(2000, ANN, BOB);
	};

	it('count a match once, with the winner and their own points', () => {
		const game = setup();
		game.duel();
		play(game);
		expect(game.view().game).toMatchObject({ state: 'finished', winner: 0 });
		expect(game.results).toEqual([
			[
				{ id: ANN.id, won: true, points: 1, stuns: 0 },
				{ id: BOB.id, won: false, points: 0, stuns: 0 }
			]
		]);
	});

	it('do not count for who stands still, nor against who does', () => {
		const game = setup();
		game.duel();
		play(game, [ANN]);
		expect(game.view().game!.state).toBe('finished');
		expect(game.results).toEqual([]);
	});

	it('do not count for who only walks about, nor against who does', () => {
		const game = setup();
		game.duel();
		play(game, [ANN, BOB], [ANN]);
		expect(game.view().game!.state).toBe('finished');
		expect(game.results).toEqual([]);
	});

	it('give no win when the others leave at once, and a loss (without achievements) to who leaves in the middle', () => {
		const game = setup();
		game.duel();
		const [x, y] = lane(6);
		for (let turn = 0; turn < 4; turn++) {
			for (const who of [ANN, BOB]) game.act(who, 'walk', { x: x + (who === ANN ? 0 : 4) + (turn % 2), y });
			game.wait(4000, ANN, BOB);
		}
		game.act(BOB, 'leave');
		expect(game.view().game!.state).toBe('finished');
		expect(game.results).toEqual([[{ id: BOB.id, won: false, points: 0 }]]);
	});

	it('count only a few wins a day against the same player', () => {
		const game = setup();
		game.duel();
		for (let match = 0; match < 7; match++) {
			play(game);
			game.act(ANN, 'start');
			game.wait(SNOW.countdownMs + 100, ANN, BOB);
		}
		expect(game.results.flat().filter((line) => line.won)).toHaveLength(5);
	});

	it('count no more against the same player with a robot beside them', () => {
		const game = setup();
		game.duel();
		play(game);
		// A robot for each team, which does nothing here.
		game.act(ANN, 'bot');
		game.act(ANN, 'bot');
		game.inside().think = () => undefined;
		for (let match = 0; match < 7; match++) {
			game.act(ANN, 'start');
			game.wait(SNOW.countdownMs + 100, ANN, BOB);
			play(game);
			expect(game.view().game!.state).toBe('finished');
		}
		expect(game.results.flat().filter((line) => line.won)).toHaveLength(5);
	});

	it('give points for only so many matches a day against the same player, who loses in turns or draws', () => {
		const game = setup();
		game.duel();
		for (let match = 0; match < 12; match++) {
			if (match) {
				game.act(ANN, 'start');
				game.wait(SNOW.countdownMs + 100, ANN, BOB);
			}
			// Points for both, and a draw.
			game.inside().points[1] = 1;
			game.inside().player(BOB.id).points = 1;
			play(game);
			expect(game.view().game!.winner).toBe(-1);
		}
		const lines = game.results.flat().filter((line) => line.id === ANN.id);
		expect(lines).toHaveLength(12);
		expect(lines.filter((line) => line.points > 0)).toHaveLength(10);
		expect(lines.at(-1)).toEqual({ id: ANN.id, won: false, points: 0 });
	});
});

describe('SnowStorm against scripts', () => {
	it('does not tell where another is going, nor how many snowballs they hold', () => {
		const game = setup();
		game.duel();
		const [x, y] = lane(8);
		game.put(BOB, [x, y]);
		game.act(BOB, 'walk', { x: x + 8, y });
		expect(game.of(BOB)).toMatchObject({ balls: 0 });
		expect(game.of(BOB).path.length).toBeLessThanOrEqual(4);
		const own = game.view(BOB).game!.players.find((player) => player.id === BOB.id)!;
		expect(own.balls).toBe(SNOW.maxBalls);
		expect(own.path.length).toBeGreaterThan(4);
	});

	it('takes any nonsense without breaking: never quicker than one walks, never on the ice, no more snowballs than made', () => {
		const random = dice(99);
		const game = setup(dice(3));
		game.act(ANN, 'robot', { perTeam: 2, rules: { minutes: 2, arena: 'arctic' } });
		game.wait(SNOW.countdownMs + 100);
		const junk = [NaN, Infinity, -1, 1e300, -0, 25.5, '25', null, undefined, {}, [], true, '__proto__', 24, 26, 49, 50];
		const any = () => junk[Math.floor(random() * junk.length)];
		const actions: SnowAction[] = ['walk', 'throw', 'make', 'team', 'rules', 'bot', 'bot-remove', 'start', 'join'];
		const arena = snowArena('arctic');
		let before = game.of(ANN);
		let thrown = 0;
		for (let turn = 0; turn < 1500; turn++) {
			for (let more = 0; more < 5; more++) game.refused(() => game.act(ANN, actions[Math.floor(random() * actions.length)], { x: any(), y: any(), target: any(), how: any(), team: any(), rules: any(), gameId: any() }));
			game.wait(50);
			const me = game.of(ANN);
			expect(Math.max(Math.abs(me.x - before.x), Math.abs(me.y - before.y))).toBeLessThanOrEqual(SNOW.stride);
			expect(snowWalkable(arena, snowToTile(me.x), snowToTile(me.y))).toBe(true);
			expect(me.balls).toBeGreaterThanOrEqual(0);
			expect(me.balls).toBeLessThanOrEqual(SNOW.maxBalls);
			if (me.thrownAt !== before.thrownAt) thrown++;
			before = me;
		}
		expect(game.view().game!.players).toHaveLength(4);
		// 75 seconds: the five at the start, one a second made at most, one a second from the machine.
		expect(thrown).toBeLessThanOrEqual(5 + 75 * 2);
	});
});
