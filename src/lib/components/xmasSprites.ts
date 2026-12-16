/**
 * The X-Mas corner scene's pixel sprites (lib/components/Presents.svelte): where each goes, in scene units (one unit one
 * pixel; the scene runs from x -300 to 742 and y -40 to 112), and how many frames its picture holds side by side.
 * Written by tools/xmas-sprites.mjs: change the drawing there and run it again, not this file.
 */
export const XMAS_SPRITES = {
	sleighBack: { src: '/assets/xmas/sleigh-back.png', x: -296, y: 34, w: 100, h: 66, frames: 1 },
	santa: { src: '/assets/xmas/santa.png', x: -275, y: 16, w: 40, h: 56, frames: 1 },
	sleighFront: { src: '/assets/xmas/sleigh-front.png', x: -294, y: 41, w: 72, h: 50, frames: 1 },
	bell: { src: '/assets/xmas/bell.png', x: -229, y: 65, w: 13, h: 11, frames: 4 },
	reindeer: { src: '/assets/xmas/reindeer.png', x: -210, y: 37, w: 58, h: 65, frames: 1 },
	reindeerHead: { src: '/assets/xmas/reindeer-head.png', x: -171, y: 9, w: 37, h: 42, frames: 3 },
	tree: { src: '/assets/xmas/tree.png', x: -141, y: -9, w: 58, h: 112, frames: 2 },
	snowmanArm: { src: '/assets/xmas/snowman-arm.png', x: -25, y: 28, w: 26, h: 26, frames: 4 },
	snowman: { src: '/assets/xmas/snowman.png', x: -77, y: -5, w: 62, h: 114, frames: 1 },
	presents: { src: '/assets/xmas/presents.png', x: 11, y: 13, w: 110, h: 88, frames: 1 },
	presentBlue: { src: '/assets/xmas/present-blue.png', x: 107, y: 49, w: 46, h: 52, frames: 1 },
	smoke: { src: '/assets/xmas/smoke.png', x: 209, y: 26, w: 8, h: 8, frames: 1 },
	house: { src: '/assets/xmas/house.png', x: 160, y: 30, w: 72, h: 71, frames: 2 },
	ground: { src: '/assets/xmas/ground.png', x: -301, y: 71, w: 1044, h: 43, frames: 1 },
	penguin: { src: '/assets/xmas/penguin.png', x: 265, y: 43, w: 37, h: 46, frames: 1 },
	globe: { src: '/assets/xmas/globe.png', x: 313, y: 27, w: 38, h: 46, frames: 10 },
	rinkBack: { src: '/assets/xmas/rink-back.png', x: 357, y: 37, w: 130, h: 80, frames: 1 },
	skater: { src: '/assets/xmas/skater.png', x: 372, y: -16, w: 44, h: 101, frames: 1 },
	rinkFront: { src: '/assets/xmas/rink-front.png', x: 357, y: 72, w: 130, h: 39, frames: 1 },
	fighterLeft: { src: '/assets/xmas/fighter-left.png', x: 508, y: 2, w: 29, h: 99, frames: 2 },
	fighterRight: { src: '/assets/xmas/fighter-right.png', x: 603, y: 2, w: 29, h: 99, frames: 2 },
	fortLeft: { src: '/assets/xmas/fort-left.png', x: 504, y: 85, w: 35, h: 16, frames: 1 },
	fortRight: { src: '/assets/xmas/fort-right.png', x: 601, y: 85, w: 35, h: 16, frames: 1 },
	snowball: { src: '/assets/xmas/snowball.png', x: 529, y: 9, w: 9, h: 8, frames: 1 },
	splatLeft: { src: '/assets/xmas/splat-left.png', x: 511, y: 76, w: 21, h: 12, frames: 1 },
	splatRight: { src: '/assets/xmas/splat-right.png', x: 608, y: 76, w: 21, h: 12, frames: 1 },
	builtSnowman: { src: '/assets/xmas/built-snowman.png', x: 693, y: 32, w: 39, h: 69, frames: 4 },
	builder: { src: '/assets/xmas/builder.png', x: 667, y: 2, w: 40, h: 99, frames: 3 }
} as const;

export type XmasSprite = keyof typeof XMAS_SPRITES;
