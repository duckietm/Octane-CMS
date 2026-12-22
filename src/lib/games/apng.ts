/**
 * An animated PNG taken apart into its pictures, for a canvas: a browser plays an animation in the page, but draws
 * only its first picture on a canvas. Reads what the avatar imager writes (server/imager/png.ts): every frame the size
 * of the whole picture, replacing the one before. Anything else comes back as it is, one picture.
 */

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
	let c = n;
	for (let bit = 0; bit < 8; bit++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
	return c;
});

const chunk = (type: string, body: Uint8Array): Uint8Array => {
	const out = new Uint8Array(body.length + 12);
	const view = new DataView(out.buffer);
	view.setUint32(0, body.length);
	for (let at = 0; at < 4; at++) out[4 + at] = type.charCodeAt(at);
	out.set(body, 8);
	let crc = 0xffffffff;
	for (let at = 4; at < body.length + 8; at++) crc = CRC[(crc ^ out[at]) & 0xff] ^ (crc >>> 8);
	view.setUint32(body.length + 8, (crc ^ 0xffffffff) >>> 0);
	return out;
};

const join = (parts: Uint8Array[]): Uint8Array<ArrayBuffer> => {
	const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
	let at = 0;
	for (const part of parts) {
		out.set(part, at);
		at += part.length;
	}
	return out;
};

/** The pictures of an APNG, each a PNG of its own; a still PNG gives itself. */
export const apngFrames = (bytes: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer>[] => {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	if (SIGNATURE.some((byte, at) => bytes[at] !== byte)) return [bytes];

	let header: Uint8Array | null = null;
	const frames: Uint8Array[][] = [];
	for (let at = 8; at + 12 <= bytes.length; ) {
		const length = view.getUint32(at);
		const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
		const body = bytes.subarray(at + 8, at + 8 + length);
		if (type === 'IHDR') header = body;
		else if (type === 'fcTL') {
			// Only whole pictures: the same width and height as the header says.
			if (!header || body.length < 26 || [4, 5, 6, 7, 8, 9, 10, 11].some((byte) => body[byte] !== header![byte - 4])) return [bytes];
			frames.push([]);
		} else if (type === 'IDAT') frames.at(-1)?.push(body);
		else if (type === 'fdAT') frames.at(-1)?.push(body.subarray(4));
		at += length + 12;
	}

	if (!header || frames.length < 2 || frames.some((data) => !data.length)) return [bytes];
	return frames.map((data) => join([Uint8Array.from(SIGNATURE), chunk('IHDR', header), ...data.map((part) => chunk('IDAT', part)), chunk('IEND', new Uint8Array(0))]));
};
