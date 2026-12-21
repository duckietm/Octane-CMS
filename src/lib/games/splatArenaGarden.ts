import type { Scenery } from './splatArena';

/**
 * What stands in the garden arena (drawn over bb_arena_3.png, whose lawns are bare): the hedges of the maze, the
 * duck, the railings of the bridges and the hedges along the bottom. Players go behind all of them.
 */

/** Where tile (0, 0), not raised, has its middle on the arena's picture. */
export const GARDEN_ORIGIN = { x: 359.5, y: 86 };

/**
 * The hedge pieces by the sides on which the hedge goes on: a (x less), b (y less), c (x more), d (y more); and where
 * each is drawn from the middle of its tile.
 */
const PIECES: Record<string, { src: string; dx: number; dy: number }> = {
	a: { src: '/assets/games/splatarena/bb2_park_blocker1.png', dx: -14.5, dy: -21 },
	ac: { src: '/assets/games/splatarena/bb2_park_blocker2.png', dx: -14.5, dy: -21 },
	d: { src: '/assets/games/splatarena/bb2_park_blocker3.png', dx: -16.5, dy: -18 },
	bd: { src: '/assets/games/splatarena/bb2_park_blocker4.png', dx: -12.5, dy: -21 },
	ad: { src: '/assets/games/splatarena/bb2_park_blocker5.png', dx: -13.5, dy: -20 },
	b: { src: '/assets/games/splatarena/bb2_park_blocker6.png', dx: -10.5, dy: -21 },
	c: { src: '/assets/games/splatarena/bb2_park_blocker7.png', dx: -10.5, dy: -18 },
	ab: { src: '/assets/games/splatarena/bb2_park_blocker8.png', dx: -13, dy: -20 },
	bc: { src: '/assets/games/splatarena/bb2_park_blocker9.png', dx: -10.5, dy: -20 },
	cd: { src: '/assets/games/splatarena/bb2_park_blocker10.png', dx: -16.5, dy: -17 },
	abd: { src: '/assets/games/splatarena/bb2_park_blocker11.png', dx: -14.5, dy: -20 },
	abc: { src: '/assets/games/splatarena/bb2_park_blocker12.png', dx: -14.5, dy: -20 }
};

/** The hedges west of the middle, as [x, y]; the ones to the east are the same with x and y swapped. All open air in the arena. */
const WEST: [number, number][] = [
	// The lawn behind the stream.
	[0, 7], [1, 7], [2, 7], [1, 5], [2, 5], [3, 5], [0, 11], [1, 9], [2, 9], [3, 9], [3, 10],
	// The lawn in front.
	[6, 28], [7, 28], [8, 28], [9, 28], [8, 30], [9, 30], [11, 30], [11, 31], [11, 32],
	[7, 26], [8, 26], [9, 26], [10, 26], [11, 26], [12, 26], [12, 25], [12, 27], [12, 28], [11, 28],
	[13, 28], [13, 29], [13, 30], [13, 31], [14, 31], [15, 31],
	[15, 29], [15, 28], [16, 28], [16, 27], [16, 26], [16, 25],
	[19, 26], [19, 27], [19, 28]
];

/** Where a hedge goes on into one that is on the picture already, or off its edge. */
const JOINS: [number, number][] = [
	[-1, 7], [-1, 11], [5, 28], [7, 30], [11, 33], [19, 29]
];

const bothSides = (places: [number, number][]) => places.flatMap(([x, y]) => [[x, y], [y, x]] as [number, number][]);

/** Every hedge, west and east. */
export const GARDEN_HEDGES = bothSides(WEST);

const hedges = (): Scenery[] => {
	const joined = new Set([...GARDEN_HEDGES, ...bothSides(JOINS)].map(([x, y]) => `${x},${y}`));
	return GARDEN_HEDGES.flatMap(([x, y]) => {
		const sides = [joined.has(`${x - 1},${y}`) && 'a', joined.has(`${x},${y - 1}`) && 'b', joined.has(`${x + 1},${y}`) && 'c', joined.has(`${x},${y + 1}`) && 'd'].filter(Boolean).join('');
		const piece = PIECES[sides];
		return piece ? [{ pictures: [piece.src], x: Math.round(GARDEN_ORIGIN.x + (x - y) * 16 + piece.dx), y: Math.round(GARDEN_ORIGIN.y + (x + y) * 8 + piece.dy), depth: x + y }] : [];
	});
};

export const GARDEN_SCENERY: Scenery[] = [
	...hedges(),
	{ pictures: ['/assets/games/splatarena/bb2_park_blocker_duck.png'], x: 325, y: 43, depth: 3.5 },
	{ pictures: ['/assets/games/splatarena/bb2_park_blocker_bridge.png'], x: 83, y: 219, depth: 22.5 },
	{ pictures: ['/assets/games/splatarena/bb2_park_blocker_bridge.png'], x: 567, y: 219, depth: 22.5, flip: true },
	{ pictures: ['/assets/games/splatarena/bb2_park_blocker_top.png'], x: 0, y: 391, depth: 99 }
];
