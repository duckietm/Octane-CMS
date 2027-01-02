import { deflateSync } from 'node:zlib';
import { encodePng, type RgbaImage } from './png';

/** What the imager's tests draw with. */

/** A solid w x h sprite sheet in one colour. */
export const solid = (width: number, height: number, rgba: [number, number, number, number]): RgbaImage => {
	const data = new Uint8Array(width * height * 4);
	for (let i = 0; i < data.length; i += 4) data.set(rgba, i);
	return { width, height, data };
};

/** A .hab bundle as Habbo's converter writes it: header, zlib index, data section. */
export const hab = (name: string, entries: { name: string; bytes: Buffer }[]): Buffer => {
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

/** A clothes library with a 4 x 6 sprite per asset name, each in its own colour; `sources` borrow another's sprite. */
export const clothes = (name: string, assets: Record<string, [number, number, number]>, sources: Record<string, string> = {}): Buffer => {
	const names = Object.keys(assets);
	const sheet = solid(4, 6 * names.length, [0, 0, 0, 255]);
	const frames: Record<string, { frame: { x: number; y: number; w: number; h: number } }> = {};
	names.forEach((asset, index) => {
		for (let i = 0; i < 24; i++) sheet.data.set([...assets[asset], 255], (index * 24 + i) * 4);
		frames[`${name}_${asset}`] = { frame: { x: 0, y: index * 6, w: 4, h: 6 } };
	});
	const placed: Record<string, { x: number; y: number; source?: string }> = Object.fromEntries(names.map((asset) => [asset, { x: -20, y: 60 }]));
	for (const [asset, source] of Object.entries(sources)) placed[asset] = { x: -20, y: 60, source };
	const manifest = { documentClass: name, assets: placed, spritesheet: { frames, meta: { image: `${name}.png` } } };
	return hab(name, [{ name: `${name}.json`, bytes: Buffer.from(JSON.stringify(manifest)) }, { name: `${name}.png`, bytes: encodePng(sheet) }]);
};
