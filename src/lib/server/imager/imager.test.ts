import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { figureString, parseFigure } from './figure';
import { FigureData, FigureMap } from './figureData';
import { readHab } from './hab';
import { FigureLibrary } from './library';
import { parseQuery, queryKey, QueryError } from './params';
import { decodePng, encodeApng, encodePng, type RgbaImage } from './png';
import { drawAvatar } from './draw';
import { EffectAnimation, EffectMap } from './effects';
import { compose, librariesFor, placeSprites } from './render';
import { double, halve } from './scale';
import { AvatarStructure } from './structure';

/** A solid w x h sprite sheet in one colour. */
const solid = (width: number, height: number, rgba: [number, number, number, number]): RgbaImage => {
	const data = new Uint8Array(width * height * 4);
	for (let i = 0; i < data.length; i += 4) data.set(rgba, i);
	return { width, height, data };
};

/** A .hab bundle as Habbo's converter writes it: header, zlib index, data section. */
const hab = (name: string, entries: { name: string; bytes: Buffer }[]): Buffer => {
	let offset = 0;
	const stored = entries.map((entry) => {
		const compressed = deflateSync(entry.bytes);
		const item = { name: entry.name, mimeType: entry.name.endsWith('.png') ? 'image/png' : 'application/json', offset, storedLength: compressed.length, originalLength: entry.bytes.length, compression: 'deflate' };
		offset += compressed.length;
		return { item, compressed };
	});
	const index = Buffer.from(JSON.stringify({ format: 'hab', version: 1, name, entries: stored.map((entry) => entry.item) }));
	const indexStored = deflateSync(index);
	const header = Buffer.alloc(20);
	header.write('HAB\0', 0, 'latin1');
	header.writeUInt16LE(1, 4);
	header.writeUInt32LE(indexStored.length, 8);
	header.writeUInt32LE(index.length, 12);
	header.writeUInt32LE(offset, 16);
	return Buffer.concat([header, indexStored, ...stored.map((entry) => entry.compressed)]);
};

/**
 * A test library: a 4 x 6 white body (bd 1) and a 2 x 2 white hat (ha 7), both at known offsets, for every direction
 * the figure is drawn in (0-3 and 7; 4-6 are mirrors).
 */
const testLibrary = () => {
	const sheet = solid(8, 8, [255, 255, 255, 255]);
	const assets: Record<string, { x: number; y: number }> = {};
	const frames: Record<string, { frame: { x: number; y: number; w: number; h: number } }> = {};
	for (const direction of [0, 1, 2, 3, 7]) {
		assets[`h_std_bd_1_${direction}_0`] = { x: -20, y: 60 };
		frames[`test_lib_h_std_bd_1_${direction}_0`] = { frame: { x: 0, y: 0, w: 4, h: 6 } };
		assets[`h_std_ha_7_${direction}_0`] = { x: -24, y: 70 };
		frames[`test_lib_h_std_ha_7_${direction}_0`] = { frame: { x: 4, y: 0, w: 2, h: 2 } };
	}
	const manifest = { documentClass: 'test_lib', assets, spritesheet: { frames, meta: { image: 'test_lib.png' } } };
	return new FigureLibrary(hab('test_lib', [{ name: 'test_lib.json', bytes: Buffer.from(JSON.stringify(manifest)) }, { name: 'test_lib.png', bytes: encodePng(sheet) }]));
};

const figureData = new FigureData({
	palettes: [{ id: 1, colors: [{ id: 5, hexCode: 'FF8000' }] }],
	setTypes: [
		{ type: 'hd', paletteId: 1, sets: [{ id: 180, parts: [{ id: 1, type: 'bd', index: 0, colorindex: 1 }] }] },
		{ type: 'ha', paletteId: 1, sets: [{ id: 1001, parts: [{ id: 7, type: 'ha', index: 0, colorindex: 0 }], hiddenLayers: [{ partType: 'bd' }] }] }
	]
});
const figureMap = new FigureMap({ libraries: [{ id: 'test_lib', revision: 3, parts: [{ id: 1, type: 'bd' }, { id: 7, type: 'ha' }] }, { id: '../evil', parts: [{ id: 9, type: 'ch' }] }] });
const structure = new AvatarStructure();

const draw = (figureText: string, direction = 2) => {
	const figure = parseFigure(figureText)!;
	const { sprites } = placeSprites({ figure, direction, headDirection: direction, actions: [], headOnly: false, frame: 0 }, { structure, figureData, figureMap, libraries: [testLibrary()] });
	return compose(sprites, 64, 110, 33, 100);
};

const pixel = (image: RgbaImage, x: number, y: number) => [...image.data.subarray((y * image.width + x) * 4, (y * image.width + x) * 4 + 4)];
const opaque = (image: RgbaImage) => {
	const points: [number, number][] = [];
	for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) if (image.data[(y * image.width + x) * 4 + 3]) points.push([x, y]);
	return points;
};

describe('png', () => {
	it('reads back what it writes', () => {
		const image = solid(3, 2, [10, 20, 30, 200]);
		image.data.set([1, 2, 3, 4], 8);
		expect(decodePng(encodePng(image))).toEqual(image);
	});

	it('refuses what is not a PNG or too large', () => {
		expect(() => decodePng(Buffer.from('not a png at all, just some text here'))).toThrow();
		const png = encodePng(solid(1, 1, [0, 0, 0, 255]));
		png.writeUInt32BE(100_000, 16);
		expect(() => decodePng(png)).toThrow();
	});
});

describe('hab bundles', () => {
	it('reads the entries and refuses damaged files', () => {
		const bundle = hab('x', [{ name: 'x.json', bytes: Buffer.from('{}') }]);
		expect(readHab(bundle).entries[0].bytes.toString()).toBe('{}');
		expect(() => readHab(Buffer.from('HAB\0nonsense'))).toThrow();
		expect(() => readHab(bundle.subarray(0, bundle.length - 2))).toThrow();
		const wrong = Buffer.from(bundle);
		wrong.write('ZIP', 0, 'latin1');
		expect(() => readHab(wrong)).toThrow();
	});
});

describe('figure strings', () => {
	it('reads parts, the last of a type winning', () => {
		const figure = parseFigure('hd-180-1.ch-210-66-80.hd-185-2')!;
		expect(figureString(figure)).toBe('ch-210-66-80.hd-185-2');
	});

	it('refuses anything that is not a figure', () => {
		for (const bad of ['', 'hd', 'hd-x-1', '.', 'HD-180-1', 'hd-x', '../hd-180-1', `hd-180-1.${'a'.repeat(600)}`, Array.from({ length: 30 }, (_, i) => `h${String.fromCharCode(97 + (i % 26))}-1`).join('.')]) {
			expect(parseFigure(bad), bad).toBeNull();
		}
	});

	it('leaves out what it cannot read of a look, not the whole look', () => {
		const read = (text: string) => figureString(parseFigure(text)!);
		expect(read('hr-100-.hd-180-7.ch-215-66.')).toBe('hr-100.hd-180-7.ch-215-66');
		expect(read('hd-180-7.ch-210--80.lg-270-undefined')).toBe('hd-180-7.ch-210-0-80.lg-270');
		expect(read('hd-180-7.ch--66.undefined.HR-1-1.xx/../y-1-1')).toBe('hd-180-7');
		expect(read('hd-180-1/...ch-1-2-3-4-5-6')).toBe('hd-180.ch-1-2-3-4-5');
	});

	it('only takes plain library names from the figure map', () => {
		expect(figureMap.getLibrary('bd', 1)?.name).toBe('test_lib');
		expect(figureMap.getLibrary('ch', 9)).toBeNull();
	});
});

describe('animated png', () => {
	it('writes every frame, looping, and reads back as its first frame', () => {
		const frame = (value: number): RgbaImage => ({ width: 2, height: 1, data: new Uint8Array([value, 0, 0, 255, 0, value, 0, 255]) });
		const apng = encodeApng([frame(10), frame(20)], 100);
		const actl = apng.indexOf('acTL');
		expect(actl).toBeGreaterThan(0);
		expect(apng.readUInt32BE(actl + 4)).toBe(2);
		expect(apng.readUInt32BE(actl + 8)).toBe(0);
		expect(apng.includes('fdAT')).toBe(true);
		expect([...decodePng(apng).data]).toEqual([...frame(10).data]);
		expect(encodeApng([frame(10)], 100).includes('acTL')).toBe(false);
	});
});

describe('query', () => {
	const query = (text: string) => parseQuery(new URLSearchParams(text));

	it('reads Habbo parameters with Habbo defaults', () => {
		const q = query('figure=hd-180-1&gesture=sml&action=wav,crr=3&size=l&headonly=1');
		expect(q).toMatchObject({ direction: 2, headDirection: 2, size: 'l', headOnly: true, frame: null });
		expect(query('figure=hd-180-1&action=wav&frame=1').frame).toBe(1);
		expect(q.actions).toEqual([{ state: 'wave', parameter: '' }, { state: 'cri', parameter: '3' }, { state: 'sml', parameter: '' }]);
		expect(query('figure=hd-180-1&direction=4').headDirection).toBe(4);
		expect(query('user=Boss').user).toBe('Boss');
	});

	it('draws an empty or unreadable figure as the placeholder', () => {
		for (const text of ['figure=', 'figure=xx']) expect(figureString(query(text).figure!), text).toBe('hd-180-14.lg-270-63');
		// One part that cannot be read costs that part only, and its text goes nowhere.
		expect(figureString(parseQuery(new URLSearchParams('figure=hd-1-1.%3Cscript%3E')).figure!)).toBe('hd-1-1');
	});

	it('gives the same key whatever else is in the address', () => {
		const a = query('figure=hd-180-1.&direction=3&size=b&utm=1');
		const b = query('figure=hd-180-1&direction=3&size=n');
		expect(queryKey(a, a.figure!)).toBe(queryKey(b, b.figure!));
	});

	it('refuses what it does not understand', () => {
		for (const bad of ['', 'user=', 'figure=hd-180-1&user=x', 'figure=hd-180-1&direction=8', 'figure=hd-180-1&direction=-1', 'figure=hd-180-1&gesture=dance', 'figure=hd-180-1&action=fly', 'figure=hd-180-1&action=crr=abc', 'figure=hd-180-1&action=wav=1', 'figure=hd-180-1&size=xl', 'figure=hd-180-1&frame=999', 'figure=hd-180-1&effect=abc', 'figure=hd-180-1&dance=12', 'figure=hd-180-1&img_format=svg', 'user=a/b', 'figure=hd-180-1&action=std,std,std,std,std,std']) {
			expect(() => query(bad), bad).toThrow(QueryError);
		}
	});
});

describe('drawing', () => {
	it('places a part at its offset in its palette colour', () => {
		const image = draw('hd-180-5');
		// Offset (-20, 60): drawn from (33 + 20 - 33, 100 - 60) = (20, 40), 4 x 6, white multiplied by FF8000.
		expect(opaque(image)).toHaveLength(24);
		expect(pixel(image, 20, 40)).toEqual([255, 128, 0, 255]);
		expect(pixel(image, 23, 45)).toEqual([255, 128, 0, 255]);
		expect(pixel(image, 24, 45)[3]).toBe(0);
	});

	it('mirrors directions 4-6 around the avatar', () => {
		const right = opaque(draw('hd-180-5', 2));
		const left = opaque(draw('hd-180-5', 4));
		expect(left).toHaveLength(right.length);
		const xs = (points: [number, number][]) => points.map(([x]) => x);
		// Direction 2 draws it at x 20 (offset -13); mirrored it ends at -(-13) - 4 = 9 from the origin: x 42.
		expect(Math.min(...xs(right))).toBe(20);
		expect(Math.min(...xs(left))).toBe(42);
		expect(Math.max(...xs(left)) - Math.min(...xs(left))).toBe(Math.max(...xs(right)) - Math.min(...xs(right)));
	});

	it('hides the layers a set hides, leaves out unknown sets and does not colour uncoloured parts', () => {
		const image = draw('hd-180-5.ha-1001-5.ch-999-1');
		expect(opaque(image)).toHaveLength(4);
		expect(pixel(image, 24, 30)).toEqual([255, 255, 255, 255]);
	});

	it('lists the libraries a figure needs, never one outside the figure map', () => {
		const names = librariesFor(parseFigure('hd-180-5.ha-1001-1.ch-9-1')!, [], { structure, figureData, figureMap }).map((ref) => ref.name);
		expect(names).toEqual(['test_lib', 'hh_human_face']);
	});
});

describe('trimmed sprite sheets', () => {
	/**
	 * The same 6 x 8 body sprite, once whole and once trimmed by the packer to its 2 x 3 visible pixels (at 3, 4): both
	 * must draw the same, unmirrored and mirrored. (Habbo's converted libraries are trimmed: hair was drawn too high.)
	 */
	const library = (trimmed: boolean) => {
		const sheet = trimmed ? solid(2, 3, [200, 40, 40, 255]) : (() => {
			const image = solid(6, 8, [0, 0, 0, 0]);
			for (let y = 4; y < 7; y++) for (let x = 3; x < 5; x++) image.data.set([200, 40, 40, 255], (y * 6 + x) * 4);
			image.data.set([200, 40, 40, 255], (4 * 6 + 3) * 4);
			return image;
		})();
		if (trimmed) sheet.data.set([10, 200, 10, 255], 0);
		else sheet.data.set([10, 200, 10, 255], (4 * 6 + 3) * 4);
		const assets: Record<string, { x: number; y: number }> = {};
		const frames: Record<string, object> = {};
		for (const direction of [0, 1, 2, 3, 7]) {
			assets[`h_std_bd_1_${direction}_0`] = { x: -20, y: 60 };
			frames[`test_lib_h_std_bd_1_${direction}_0`] = trimmed
				? { frame: { x: 0, y: 0, w: 2, h: 3 }, rotated: false, trimmed: true, spriteSourceSize: { x: 3, y: 4, w: 2, h: 3 }, sourceSize: { w: 6, h: 8 } }
				: { frame: { x: 0, y: 0, w: 6, h: 8 }, rotated: false, trimmed: false, spriteSourceSize: { x: 0, y: 0, w: 6, h: 8 }, sourceSize: { w: 6, h: 8 } };
		}
		const manifest = { documentClass: 'test_lib', assets, spritesheet: { frames, meta: { image: 'test_lib.png' } } };
		return new FigureLibrary(hab('test_lib', [{ name: 'test_lib.json', bytes: Buffer.from(JSON.stringify(manifest)) }, { name: 'test_lib.png', bytes: encodePng(sheet) }]));
	};
	const render = (trimmed: boolean, direction: number) => {
		const { sprites } = placeSprites({ figure: parseFigure('hd-180-1')!, direction, headDirection: direction, actions: [], headOnly: false, frame: 0 }, { structure, figureData, figureMap, libraries: [library(trimmed)] });
		return compose(sprites, 64, 110, 33, 100);
	};

	it('draws a trimmed sprite where the whole one would be', () => {
		for (const direction of [2, 4]) {
			const whole = render(false, direction);
			expect(opaque(whole).length, `direction ${direction}`).toBe(6);
			expect(render(true, direction), `direction ${direction}`).toEqual(whole);
		}
	});
});

describe('sizes', () => {
	it('doubles exactly and halves to half the size', () => {
		const image = solid(3, 3, [0, 0, 0, 255]);
		expect(double(image).width).toBe(6);
		expect(pixel(double(image), 5, 5)).toEqual([0, 0, 0, 255]);
		expect(halve(solid(64, 110, [200, 100, 50, 255]))).toMatchObject({ width: 32, height: 55 });
	});
});

describe('effects', () => {
	/** An effect library: a 6 x 2 red board (member "board") and the animation given. */
	const effectLibrary = (animation: object) => {
		const sheet = solid(6, 2, [255, 0, 0, 255]);
		const manifest = {
			documentClass: 'fx_lib',
			assets: { h_board_0_0: { x: -10, y: -5 } },
			spritesheet: { frames: { fx_lib_h_board_0_0: { frame: { x: 0, y: 0, w: 6, h: 2 } } }, meta: { image: 'fx_lib.png' } },
			animations: { 'fx.4': { name: 'fx.4', ...animation } }
		};
		return new FigureLibrary(hab('fx_lib', [{ name: 'fx_lib.json', bytes: Buffer.from(JSON.stringify(manifest)) }, { name: 'fx_lib.png', bytes: encodePng(sheet) }]));
	};

	const drawWith = (animation: object, frame: number | null, extra: { size?: 's' | 'n' | 'l'; effect?: string } = {}) => {
		const library = effectLibrary(animation);
		const animations = new Map(Object.entries(library.animations ?? {}).map(([name, raw]) => [name, new EffectAnimation(raw, (id) => structure.actionById(id))]));
		return drawAvatar(
			{ figure: parseFigure('hd-180-1')!, direction: 2, headDirection: 2, actions: [{ state: 'fx', parameter: extra.effect ?? '4' }], headOnly: false, frame, size: extra.size ?? 'n' },
			{ structure, figureData, figureMap, libraries: [testLibrary(), library], animations }
		);
	};

	const board = { sprites: [{ id: 'board', member: 'board' }] };

	it('uses an override while the action it replaces runs (ice skating on walking)', () => {
		const animation = new EffectAnimation(
			{ name: 'fx.38', sprites: [{ id: 'avatar' }], overrides: [{ name: 'iceskate', override: 'mv', frames: [{ bodyparts: [{ id: 'torso', action: 'Move', items: [{ id: 'sh', base: 'fx38_1' }] }, { id: 'rightarm', action: 'std' }] }, { bodyparts: [{ id: 'torso', frame: 1, action: 'Move' }] }] }] },
			(id) => structure.actionById(id),
			(state) => structure.actionByState(state)
		);
		expect(animation.overrideFor(['std'])).toBeNull();
		expect(animation.overrideFor(['fx', 'mv'])).toBe('mv');
		expect(animation.frameCount()).toBe(0);
		expect(animation.frameCount('mv')).toBe(2);
		expect(animation.layer(0, 'torso')).toBeNull();
		expect(animation.layer(0, 'torso', 'mv')?.items.get('sh')).toBe('fx38_1');
		expect(animation.layer(0, 'rightarm', 'mv')?.action?.state).toBe('std');
		expect(animation.animatedBodyParts(0, 'mv')).toEqual(['torso', 'rightarm']);
	});

	it('reads the effect map by type and id, with plain library names only', () => {
		const map = new EffectMap({ effects: [{ id: '4', lib: 'Fireworks' }, { id: '1', lib: 'Dance1', type: 'dance' }, { id: '5', lib: '../evil' }, { id: '4', lib: 'FireworksExtra', type: 'fx' }] });
		expect(map.librariesOf('fx.4')).toEqual(['Fireworks', 'FireworksExtra']);
		expect(map.librariesOf('dance.1')).toEqual(['Dance1']);
		expect(map.librariesOf('fx.5')).toEqual([]);
		expect(() => new EffectMap({})).toThrow();
	});

	it('reads effect and dance from the address', () => {
		const q = parseQuery(new URLSearchParams('figure=hd-180-1&effect=004&dance=2'));
		expect(q.actions).toEqual([{ state: 'fx', parameter: '4' }, { state: 'dance', parameter: '2' }]);
		expect(parseQuery(new URLSearchParams('figure=hd-180-1&effect=0')).actions).toEqual([]);
	});

	it('draws the effect sprite where the room puts it, in front of the avatar', () => {
		const [image] = drawWith(board, 0);
		expect(image.width).toBe(64);
		expect(image.height).toBe(110);
		// Asset offset (-10, -5): 10 right of the canvas edge (the feet at x 32 less the room's 32), 5 below the feet.
		expect(pixel(image, 10, 105)).toEqual([255, 0, 0, 255]);
		expect(pixel(image, 15, 106)).toEqual([255, 0, 0, 255]);
		expect(pixel(image, 16, 105)[3]).toBe(0);
	});

	it('draws a sprite with a negative z behind the avatar, and leaves out an effect that is not loaded', () => {
		// Moved onto the body (x 18-23, y 42-43; the body is x 20-23, y 40-45).
		const behind = drawWith({ sprites: [{ id: 'board', member: 'board', directionList: [{ id: 2, dx: 8, dy: -63, dz: -1 }] }] }, 0)[0];
		const inFront = drawWith({ sprites: [{ id: 'board', member: 'board', directionList: [{ id: 2, dx: 8, dy: -63, dz: 1 }] }] }, 0)[0];
		const plain = draw('hd-180-1');
		expect(pixel(plain, 21, 42)[3]).toBe(255);
		expect(pixel(behind, 21, 42)).toEqual(pixel(plain, 21, 42));
		expect(pixel(inFront, 21, 42)).toEqual([255, 0, 0, 255]);
		expect(pixel(behind, 18, 42)).toEqual([255, 0, 0, 255]);
		expect(drawWith(board, 0, { effect: '9' })[0]).toEqual(plain);
	});

	it('grows the canvas for a sprite past its edge', () => {
		const [image] = drawWith({ sprites: [{ id: 'board', member: 'board', directionList: [{ id: 2, dx: -30, dy: 0 }] }] }, 0);
		expect(image.width).toBe(84);
		expect(pixel(image, 0, 105)).toEqual([255, 0, 0, 255]);
		expect(drawWith({ sprites: [{ id: 'board', member: 'board', directionList: [{ id: 2, dx: -30, dy: 0 }] }] }, 0, { size: 's' })[0].width).toBe(42);
	});

	it('moves body parts frame by frame and loops the animation', () => {
		const frames = drawWith({ frames: [{ bodyparts: [{ id: 'torso', action: 'Default', dy: -3 }] }, { bodyparts: [{ id: 'torso', action: 'Default' }] }] }, null);
		expect(frames).toHaveLength(2);
		const plain = opaque(draw('hd-180-1'));
		expect(opaque(frames[1])).toEqual(plain);
		expect(opaque(frames[0])).toEqual(plain.map(([x, y]) => [x, y - 3]).sort((a, b) => a[1] - b[1] || a[0] - b[0]));
	});

	it('tints the avatar, not the effect sprites', () => {
		const [image] = drawWith({ ...board, avatars: [{ ink: 37, foreground: '#FFFFFF', background: '#000000' }] }, 0);
		const plain = draw('hd-180-1');
		const [x, y] = opaque(plain)[0];
		expect(pixel(image, x, y)[3]).toBe(Math.round(pixel(plain, x, y)[3] / 2));
		expect(pixel(image, 10, 105)).toEqual([255, 0, 0, 255]);
	});
});
