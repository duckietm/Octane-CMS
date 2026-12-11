import { describe, expect, it } from 'vitest';
import { framesOf, readAtlas } from './sprites';

describe('sprite atlas', () => {
	it('reads frames, the picture next to it and animations', () => {
		const sheet = readAtlas({ image: 'sprites.webp', width: 100, height: 50, frames: { a_1: [0, 0, 10, 10, 0, 0], a_2: [10, 0, 10, 10], a_4: [20, 0, 10, 10], bad: [1, 2], zero: [0, 0, 0, 5] } }, '/assets/x');
		expect(sheet?.url).toBe('/assets/x/sprites.webp');
		expect(sheet?.frames.get('a_2')).toEqual({ x: 10, y: 0, w: 10, h: 10, ax: 0, ay: 0 });
		expect(sheet?.frames.get('a_1')).toEqual({ x: 0, y: 0, w: 10, h: 10, ax: 0, ay: 0 });
		expect(sheet?.frames.has('bad')).toBe(false);
		expect(sheet?.frames.has('zero')).toBe(false);
		expect(framesOf(sheet, 'a_')).toEqual(['a_1', 'a_2']);
		expect(framesOf(null, 'a_')).toEqual([]);
	});

	it('only takes a plain file name for the picture', () => {
		expect(readAtlas({ image: 'https://evil.example/x.png', width: 1, height: 1, frames: { a: [0, 0, 1, 1] } }, '/b')?.url).toBe('/b/sprites.png');
		expect(readAtlas({ image: '../x.png', width: 1, height: 1, frames: { a: [0, 0, 1, 1] } }, '/b')?.url).toBe('/b/sprites.png');
	});

	it('refuses what is not an atlas', () => {
		expect(readAtlas(null, '/b')).toBeNull();
		expect(readAtlas({ width: 1, height: 1, frames: {} }, '/b')).toBeNull();
		expect(readAtlas({ frames: { a: [0, 0, 1, 1] } }, '/b')).toBeNull();
	});

	it('reads the bundled Fast Food sheet', async () => {
		const { readFile } = await import('node:fs/promises');
		const sheet = readAtlas(JSON.parse(await readFile('static/assets/games/fastfood/sprites.json', 'utf8')), '/assets/games/fastfood');
		for (const name of ['soup_2', 'pizza_3', 'burger_2', 'cake_3', 'parachute_open_2', 'L5_parachute_open_2', 'L10_parachute_open_2', 'L15_parachute_open_2', 'pu_big_parachute', 'missile', 'shield_small']) expect(sheet?.frames.has(name), name).toBe(true);
		expect(framesOf(sheet, 'cake_crash_')).toHaveLength(11);
		expect(framesOf(sheet, 'explosion_')).toHaveLength(11);
	});
});
