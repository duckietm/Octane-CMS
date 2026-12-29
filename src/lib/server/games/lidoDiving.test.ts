import { describe, expect, it, vi } from 'vitest';
import { LIDO, LIDO_JURY, LIDO_QUEUE, LIDO_TRICKS, lidoHeight, lidoPath, LIDO_SEATS, lidoSeatAt, lidoWalkable, lidoWhere, newLidoDive, pressLidoDive, stepLidoDive, type LidoAction, type LidoView } from '#lib/games/lidoDiving.ts';
import { LidoPools, LidoRefusal, type LidoScore } from './lidoDiving';

const ANN = { id: 1, name: 'Ann', look: 'hd-1' };
const BOB = { id: 2, name: 'Bob', look: 'hd-2' };

/** The Lido with a clock of its own. */
const setup = () => {
	const scores: LidoScore[] = [];
	const pools = new LidoPools(() => 0.5, (score) => scores.push(score));
	let now = 1_000_000;
	const act = (who: typeof ANN, action: LidoAction, input: Record<string, unknown> = {}): LidoView => pools.act(who, action, input, now);
	const view = (who = ANN) => pools.view(who, now);
	const wait = (ms: number, ...who: (typeof ANN)[]) => {
		for (const end = now + ms; now < end; ) {
			now = Math.min(end, now + 100);
			for (const each of who.length ? who : [ANN]) pools.view(each, now);
		}
	};
	const refused = (run: () => unknown): string => {
		try {
			run();
		} catch (cause) {
			if (cause instanceof LidoRefusal) return cause.code;
			throw cause;
		}
		return '';
	};
	/** Steps in, changes and is brought to the board, until the dive runs. */
	const toBoard = (who = ANN) => {
		act(who, 'join');
		act(who, 'go', { to: 'dive' });
		for (let count = 0; count < 200 && !view(who).pool!.changing; count++) wait(100, who);
		act(who, 'suit', { suit: '#48a9df', cut: 'trunks' });
		for (let count = 0; count < 400 && view(who).pool!.dive?.phase !== 'run'; count++) wait(100, who);
	};
	/** A dive as well as it can be done: jump at the end, all tricks, head first into the water. */
	const best = (who = ANN) => {
		let revision = 1;
		act(who, 'run', { pressed: true, revision });
		while (view(who).pool!.dive!.x > 403) {
			wait(100, who);
			act(who, 'run', { pressed: true, revision: ++revision });
		}
		act(who, 'key', { key: 'space' });
		wait(100, who);
		for (const key of ['w', 'e', 'a', 'd', 'z', 's', 'x']) {
			act(who, 'key', { key });
			wait(800, who);
		}
		for (let count = 0; count < 200 && view(who).pool!.dive?.phase === 'air'; count++) wait(100, who);
	};
	return { pools, scores, act, view, wait, refused, toBoard, best, time: () => now };
};

describe('the rooms of the Lido', () => {
	it('lets nobody into the water in their clothes, and swimmers in by the steps', () => {
		expect(lidoHeight('pool', 21, 28)).toBeLessThan(7);
		expect(lidoPath('pool', [2, 25], [21, 28], false)).toBeNull();
		const way = lidoPath('pool', [2, 25], [21, 28], true)!;
		expect(way.at(-1)).toEqual([21, 28]);
		// Never through a chair, never off the floor, one tile at a time.
		let [x, y] = [2, 25];
		for (const [nx, ny] of way) {
			expect(lidoWalkable('pool', nx, ny)).toBe(true);
			expect(Math.max(Math.abs(nx - x), Math.abs(ny - y))).toBe(1);
			[x, y] = [nx, ny];
		}
		expect(lidoPath('pool', [2, 25], [0, 0], true)).toBeNull();
	});

	it('has a way to every seat, never through another, and none to those of the jury and the spectators', () => {
		for (const [area, from] of [['pool', [2, 25]], ['diving', [9, 21]]] as const) {
			for (const { x, y } of LIDO_SEATS[area]) {
				const way = lidoPath(area, [...from], [x, y], false);
				expect(way?.at(-1), `${area} ${x},${y}`).toEqual([x, y]);
				for (const [wx, wy] of way!.slice(0, -1)) expect(lidoWalkable(area, wx, wy)).toBe(true);
				expect(lidoPath(area, [x, y], [...from], false)).not.toBeNull();
			}
		}
		expect(lidoPath('diving', [9, 21], [16, 6], false)).toBeNull();
		expect(lidoPath('diving', [9, 21], [14, 12], false)).toBeNull();
	});

	it('has the whole queue on the floor, each place next to the one before', () => {
		LIDO_QUEUE.forEach(([x, y], index) => {
			expect(lidoWalkable('diving', x, y)).toBe(true);
			if (index) expect(Math.max(Math.abs(x - LIDO_QUEUE[index - 1][0]), Math.abs(y - LIDO_QUEUE[index - 1][1]))).toBe(1);
		});
	});
});

describe('a dive', () => {
	const jump = (at: number, late = 0) => {
		const dive = newLidoDive(1, 1, 0);
		let time = 0;
		let off = 0;
		for (let pressed = false; time < 60_000 && !pressed; ) {
			time += 100;
			stepLidoDive(dive, time, true);
			if (dive.phase === 'air' && !off) off = time;
			if (late ? off && time - off >= late : !off && dive.x <= at) {
				pressLidoDive(dive, 'space', time);
				pressed = true;
			}
		}
		return dive;
	};

	it('is worth the most from the very end of the board', () => {
		expect(jump(403).jump).toBeGreaterThan(0.95);
		expect(jump(450).jump).toBeLessThan(0.5);
		expect(jump(403).velocity).toBeGreaterThan(jump(450).velocity);
		// Just too late still jumps (the key was on its way); later it is a fall.
		expect(jump(0, 200).jump).toBeGreaterThan(0.9);
		expect(jump(0, 400).jump).toBe(0);
	});

	it('forgets the tricks of a hop that ends on the board again', () => {
		const dive = newLidoDive(1, 1, 0);
		dive.phase = 'run';
		pressLidoDive(dive, 'space', 0);
		pressLidoDive(dive, 's', 50);
		dive.tricks = ['s'];
		for (let time = 100; time < 3000 && (dive.phase as string) === 'air'; time += 100) stepLidoDive(dive, time, false);
		expect(dive).toMatchObject({ phase: 'run', tricks: [], jump: 0, up: true });
	});

	it('counts a trick once it is shown long enough, and each once', () => {
		const dive = jump(403);
		const start = dive.phaseAt;
		pressLidoDive(dive, 'w', start);
		stepLidoDive(dive, start + 300);
		pressLidoDive(dive, 'e', start + 300);
		stepLidoDive(dive, start + 700);
		expect(dive.tricks).toEqual([]);
		stepLidoDive(dive, start + 1000);
		stepLidoDive(dive, start + 1100);
		expect(dive.tricks).toEqual(['e']);
	});
});

describe('Lido Diving', () => {
	it('brings a player from the door through the stall to the board', () => {
		const { act, view, wait } = setup();
		expect(view().pool).toBeNull();
		act(ANN, 'join');
		expect(view().pool!.players[0]).toMatchObject({ area: 'pool', x: 2, y: 25, suit: null });
		act(ANN, 'go', { to: 'dive' });
		wait(3000);
		expect(lidoWhere(view().pool!.players[0], view().now).moving).toBe(true);
		wait(6000);
		expect(view().pool).toMatchObject({ changing: true, going: true });
		act(ANN, 'suit', { suit: '#e8cd36', cut: 'swimsuit' });
		wait(3000);
		expect(view().pool!.players[0]).toMatchObject({ area: 'diving', suit: '#e8cd36' });
		wait(9000);
		expect(view().pool!.dive).toMatchObject({ userId: ANN.id });
	});

	it('plays a dive, and the jury rates it', () => {
		const { toBoard, best, view, scores, wait } = setup();
		toBoard();
		best();
		const last = view().pool!.last!;
		expect(last.tricks).toHaveLength(LIDO_TRICKS.length);
		expect(last).toMatchObject({ userId: ANN.id, entry: 'dive', score: 10 });
		expect(last.jury).toHaveLength(LIDO_JURY.length);
		expect(scores).toEqual([{ userId: ANN.id, score: 10, great: true, allTricks: true }]);
		expect(view().best).toEqual([{ name: 'Ann', look: 'hd-1', score: 10 }]);
		expect(view()).toMatchObject({ record: { name: 'Ann', score: 10 }, pool: { last: { record: true } } });
		// Swimming afterwards, in the water.
		wait(2000);
		const { dive, players } = view().pool!;
		expect(dive).toBeNull();
		expect(lidoHeight('diving', players[0].x, players[0].y)).toBeLessThan(7);
	});

	it('gives nothing for waiting until one falls off', () => {
		const { toBoard, view, scores, wait } = setup();
		toBoard();
		wait(LIDO.boardMs + 8000);
		expect(view().pool!.last!.score).toBeLessThan(3);
		expect(scores).toEqual([]);
	});

	it('takes one at a time from the queue', () => {
		const { toBoard, act, view, wait } = setup();
		toBoard();
		act(BOB, 'join');
		act(BOB, 'go', { to: 'dive' });
		wait(9000, ANN, BOB);
		act(BOB, 'suit', {});
		wait(4000, ANN, BOB);
		expect(view().pool!.dive!.userId).toBe(ANN.id);
		wait(14_000, ANN, BOB);
		expect(view(BOB).pool!.dive!.userId).toBe(BOB.id);
	});

	it('keeps the next one waiting until the diver is in the water', () => {
		const { toBoard, act, view, wait } = setup();
		toBoard();
		act(BOB, 'join');
		act(BOB, 'go', { to: 'dive' });
		for (let count = 0; count < 200 && !view(BOB).pool!.changing; count++) wait(100, ANN, BOB);
		act(BOB, 'suit', {});
		// Whatever Bob asks, the board is Ann's until she is in the pool.
		let waited = 0;
		for (let count = 0; count < 400 && view(BOB).pool!.dive?.userId !== BOB.id; count++) {
			wait(100, ANN, BOB);
			const pool = act(BOB, 'go', { to: 'dive' }).pool!;
			act(BOB, 'key', { key: 'space' });
			if (pool.dive && pool.dive.phase !== 'splash' && pool.dive.userId === ANN.id && pool.queue.includes(BOB.id)) waited++;
		}
		expect(waited).toBeGreaterThan(5);
		expect(view(BOB).pool!.last!.userId).toBe(ANN.id);
		expect(view(BOB).pool!.queue).toEqual([]);
	});

	it('shows the points of a dive before the next one goes up', () => {
		const { toBoard, best, act, view, wait, time } = setup();
		act(BOB, 'join');
		act(BOB, 'go', { to: 'dive' });
		for (let count = 0; count < 200 && !view(BOB).pool!.changing; count++) wait(100, ANN, BOB);
		toBoard();
		act(BOB, 'join');
		if (!view(BOB).pool!.changing) act(BOB, 'go', { to: 'dive' });
		for (let count = 0; count < 200 && !view(BOB).pool!.changing; count++) wait(100, ANN, BOB);
		act(BOB, 'suit', {});
		wait(2000, ANN, BOB);
		best();
		const { at } = view().pool!.last!;
		for (let count = 0; count < 200 && view(BOB).pool!.dive?.userId !== BOB.id; count++) wait(100, ANN, BOB);
		expect(time() - at).toBeGreaterThanOrEqual(LIDO.nextMs);
	});

	it('keeps the best dives over a restart: the record of the hotel too', async () => {
		const day = Math.floor(1_000_000 / 86_400_000) + 1;
		const kept = { userId: 9, name: 'Zed', look: 'hd-9', score: 9.4 };
		let asked = 0;
		const pools = new LidoPools(() => 0.5, undefined, async () => (asked++, { day, today: [kept], record: { name: 'Old', look: 'hd-8', score: 9.7 } }));
		await Promise.all([pools.ready(), pools.ready()]);
		expect(asked).toBe(1);
		const now = day * 86_400_000 + 5000;
		expect(pools.view(ANN, now)).toMatchObject({ best: [{ name: 'Zed', score: 9.4 }], record: { name: 'Old', score: 9.7 } });
		// A new day, a new list; the record stays.
		expect(pools.view(ANN, now + 86_400_000)).toMatchObject({ best: [], record: { name: 'Old' } });
	});

	it('stays open when the best dives can not be read', async () => {
		const said = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const pools = new LidoPools(() => 0.5, undefined, async () => Promise.reject(new Error('gone')));
		await pools.ready();
		expect(pools.act(ANN, 'join', {}, 1000).pool).not.toBeNull();
		expect(said).toHaveBeenCalledOnce();
		said.mockRestore();
	});

	it('shows a cheer to the others for a moment, one at a time, and only the ones there are', () => {
		const { act, view, wait, time, toBoard } = setup();
		act(ANN, 'join');
		act(BOB, 'join');
		const seen = () => view(ANN).pool!.players.find((player) => player.id === BOB.id)!.cheer;
		for (const kind of ['boo', '__proto__', 7, null, undefined]) act(BOB, 'cheer', { kind });
		expect(seen()).toBeNull();
		act(BOB, 'cheer', { kind: 'clap' });
		const at = time();
		wait(500, ANN, BOB);
		act(BOB, 'cheer', { kind: 'wow' });
		expect(seen()).toEqual({ kind: 'clap', at });
		wait(LIDO.cheerEveryMs, ANN, BOB);
		act(BOB, 'cheer', { kind: 'wow' });
		expect(seen()!.kind).toBe('wow');
		wait(LIDO.cheerMs, ANN, BOB);
		expect(seen()).toBeNull();
		// Not from the board.
		toBoard(BOB);
		act(BOB, 'cheer', { kind: 'clap' });
		expect(view(BOB).pool!.players.find((player) => player.id === BOB.id)!.cheer).toBeNull();
	});

	it('lets the others rate a dive: once each, not their own, and only a real number', () => {
		const { toBoard, best, act, view, wait, refused } = setup();
		act(BOB, 'join');
		wait(100, BOB);
		act(BOB, 'go', { to: 'change' });
		wait(9000, BOB);
		act(BOB, 'suit', {});
		act(BOB, 'go', { to: 'door' });
		wait(4000, BOB);
		toBoard();
		wait(100, ANN, BOB);
		best();
		const { id, score } = view().pool!.last!;
		// Bob was away for a while: he is let go. In again, over there.
		if (!view(BOB).pool) {
			act(BOB, 'join');
			act(BOB, 'go', { to: 'door' });
			wait(9500, ANN, BOB);
		}
		expect(refused(() => act(ANN, 'vote', { dive: id, points: 10 }))).toBe('no_vote');
		for (const points of [0, 11, 9.5, '10', NaN, null]) expect(refused(() => act(BOB, 'vote', { dive: id, points }))).toBe('no_vote');
		expect(refused(() => act(BOB, 'vote', { dive: id + 1, points: 5 }))).toBe('no_vote');
		act(BOB, 'vote', { dive: id, points: 1 });
		act(BOB, 'vote', { dive: id, points: 4 });
		expect(view(BOB).pool!.last).toMatchObject({ crowd: 4, votes: 1, yours: 4, score });
		wait(LIDO.voteMs + 100, ANN, BOB);
		expect(refused(() => act(BOB, 'vote', { dive: id, points: 5 }))).toBe('no_vote');
	});

	it('can not be cheated from the browser', () => {
		const { toBoard, act, view, wait, refused } = setup();
		expect(refused(() => act(ANN, 'move', { x: 3, y: 25 }))).toBe('not_in');
		act(ANN, 'join');
		// Not off the floor, not into the water in clothes, no made-up tiles, no swimwear that is none.
		expect(refused(() => act(ANN, 'move', { x: 0, y: 0 }))).toBe('no_way');
		expect(refused(() => act(ANN, 'move', { x: 21, y: 28 }))).toBe('no_way');
		act(ANN, 'move', { x: 'a', y: {} });
		act(ANN, 'move', { x: 1e9, y: -1 });
		act(ANN, 'key', { key: 'space' });
		expect(view().pool!.players[0]).toMatchObject({ x: 2, y: 25, path: [] });

		toBoard();
		// On the board: no walking away with it, no keys that are none, no trick before the jump, nobody else's hands.
		act(ANN, 'move', { x: 20, y: 7 });
		act(ANN, 'key', { key: 'constructor' });
		act(ANN, 'key', { key: 'w' });
		act(BOB, 'join');
		act(BOB, 'key', { key: 'space' });
		act(BOB, 'run', { pressed: true, revision: 5 });
		wait(300);
		expect(view().pool!.dive).toMatchObject({ phase: 'run', x: 545, speed: 0, action: 'std', tricks: [] });
		// A let-go that arrives before the older hold keeps the last word.
		act(ANN, 'run', { pressed: false, revision: 9 });
		act(ANN, 'run', { pressed: true, revision: 8 });
		expect(view().pool!.dive!.runUntil).toBe(0);
	});

	it('lets one sit on each chair, facing its way', () => {
		const { act, view, wait, refused } = setup();
		act(ANN, 'join');
		act(BOB, 'join');
		act(ANN, 'move', { x: 10, y: 34 });
		// Not when another is still on the way to it either.
		expect(refused(() => act(BOB, 'move', { x: 10, y: 34 }))).toBe('seat_taken');
		wait(9000, ANN, BOB);
		const ann = () => view().pool!.players.find((player) => player.id === ANN.id)!;
		expect(lidoWhere(ann(), view().now)).toMatchObject({ x: 10, y: 34, sits: true, moving: false, direction: 4 });
		expect(refused(() => act(BOB, 'move', { x: 10, y: 34 }))).toBe('seat_taken');
		act(ANN, 'move', { x: 2, y: 25 });
		act(BOB, 'move', { x: 10, y: 34 });
		wait(9000, ANN, BOB);
		expect(lidoWhere(ann(), view().now)).toMatchObject({ x: 2, y: 25, sits: false });
	});

	it('lets nobody keep the board by hopping on it', () => {
		const { toBoard, act, view, wait } = setup();
		toBoard();
		// A little hop again and again, each the moment it is down: the time on the board goes on.
		for (let count = 0; count < 300 && view().pool!.dive?.tower; count++) {
			act(ANN, 'key', { key: 'space' });
			wait(100);
		}
		expect(view().pool!.dive?.tower ?? false).toBe(false);
	});

	it('counts a dive one walks away from in the air', () => {
		for (const how of ['leave', 'silence', 'silence with others there'] as const) {
			const { pools, toBoard, act, view, wait, scores, time } = setup();
			toBoard();
			// A jump too soon, but far enough to fall past the board.
			for (let revision = 1; view().pool!.dive!.x > 425; revision++) {
				act(ANN, 'run', { pressed: true, revision });
				wait(100);
			}
			act(ANN, 'key', { key: 'space' });
			wait(1000);
			expect(view().pool!.dive).toMatchObject({ phase: 'air' });
			if (how === 'leave') act(ANN, 'leave');
			else if (how === 'silence') pools.view(ANN, time() + 60_000);
			else {
				act(BOB, 'join');
				wait(25_000, BOB);
			}
			expect(scores).toHaveLength(1);
			expect(scores[0]).toMatchObject({ userId: ANN.id, great: false });
			expect(view().pool).toBeNull();
		}
	});

	it('counts nothing when one leaves before the jump', () => {
		const { toBoard, act, scores } = setup();
		toBoard();
		act(ANN, 'leave');
		expect(scores).toEqual([]);
	});

	it('hands out swimwear only where one changes', () => {
		const { act, view, wait } = setup();
		act(ANN, 'join');
		act(ANN, 'suit', { suit: '#48a9df', cut: 'trunks' });
		expect(view().pool!.players[0].suit).toBeNull();
		act(ANN, 'go', { to: 'change' });
		wait(9000);
		act(ANN, 'suit', { suit: 'red;}', cut: 'nothing' });
		expect(view().pool!.players[0]).toMatchObject({ suit: '#de3d35', cut: 'swimsuit' });
	});

	it('stands up to whatever is sent', () => {
		const { pools, act, wait, time, scores } = setup();
		let seed = 7;
		const pick = <T,>(from: readonly T[]): T => from[(seed = (seed * 48271) % 2147483647) % from.length];
		const actions = ['move', 'go', 'stop', 'suit', 'clothes', 'run', 'key', 'vote', 'join', 'leave'] as const;
		const values = [undefined, null, -1, 0, 1, 5, 7, 10, 20, 26, 48, 1e309, NaN, '', 'dive', 'door', 'change', 'space', 'w', 'x', '__proto__', true, {}, []];
		for (let count = 0; count < 6000; count++) {
			const input = Object.fromEntries(['x', 'y', 'to', 'suit', 'cut', 'pressed', 'revision', 'key', 'dive', 'points', 'score', 'id', 'phase'].map((name) => [name, pick(values)]));
			try {
				act(pick([ANN, BOB]), pick(actions), input);
			} catch (cause) {
				expect(cause).toBeInstanceOf(LidoRefusal);
			}
			if (count % 3 === 0) wait(100, ANN, BOB);
			for (const { players, queue } of pools.pools.map((pool) => pool.view(ANN.id, time())!).filter(Boolean)) {
				expect(new Set(queue).size).toBe(queue.length);
				for (const player of players) {
					expect(lidoWalkable(player.area, player.x, player.y) || !!lidoSeatAt(player.area, player.x, player.y)).toBe(true);
					if (!player.suit) expect(lidoHeight(player.area, player.x, player.y)!).toBeGreaterThanOrEqual(7);
				}
			}
		}
		for (const { score } of scores) expect(score >= 0 && score <= 10).toBe(true);
	});

	it('lets go who is gone, and opens the next Lido when one is full', () => {
		const { pools, act, view, wait, time } = setup();
		for (let id = 1; id <= LIDO.maxPlayers + 1; id++) act({ id, name: `P${id}`, look: '' }, 'join');
		expect(pools.pools).toHaveLength(2);
		expect(view().inside).toBe(LIDO.maxPlayers + 1);
		wait(25_000);
		expect(pools.inside(time())).toBe(1);
		act(ANN, 'leave');
		expect(pools.pools).toHaveLength(0);
		expect(view().pool).toBeNull();
	});

	it('plays on when the page was away for long', () => {
		const { pools, toBoard, time } = setup();
		toBoard();
		const view = pools.view(ANN, time() + 19_000);
		expect(view.pool!.dive).toMatchObject({ phase: 'air', tower: false });
		expect(pools.view(ANN, time() + 3_600_000).pool).toBeNull();
	});
});
