import { describe, expect, it } from 'vitest';
import { AIR, SPLATARENA, SPLATARENA_ARENAS, SPLATARENA_ARENA_NAMES, STAIRS, arenaHeight, arenaSize, blankBoard, boardPoints, facingOf, makeTile, readSplatArenaRules, tileLevel, tileOwner, type SplatArenaName } from '#lib/games/splatArena.ts';
import { GARDEN_HEDGES, GARDEN_SCENERY } from '#lib/games/splatArenaGarden.ts';
import { SplatArenaMatch, SplatArenaRefusal, SplatArenaTables, type SplatArenaResult } from './splatArena';

const T0 = 1_000_000;
const ANN = { id: 1, name: 'Ann', look: 'hd-1' };
const BOB = { id: 2, name: 'Bob', look: 'hd-2' };
/** No luck: every random number is the middle. */
const still = () => 0.5;
/** A small arena for the tests, with open air at (2, 2) and in the middle; the game's own do not have it. */
const SMALL = 'small' as SplatArenaName;
SPLATARENA_ARENAS[SMALL] = {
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
};
const at = (x: number, y: number) => y * arenaSize(SMALL).width + x;

/** Moves a match on to `to` a second at a time, as the browsers' questions do. */
const run = (match: SplatArenaMatch, from: number, to: number) => {
	for (let time = from; time < to; time += 1000) match.advance(time);
	match.advance(to);
};

const sizes = (match: SplatArenaMatch) => Array.from({ length: match.rules.teams }, (_, team) => match.players.filter((player) => player.team === team).length);

const refused = (run: () => unknown): string => {
	try {
		run();
	} catch (error) {
		if (error instanceof SplatArenaRefusal) return error.code;
		throw error;
	}
	return '';
};

/** Ann and Bob on the small arena, the countdown over: both on their first tiles, the first bounce under way. */
const arena = (minutes = 1) => {
	const match = new SplatArenaMatch(1, { minutes, arena: SMALL, teams: 2 }, still);
	match.join(ANN.id, ANN.name, ANN.look, T0);
	match.join(BOB.id, BOB.name, BOB.look, T0);
	match.start(ANN.id, T0);
	const now = T0 + SPLATARENA.countdownMs + SPLATARENA.stepMs;
	match.advance(now);
	return { match, now, ann: match.player(ANN.id)!, bob: match.player(BOB.id)! };
};

describe('Splat Arena rules', () => {
	it('keeps the rules within bounds', () => {
		expect(readSplatArenaRules({ minutes: 9, arena: 'moon' })).toEqual({ minutes: 3, arena: 'classic', teams: 2 });
		expect(readSplatArenaRules({ minutes: 0.4, arena: 'castle', teams: 2 })).toEqual({ minutes: 1, arena: 'castle', teams: 2 });
		expect(readSplatArenaRules(null, { minutes: 2, arena: 'garden', teams: 2 })).toEqual({ minutes: 2, arena: 'garden', teams: 2 });
		// An arena the game no longer has.
		expect(readSplatArenaRules({ minutes: 2, arena: 'park' })).toEqual({ minutes: 2, arena: 'classic', teams: 2 });
	});

	it('every row of an arena is as long, with its four starts on tiles', () => {
		for (const [name, { rows, starts }] of Object.entries(SPLATARENA_ARENAS)) {
			for (const row of rows) expect(row, name).toHaveLength(rows[0].length);
			expect(starts, name).toHaveLength(SPLATARENA.maxTeams);
			for (const [x, y] of starts) expect(rows[y][x], `${name} ${x},${y}`).toMatch(/[#0-9]/);
		}
	});

	it('every arena hangs together, never more than one step up or down', () => {
		for (const name of SPLATARENA_ARENA_NAMES) {
			const { rows, starts } = SPLATARENA_ARENAS[name];
			const open = (x: number, y: number) => (rows[y]?.[x] ?? '.') !== '.';
			const seen = new Set([starts[0].join()]);
			const queue = [starts[0]];
			for (const [x, y] of queue) {
				for (const [nx, ny] of [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => [x + dx, y + dy] as [number, number]))) {
					if (!open(nx, ny)) continue;
					expect(Math.abs(arenaHeight(name, x, y) - arenaHeight(name, nx, ny)), `${name} ${x},${y} to ${nx},${ny}`).toBeLessThanOrEqual(1);
					if (!seen.has(`${nx},${ny}`)) {
						seen.add(`${nx},${ny}`);
						queue.push([nx, ny]);
					}
				}
			}
			expect(seen.size, name).toBe(blankBoard(name).filter((tile) => tile !== AIR).length);
		}
	});

	it('counts a tile 1 point and a locked one 3', () => {
		const board = blankBoard(SMALL);
		board[at(0, 0)] = makeTile(0, 1);
		board[at(1, 0)] = makeTile(0, 3);
		board[at(2, 0)] = makeTile(1, 2);
		expect(tileOwner(board[at(1, 0)])).toBe(0);
		expect(tileLevel(board[at(1, 0)])).toBe(3);
		expect(tileOwner(board[at(2, 2)])).toBe(-1);
		expect(boardPoints(board)).toEqual([4, 1, 0, 0]);
	});

	it('faces the way the avatar imager numbers it', () => {
		expect(facingOf(1, 0)).toBe(2);
		expect(facingOf(0, 1)).toBe(4);
		expect(facingOf(-1, -1)).toBe(7);
		expect(facingOf(0, 0, 5)).toBe(5);
	});
});

describe('Splat Arena', () => {
	it('starts with two players after a countdown', () => {
		const match = new SplatArenaMatch(1, { minutes: 1, arena: SMALL, teams: 2 }, still);
		match.join(ANN.id, ANN.name, ANN.look, T0);
		expect(refused(() => match.start(ANN.id, T0))).toBe('not_enough_players');
		match.join(BOB.id, BOB.name, BOB.look, T0);
		expect(refused(() => match.start(BOB.id, T0))).toBe('not_host');
		match.start(ANN.id, T0);
		expect(match.state).toBe('countdown');
		expect(refused(() => match.move(ANN.id, 1, 0))).toBe('not_started');
		match.advance(T0 + SPLATARENA.countdownMs + SPLATARENA.stepMs);
		expect(match.state).toBe('playing');
		const [ax, ay] = SPLATARENA_ARENAS[SMALL].starts[0];
		expect(match.player(ANN.id)).toMatchObject({ toX: ax, toY: ay });
	});

	it('takes twelve players at most, spread evenly over the teams', () => {
		const match = new SplatArenaMatch(1, { minutes: 1, arena: SMALL, teams: 2 }, still);
		match.join(ANN.id, ANN.name, ANN.look, T0);
		for (let count = 0; count < 11; count++) match.addBot(ANN.id, T0);
		expect(refused(() => match.join(BOB.id, BOB.name, BOB.look, T0))).toBe('table_full');
		expect(sizes(match)).toEqual([6, 6]);
		expect(new Set(match.players.map((player) => player.name)).size).toBe(12);
		// Three teams of four, four of three, and back: nobody without a team.
		match.setRules(ANN.id, { minutes: 1, arena: SMALL, teams: 3 });
		expect(sizes(match)).toEqual([4, 4, 4]);
		match.setRules(ANN.id, { minutes: 1, arena: SMALL, teams: 4 });
		expect(sizes(match)).toEqual([3, 3, 3, 3]);
		match.setRules(ANN.id, { minutes: 1, arena: SMALL, teams: 2 });
		expect(sizes(match)).toEqual([6, 6]);
	});

	it('lets a player pick a team that has a place, and needs two teams to start', () => {
		const match = new SplatArenaMatch(1, { minutes: 1, arena: SMALL, teams: 4 }, still);
		match.join(ANN.id, ANN.name, ANN.look, T0);
		match.join(BOB.id, BOB.name, BOB.look, T0);
		expect(match.players.map((player) => player.team)).toEqual([0, 1]);
		match.setTeam(BOB.id, 0);
		expect(refused(() => match.start(ANN.id, T0))).toBe('not_enough_players');
		expect(refused(() => match.setTeam(BOB.id, 4))).toBe('team_full');
		match.setTeam(BOB.id, 3);
		// Eight robots: three teams of three and one of one or more.
		for (let count = 0; count < 8; count++) match.addBot(ANN.id, T0);
		const full = sizes(match).indexOf(3);
		const other = match.players.find((player) => player.team !== full && !player.bot)!;
		expect(refused(() => match.setTeam(other.userId, full))).toBe('team_full');
		match.start(ANN.id, T0);
		expect(refused(() => match.setTeam(BOB.id, 2))).toBe('already_started');
	});

	it('starts twelve players on tiles of their own, on every arena with every number of teams', () => {
		for (const arena of SPLATARENA_ARENA_NAMES) {
			for (const teams of [2, 3, 4]) {
				const match = new SplatArenaMatch(1, { minutes: 1, arena, teams }, still);
				match.join(ANN.id, ANN.name, ANN.look, T0);
				for (let count = 0; count < 11; count++) match.addBot(ANN.id, T0);
				match.start(ANN.id, T0);
				expect(new Set(match.players.map((player) => `${player.toX},${player.toY}`)).size, `${arena} ${teams}`).toBe(12);
				for (const player of match.players) {
					expect(match.board[player.toY * arenaSize(arena).width + player.toX], arena).toBe(0);
					const [x, y] = SPLATARENA_ARENAS[arena].starts[player.team];
					expect(Math.max(Math.abs(player.toX - x), Math.abs(player.toY - y)), arena).toBeLessThanOrEqual(5);
				}
			}
		}
	});

	it('a team paints together: its tiles deepen for all, its power-ups spare its own', () => {
		const { match, now, ann, bob } = arena();
		bob.team = ann.team;
		Object.assign(bob, { fromX: 1, fromY: 0, toX: 1, toY: 0 });
		match.board[at(1, 0)] = makeTile(ann.team, 2);
		match.advance(now + SPLATARENA.hopMs + 60);
		expect(match.board[at(1, 0)]).toBe(makeTile(ann.team, 3));
		ann.power = 'freeze';
		match.use(ANN.id, now + SPLATARENA.hopMs + 60);
		expect(bob.frozenUntil).toBe(0);
	});


	it('paints a tile deeper with every landing on the spot, and locks it at the third', () => {
		const { match, now } = arena();
		match.advance(now + SPLATARENA.hopMs * 3 + 100);
		expect(match.board[at(0, 0)]).toBe(makeTile(0, 3));
		expect(match.log.some((event) => event.type === 'lock' && event.userId === ANN.id && event.a === at(0, 0))).toBe(true);
		// Locked: nobody paints it any more.
		expect(boardPoints(match.board)[0]).toBe(SPLATARENA.lockedPoints);
	});

	it('bounces the way it is sent, a tile a bounce, and paints the way', () => {
		const { match, now, ann } = arena();
		match.move(ANN.id, 1, 0);
		match.advance(now + SPLATARENA.hopMs * 4 + 60);
		expect(ann.toX).toBeGreaterThanOrEqual(3);
		expect(ann.toY).toBe(0);
		expect(tileOwner(match.board[at(1, 0)])).toBe(0);
		expect(tileOwner(match.board[at(2, 0)])).toBe(0);
		expect(ann.facing).toBe(2);
	});

	it('goes to a tile it is sent to, and stays there', () => {
		const { match, now, ann } = arena();
		match.goto(ANN.id, 3, 2);
		match.advance(now + SPLATARENA.hopMs * 8);
		expect([ann.toX, ann.toY]).toEqual([3, 2]);
		expect(ann.target).toBeNull();
	});

	it('never bounces into the open air or off the arena', () => {
		const { match, now, ann } = arena();
		// (2, 2) is open air on the small arena: going down-right from (0, 0) slides around it.
		match.move(ANN.id, -1, -1);
		match.advance(now + SPLATARENA.hopMs * 3);
		expect([ann.toX, ann.toY]).toEqual([0, 0]);
		match.goto(ANN.id, 2, 2);
		match.advance(now + SPLATARENA.hopMs * 10);
		expect(match.walkable(ann.toX, ann.toY)).toBe(true);
	});

	it('paints over another player`s tile that is not locked, unless it is shielded', () => {
		const { match, now, ann, bob } = arena();
		match.board[at(1, 0)] = makeTile(bob.team, 2);
		match.board[at(2, 0)] = makeTile(bob.team, 3);
		match.board[at(3, 0)] = makeTile(bob.team, 1);
		match.move(ANN.id, 1, 0);
		match.advance(now + SPLATARENA.hopMs * 2 + 60);
		expect(match.board[at(1, 0)]).toBe(makeTile(ann.team, 1));
		// Bob shields his tiles: (3, 0) stays his.
		bob.shieldUntil = now + 60_000;
		match.advance(now + SPLATARENA.hopMs * 5);
		expect(match.board[at(2, 0)]).toBe(makeTile(bob.team, 3));
		expect(match.board[at(3, 0)]).toBe(makeTile(bob.team, 1));
	});

	it('takes a power-up it lands on, and a paint bomb paints all round', () => {
		const { match, now, ann } = arena();
		match.powers = [{ x: 1, y: 1, kind: 'bomb' }];
		match.goto(ANN.id, 1, 1);
		match.advance(now + SPLATARENA.hopMs * 2 + 60);
		expect(ann.power).toBe('bomb');
		expect(match.powers).toHaveLength(0);
		match.use(ANN.id, now + SPLATARENA.hopMs * 2 + 60);
		expect(ann.power).toBeNull();
		for (const [x, y] of [
			[0, 0],
			[2, 0],
			[0, 2],
			[1, 2]
		])
			expect(tileOwner(match.board[at(x, y)]), `${x},${y}`).toBe(ann.team);
		expect(refused(() => match.use(ANN.id, now + SPLATARENA.hopMs * 3))).toBe('no_power');
	});

	it('freezes the players near, who stop painting a while', () => {
		const { match, now, ann, bob } = arena();
		Object.assign(bob, { fromX: 2, fromY: 0, toX: 2, toY: 0 });
		ann.power = 'freeze';
		match.use(ANN.id, now);
		expect(bob.frozenUntil).toBe(now + SPLATARENA.freezeMs);
		expect(refused(() => match.use(BOB.id, now))).toBe('no_power');
		bob.power = 'turbo';
		expect(refused(() => match.use(BOB.id, now))).toBe('frozen');
		match.move(BOB.id, 1, 0);
		match.advance(now + SPLATARENA.freezeMs - 100);
		expect([bob.toX, bob.toY]).toEqual([2, 0]);
		expect(tileOwner(match.board[at(2, 0)])).toBe(-1);
	});

	it('blows the players near a tile away with a gust', () => {
		const { match, now, ann, bob } = arena();
		Object.assign(bob, { fromX: 1, fromY: 1, toX: 1, toY: 1 });
		ann.power = 'gust';
		match.use(ANN.id, now);
		// (2, 2) is open air on the small arena: Bob stays where he was, dazed.
		expect([bob.toX, bob.toY]).toEqual([1, 1]);
		expect(bob.dazedUntil).toBe(now + SPLATARENA.dazeMs);
		Object.assign(bob, { fromX: 1, fromY: 0, toX: 1, toY: 0 });
		ann.power = 'gust';
		match.use(ANN.id, now + 1000);
		expect([bob.toX, bob.toY]).toEqual([2, 0]);
	});

	it('turbo shoes make the bounces quicker', () => {
		const { match, now, ann } = arena();
		ann.power = 'turbo';
		match.use(ANN.id, now);
		match.advance(now + SPLATARENA.hopMs + 60);
		expect(ann.hopMs).toBe(SPLATARENA.turboHopMs);
		match.advance(now + SPLATARENA.turboMs + SPLATARENA.hopMs * 2);
		expect(ann.hopMs).toBe(SPLATARENA.hopMs);
	});

	it('puts power-ups on the arena now and then, three at most', () => {
		const { match, now } = arena(3);
		// A random that moves on: (6, 6), the middle the still random picks, is open air on the small arena.
		let seed = 0;
		(match as unknown as { random: () => number }).random = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
		run(match, now, now + SPLATARENA.powerEveryMs * 10);
		expect(match.powers.length).toBeGreaterThan(0);
		expect(match.powers.length).toBeLessThanOrEqual(SPLATARENA.maxPowers);
		for (const power of match.powers) expect(match.walkable(power.x, power.y)).toBe(true);
	});

	it('ends when the time is up: the most points wins, a tie wins for both', () => {
		const { match, now, ann, bob } = arena(1);
		match.board[at(5, 5)] = makeTile(bob.team, 3);
		match.board[at(5, 6)] = makeTile(bob.team, 3);
		run(match, now, now + 60_000 + 100);
		expect(match.state).toBe('finished');
		expect(match.winners).toEqual([bob.team]);
		expect(ann.toX).toBe(0);

		const tie = new SplatArenaMatch(2, { minutes: 1, arena: SMALL, teams: 2 }, still);
		tie.join(ANN.id, ANN.name, ANN.look, T0);
		tie.join(BOB.id, BOB.name, BOB.look, T0);
		tie.start(ANN.id, T0);
		run(tie, T0, T0 + SPLATARENA.countdownMs + 60_000 + 200);
		expect(tie.state).toBe('finished');
		expect(tie.winners).toEqual([0, 1]);
	});

	it('plays on an arena of another size: its own edges, corners and starts', () => {
		const match = new SplatArenaMatch(1, { minutes: 1, arena: 'classic', teams: 2 }, still);
		match.join(ANN.id, ANN.name, ANN.look, T0);
		match.join(BOB.id, BOB.name, BOB.look, T0);
		match.start(ANN.id, T0);
		const now = T0 + SPLATARENA.countdownMs + SPLATARENA.stepMs;
		match.advance(now);
		const [ann, bob] = match.players;
		expect(match.board).toHaveLength(23 * 23);
		expect([ann.facing, bob.facing]).toEqual([4, 0]);
		match.goto(ANN.id, 18, 22);
		match.goto(BOB.id, 99, 11);
		match.advance(now + SPLATARENA.hopMs * 26);
		expect([ann.toX, ann.toY]).toEqual([18, 22]);
		expect([bob.toX, bob.toY]).toEqual([22, 11]);
		expect(tileOwner(match.board[22 * 23 + 18])).toBe(ann.team);
		// The corners are cut off.
		expect(match.walkable(3, 3)).toBe(false);
		expect(match.walkable(4, 0)).toBe(true);
	});

	it('finds the way around the open air and over the stairs, which stay unpainted', () => {
		const match = new SplatArenaMatch(1, { minutes: 1, arena: 'summit', teams: 2 }, still);
		match.join(ANN.id, ANN.name, ANN.look, T0);
		match.join(BOB.id, BOB.name, BOB.look, T0);
		match.start(ANN.id, T0);
		const now = T0 + SPLATARENA.countdownMs + SPLATARENA.stepMs;
		match.advance(now);
		const [ann, bob] = match.players;
		expect([ann.facing, bob.facing]).toEqual([2, 6]);
		// From the platform at (0, 16) to the one at (16, 0): straight there is open air.
		match.goto(ANN.id, 18, 0);
		run(match, now, now + SPLATARENA.hopMs * 32);
		expect([ann.toX, ann.toY]).toEqual([18, 0]);
		const stairs = blankBoard('summit').flatMap((tile, place) => (tile === STAIRS ? [place] : []));
		expect(stairs.length).toBeGreaterThan(0);
		for (const place of stairs) expect(match.board[place]).toBe(STAIRS);
	});

	it('plays on an arena wider than it is deep, across the stream', () => {
		const match = new SplatArenaMatch(1, { minutes: 1, arena: 'beach', teams: 2 }, still);
		match.join(ANN.id, ANN.name, ANN.look, T0);
		match.join(BOB.id, BOB.name, BOB.look, T0);
		match.start(ANN.id, T0);
		const now = T0 + SPLATARENA.countdownMs + SPLATARENA.stepMs;
		match.advance(now);
		const [ann, bob] = match.players;
		expect(match.board).toHaveLength(33 * 20);
		expect([ann.facing, bob.facing]).toEqual([2, 6]);
		match.goto(ANN.id, 25, 19);
		run(match, now, now + SPLATARENA.hopMs * 40);
		expect([ann.toX, ann.toY]).toEqual([25, 19]);
		expect(tileOwner(match.board[19 * 33 + 25])).toBe(ann.team);
	});

	it('every player starts facing the middle', () => {
		const facings = SPLATARENA_ARENA_NAMES.map((arena) => {
			const match = new SplatArenaMatch(1, { minutes: 1, arena, teams: 4 }, still);
			match.join(ANN.id, ANN.name, ANN.look, T0);
			for (let count = 0; count < 3; count++) match.addBot(ANN.id, T0);
			match.start(ANN.id, T0);
			return [arena, match.players.map((player) => player.facing)];
		});
		expect(Object.fromEntries(facings)).toEqual({ classic: [4, 0, 6, 2], summit: [2, 6, 4, 0], beach: [2, 6, 4, 0], garden: [2, 6, 4, 0], castle: [4, 0, 2, 6] });
	});

	it('the hedges of the garden stand on open air', () => {
		expect(GARDEN_HEDGES.length).toBeGreaterThan(50);
		// Off the arena's edge is fine too: undefined.
		for (const [x, y] of GARDEN_HEDGES) expect(SPLATARENA_ARENAS.garden.rows[y]?.[x] ?? '.', `${x},${y}`).toBe('.');
		// Every hedge has a piece, and the duck, two railings and the front hedge stand there too.
		expect(GARDEN_SCENERY).toHaveLength(GARDEN_HEDGES.length + 4);
	});

	it('robots leave their platform once it is all locked', () => {
		const match = new SplatArenaMatch(1, { minutes: 1, arena: 'summit', teams: 2 }, Math.random);
		match.join(ANN.id, ANN.name, ANN.look, T0);
		match.addBot(ANN.id, T0);
		match.start(ANN.id, T0);
		// The robot starts at (27, 11), on the platform of x 24 to 27.
		for (let y = 9; y <= 14; y++) for (let x = 24; x <= 27; x++) match.board[y * 28 + x] = makeTile(1, 3);
		run(match, T0, T0 + SPLATARENA.countdownMs + 15_000);
		expect(match.board.some((tile, place) => tileOwner(tile) === 1 && place % 28 < 22)).toBe(true);
	});

	it('ends when only one player is left', () => {
		const { match, now } = arena();
		match.leave(BOB.id, now + 1000);
		expect(match.state).toBe('finished');
	});

	it('robots paint the arena by themselves and use their power-ups', () => {
		const match = new SplatArenaMatch(1, { minutes: 1, arena: 'classic', teams: 4 }, Math.random);
		match.join(ANN.id, ANN.name, ANN.look, T0);
		for (let count = 0; count < 3; count++) match.addBot(ANN.id, T0);
		match.start(ANN.id, T0);
		run(match, T0, T0 + SPLATARENA.countdownMs + 60_000 + 200);
		expect(match.state).toBe('finished');
		const points = boardPoints(match.board);
		for (const bot of match.players.filter((player) => player.bot)) expect(points[bot.team]).toBeGreaterThan(10);
		expect(match.log.some((event) => event.type === 'use') || match.log.some((event) => event.type === 'lock')).toBe(true);
		// Nobody ever stood in the open air.
		for (const player of match.players) expect(match.walkable(player.toX, player.toY)).toBe(true);
	});
});

describe('Splat Arena tables', () => {
	it('plays against robots, counts the result once and closes when the player leaves', () => {
		const results: SplatArenaResult[] = [];
		const tables = new SplatArenaTables(still, (result) => results.push(result));
		const view = tables.act(ANN, 'robot', { rules: { minutes: 1, arena: 'castle', teams: 3 }, perTeam: 2 }, T0);
		expect(view.game?.players).toHaveLength(6);
		expect(view.game?.state).toBe('countdown');
		expect(view.game?.rules.arena).toBe('castle');
		expect(view.games).toHaveLength(0);

		let later = T0;
		for (let step = 0; step < 70; step++) {
			later += 1000;
			// She plays: standing still would not count.
			if (tables.view(ANN, later).game?.state === 'playing') tables.act(ANN, 'goto', { x: 5 + ((later / 1000) % 9), y: 8 }, later);
		}
		expect(tables.view(ANN, later).game?.state).toBe('finished');
		expect(results).toHaveLength(1);
		expect(results[0].players).toHaveLength(1);
		expect(results[0].players[0].id).toBe(ANN.id);

		tables.act(ANN, 'leave', {}, later);
		expect(tables.view(ANN, later).game).toBeNull();
	});

	it('lets a friend join an open game, which the host starts', () => {
		const tables = new SplatArenaTables(still);
		const created = tables.act(ANN, 'create', { rules: { minutes: 2, arena: 'garden', teams: 2 } }, T0);
		expect(tables.view(BOB, T0).games.map((game) => game.id)).toEqual([created.game!.id]);
		expect(tables.open()).toBe(1);
		tables.act(BOB, 'join', { gameId: created.game!.id }, T0);
		expect(() => tables.act(BOB, 'start', {}, T0)).toThrow(SplatArenaRefusal);
		const started = tables.act(ANN, 'start', {}, T0);
		expect(started.game?.state).toBe('countdown');
		expect(started.game?.players.map((player) => player.name)).toEqual(['Ann', 'Bob']);
		const moved = tables.act(BOB, 'move', { dx: 1, dy: 0 }, T0 + SPLATARENA.countdownMs + 100);
		expect(moved.game?.state).toBe('playing');
	});

	it('takes out a player who has gone quiet', () => {
		const tables = new SplatArenaTables(still);
		const created = tables.act(ANN, 'create', {}, T0);
		tables.act(BOB, 'join', { gameId: created.game!.id }, T0);
		tables.view(ANN, T0 + 30_000);
		expect(tables.view(ANN, T0 + 30_000).game?.players.map((player) => player.name)).toEqual(['Ann']);
	});
});

describe('Splat Arena against cheaters', () => {
	const ROBOTS = { rules: { minutes: 1, arena: 'classic', teams: 2 } };
	const GO = T0 + SPLATARENA.countdownMs + SPLATARENA.stepMs;
	const END = GO + 60_000 + 200;

	/** The tables with their results, and a match of Ann against Bob (more players come with `more`), started at T0. */
	const table = () => {
		const results: SplatArenaResult[] = [];
		return { results, tables: new SplatArenaTables(still, (result) => results.push(result)) };
	};
	const duel = (tables: SplatArenaTables, from = T0) => {
		const { id } = tables.act(ANN, 'create', ROBOTS, from).game!;
		tables.act(BOB, 'join', { gameId: id }, from);
		tables.act(ANN, 'start', {}, from);
	};
	/** Plays on from the first bounce, a question a second; `busy` send their player about. */
	const play = (tables: SplatArenaTables, from: number, to: number, busy: (typeof ANN)[], idle: (typeof ANN)[] = []) => {
		for (let time = from, turn = 0; time < to; time += 1000, turn++) {
			for (const user of busy) {
				if (tables.view(user, time).game?.state === 'playing') tables.act(user, 'goto', { x: 8 + (turn % 5), y: 5 + user.id * 3 + (turn % 3) }, time);
			}
			for (const user of idle) tables.view(user, time);
		}
		for (const user of [...busy, ...idle]) tables.view(user, to);
	};
	const linesOf = (results: SplatArenaResult[], id: number) => results.flatMap((result) => result.players.filter((player) => player.id === id));

	it('going quiet does not stop the robots: who is gone too long is out, and has lost', () => {
		const { results, tables } = table();
		tables.act(ANN, 'robot', ROBOTS, T0);
		play(tables, GO, GO + 20_000, [ANN]);
		// Back when the time is long up: no match won by not asking.
		expect(tables.view(ANN, END + 5000).game).toBeNull();
		expect(linesOf(results, ANN.id)).toEqual([{ id: ANN.id, won: false, points: 0 }]);
	});

	it('a short silence is played in full, robots too', () => {
		const { tables } = table();
		tables.act(ANN, 'robot', ROBOTS, T0);
		const mine = tables.view(ANN, GO).game!.players.find((player) => !player.you)!;
		const before = boardPoints(tables.view(ANN, GO).game!.board)[mine.team];
		const quiet = tables.view(ANN, GO + 19_000).game!;
		const { tables: asking } = table();
		asking.act(ANN, 'robot', ROBOTS, T0);
		for (let time = GO; time < GO + 19_000; time += 1000) asking.view(ANN, time);
		expect(boardPoints(quiet.board)[mine.team]).toBeGreaterThan(before);
		expect(boardPoints(quiet.board)).toEqual(boardPoints(asking.view(ANN, GO + 19_000).game!.board));
	});

	it('an opponent who leaves at once gives no win', () => {
		const { results, tables } = table();
		duel(tables);
		tables.act(BOB, 'leave', {}, T0 + 500);
		expect(tables.view(ANN, T0 + 600).game?.state).toBe('finished');
		tables.act(ANN, 'leave', {}, T0 + 700);
		duel(tables, T0 + 1000);
		play(tables, GO + 1000, GO + 6000, [ANN, BOB]);
		tables.act(BOB, 'leave', {}, GO + 6000);
		tables.view(ANN, GO + 6100);
		expect(linesOf(results, ANN.id)).toEqual([]);
	});

	it('leaving a match that is being lost counts as lost; the one who stayed has won', () => {
		const { results, tables } = table();
		duel(tables);
		play(tables, GO, GO + 40_000, [ANN, BOB]);
		tables.act(BOB, 'leave', {}, GO + 40_000);
		tables.view(ANN, GO + 40_100);
		expect(linesOf(results, BOB.id)).toEqual([{ id: BOB.id, won: false, points: 0 }]);
		expect(linesOf(results, ANN.id)).toMatchObject([{ won: true }]);
	});

	it('standing still wins nothing, and an opponent who stands still is no opponent', () => {
		const { results, tables } = table();
		tables.act(ANN, 'robot', { ...ROBOTS, perTeam: 6 }, T0);
		play(tables, GO, END, [], [ANN]);
		tables.act(ANN, 'leave', {}, END);
		expect(results).toEqual([]);

		duel(tables, END);
		play(tables, END + GO - T0, END + END - T0, [ANN], [BOB]);
		expect(tables.view(ANN, END + END - T0).game?.state).toBe('finished');
		expect(results).toEqual([]);
	});

	it('a team far bigger than the others wins, but not in the scores', () => {
		const { results, tables } = table();
		tables.act(ANN, 'create', ROBOTS, T0);
		// Three robots on her own side, one on the other.
		tables.act(ANN, 'bot', {}, T0);
		for (let count = 0; count < 3; count++) {
			const teams = tables.view(ANN, T0).game!.players.map((player) => player.team);
			const small = teams.filter((team) => team === 0).length <= teams.filter((team) => team === 1).length ? 0 : 1;
			if (small !== 0) tables.act(ANN, 'team', { team: 1 }, T0);
			tables.act(ANN, 'bot', {}, T0);
			tables.act(ANN, 'team', { team: 0 }, T0);
		}
		const sides = tables.view(ANN, T0).game!.players.map((player) => player.team);
		const own = sides.filter((team) => team === 0).length;
		expect([own, sides.length - own]).toEqual([4, 1]);
		tables.act(ANN, 'start', {}, T0);
		play(tables, GO, END, [ANN]);
		expect(tables.view(ANN, END).game!.winners).toEqual([0]);
		expect(linesOf(results, ANN.id)).toMatchObject([{ won: false }]);
	});

	it('team mates who leave at the end do not leave their points', () => {
		const { results, tables } = table();
		const CAT = { id: 3, name: 'Cat', look: '' };
		const DAN = { id: 4, name: 'Dan', look: '' };
		const { id } = tables.act(ANN, 'create', ROBOTS, T0).game!;
		for (const user of [BOB, CAT, DAN]) tables.act(user, 'join', { gameId: id }, T0);
		tables.act(ANN, 'start', {}, T0);
		play(tables, GO, GO + 58_000, [ANN, BOB, CAT, DAN]);
		tables.act(CAT, 'leave', {}, GO + 58_000);
		play(tables, GO + 58_000, END, [ANN, BOB, DAN]);
		const game = tables.view(ANN, END).game!;
		expect(game.state).toBe('finished');
		expect(linesOf(results, ANN.id)[0].points).toBe(Math.round(boardPoints(game.board)[0] / 2));
	});

	it('two friends can not give each other wins all day', () => {
		const { results, tables } = table();
		let from = T0;
		for (let match = 0; match < 7; match++) {
			duel(tables, from);
			play(tables, from + GO - T0, from + 40_000, [ANN, BOB]);
			tables.act(BOB, 'leave', {}, from + 40_000);
			tables.act(ANN, 'leave', {}, from + 40_100);
			from += 41_000;
		}
		expect(linesOf(results, ANN.id).filter((line) => line.won)).toHaveLength(5);
		expect(linesOf(results, BOB.id)).toHaveLength(7);
		// The next day it counts again.
		from += 86_400_000;
		duel(tables, from);
		play(tables, from + GO - T0, from + 40_000, [ANN, BOB]);
		tables.act(BOB, 'leave', {}, from + 40_000);
		expect(linesOf(results, ANN.id).filter((line) => line.won)).toHaveLength(6);
	});

	it('a robot beside the friend changes nothing about that', () => {
		const { results, tables } = table();
		let from = T0;
		for (let match = 0; match < 7; match++) {
			const { id } = tables.act(ANN, 'create', ROBOTS, from).game!;
			tables.act(BOB, 'join', { gameId: id }, from);
			tables.act(ANN, 'bot', {}, from);
			tables.act(ANN, 'bot', {}, from);
			tables.act(ANN, 'start', {}, from);
			play(tables, from + GO - T0, from + END - T0, [ANN, BOB]);
			tables.act(BOB, 'leave', {}, from + END - T0);
			tables.act(ANN, 'leave', {}, from + END - T0);
			from += 70_000;
		}
		for (const user of [ANN, BOB]) expect(linesOf(results, user.id).filter((line) => line.won).length).toBeLessThanOrEqual(5);
		expect(results.flatMap((result) => result.players).length).toBeLessThan(14);
	});

	it('takes any nonsense a script sends without breaking, and never moves more than a tile a bounce', () => {
		const { tables } = table();
		tables.act(ANN, 'robot', ROBOTS, T0);
		const junk = [NaN, Infinity, -1e308, 1e308, '5', null, undefined, {}, [], true, 0.5];
		let last = tables.view(ANN, GO).game!.players.find((player) => player.you)!;
		for (let time = GO, n = 0; time < GO + 20_000; time += 50, n++) {
			const one = junk[n % junk.length];
			const two = junk[(n * 7 + 3) % junk.length];
			// Many a tick: no faster for it.
			for (const action of ['move', 'goto', 'move'] as const) tables.act(ANN, action, { dx: one, dy: two, x: two, y: one }, time);
			refused(() => tables.act(ANN, 'team', { team: one }, time));
			refused(() => tables.act(ANN, 'use', {}, time));
			const own = tables.view(ANN, time).game!.players.find((player) => player.you)!;
			expect(Math.max(Math.abs(own.toX - last.toX), Math.abs(own.toY - last.toY))).toBeLessThanOrEqual(1);
			expect(own.team).toBe(last.team);
			last = own;
		}
		for (const rules of junk) expect(tables.act(BOB, 'create', { rules: { minutes: rules, arena: rules, teams: rules } }, T0).game?.state).toBe('waiting');
	});
});
