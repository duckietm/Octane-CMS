import { describe, expect, it } from 'vitest';
import { LidoRipples, lidoSplashPicture } from './lidoDivingWater';

const bather = (x: number, y: number, moving = false, id = 1) => ({ id, x, y, depth: 0, moving });

describe('the ripples of Lido Diving', () => {
	it('gives rings around who floats still, and only a trail behind who swims', () => {
		const water = new LidoRipples();
		for (let now = 0; now < 4000; now += 16) water.take([bather(100, 100)], null, now);
		expect(water.ripples.length).toBeGreaterThan(0);
		expect(water.ripples.every((each) => each.kind === 'ring')).toBe(true);

		for (let now = 4000; now < 7000; now += 16) water.take([bather(100 + (now - 4000) / 20, 100, true)], null, now);
		expect(water.ripples.length).toBeGreaterThan(3);
		expect(water.ripples.every((each) => each.kind === 'wake' && each.a === 1 && each.b === 0)).toBe(true);
	});

	it('splashes for who goes in or comes out, not for who was there when the picture opened', () => {
		const water = new LidoRipples();
		water.take([bather(100, 100)], null, 0);
		expect(water.splashes).toEqual([]);
		water.take([bather(100, 100), bather(200, 120, true, 2)], null, 16);
		expect(water.splashes.map(({ x }) => x)).toEqual([200]);
		water.take([bather(200, 120, true, 2)], null, 32);
		expect(water.splashes.map(({ x }) => x)).toEqual([200, 100]);
		expect(lidoSplashPicture(water.splashes[1], 32)).toBe(0);
		expect(lidoSplashPicture(water.splashes[1], 5000)).toBeNull();

		// Away in another tab: who came in meanwhile did not jump in now.
		water.take([bather(200, 120, false, 2), bather(300, 100, false, 3)], null, 60000);
		expect(water.splashes).toEqual([]);
	});

	it('makes the waves of a dive once, without a small splash for the diver', () => {
		const water = new LidoRipples();
		const dive = { id: 9, userId: 3, x: 300, y: 300, at: 100 };
		water.take([], null, 84);
		for (let now = 100; now < 1000; now += 16) water.take(now < 400 ? [] : [bather(300, 300, false, 3)], dive, now);
		expect(water.ripples.filter((each) => each.b > 50)).toHaveLength(5);
		expect(water.splashes).toEqual([]);
	});

	it('never keeps more ripples than can be seen', () => {
		const water = new LidoRipples();
		for (let now = 0; now < 5000; now += 16) water.take(Array.from({ length: 40 }, (_, id) => bather(now / 10 + id, 100, true, id)), null, now);
		expect(water.ripples.length).toBeLessThanOrEqual(160);
		for (let now = 5000; now < 9000; now += 16) water.take([], null, now);
		expect(water.ripples).toEqual([]);
	});
});
