import { describe, expect, it } from 'vitest';
import { apngFrames } from '#lib/games/apng.ts';
import { decodePng, encodeApng, encodePng, type RgbaImage } from '#lib/server/imager/png.ts';

const plain = (value: number): RgbaImage => ({ width: 5, height: 3, data: new Uint8Array(60).fill(value) });

describe('an animated PNG taken apart', () => {
	it('gives every frame of what the avatar imager draws', () => {
		const pictures = [plain(10), plain(120), plain(255)];
		const frames = apngFrames(new Uint8Array(encodeApng(pictures, 100)));
		expect(frames.map((frame) => decodePng(frame))).toEqual(pictures);
	});

	it('gives a still picture, or something else, as it is', () => {
		const still = new Uint8Array(encodePng(plain(7)));
		expect(apngFrames(still)).toEqual([still]);
		const other = new Uint8Array([1, 2, 3]);
		expect(apngFrames(other)).toEqual([other]);
	});
});
