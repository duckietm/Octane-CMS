import pet from './pet.json';

/**
 * The monkey of the island as the hotel's pet "monkey" (its .hab bundle, the one Octane's renderer uses): eight
 * directions, its postures (std, mv, eat, slp…) and gestures (the needs over its head). Its pictures are in
 * lm-pet.png, size 64 only; the frames above `paletted` are grey and take a colour from one of the pet's palettes, the
 * same way the renderer colours them (a pixel's green picks the colour), the rest (gestures, shadow) as they are.
 *
 * Frame names are `{layer}_{direction}_{id}`: layer a the body, b the gesture, sd the shadow. A frame is
 * [x, y, w, h, left, top, flipped]: where it is on the sheet, and where its top left goes from the monkey's feet.
 */
interface PetPosture {
	repeat: number;
	loop: boolean;
	frames: number[];
	/** The posture that follows when this one has played (a transition, slp-in to slp). */
	then?: string;
}

interface PetData {
	version: string;
	width: number;
	height: number;
	paletted: number;
	foot: number;
	used: number[];
	palettes: string[];
	frames: Record<string, [number, number, number, number, number, number, number]>;
	postures: Record<string, PetPosture>;
	gestures: Record<string, number>;
}

export const PET = pet as unknown as PetData;

/** The pet's animations count in ticks of the hotel's 24 frames a second. */
const TICK_MS = 1000 / 24;

/** The monkey's colours are the pet's palettes (the nine colours to choose from are its first nine). */
export const PET_COLOURS = PET.palettes.length;

export type PetDirection = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** The direction of a move on the screen (y down): 1 is right, 3 towards you, 5 left, 7 away, the others between. */
export const petDirection = (dx: number, dy: number): PetDirection => (((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 1) % 8) + 8) % 8 as PetDirection;

/** A posture by name, std when there is none such. */
export const petPosture = (name: string): PetPosture => PET.postures[name] ?? PET.postures.std;

/** How long a posture that does not loop plays, in ms. */
export const petPostureMs = (name: string) => {
	const posture = petPosture(name);
	return posture.frames.length * posture.repeat * TICK_MS;
};

/** The frame of a posture so long after it started; one that does not loop stays on its last frame. */
export const petFrame = (name: string, ms: number): number => {
	const posture = petPosture(name);
	const index = Math.floor(Math.max(0, ms) / TICK_MS / posture.repeat);
	return posture.frames[posture.loop ? index % posture.frames.length : Math.min(index, posture.frames.length - 1)];
};

/** The style of a frame (by name; none when the pet has no such frame), its feet at (0, 0). */
export const petPiece = (picture: string, name: string, scale: number): string | null => {
	const frame = PET.frames[name];
	if (!frame) return null;
	const [x, y, w, h, left, top, flipped] = frame;
	return `left: ${left * scale}px; top: ${(top - PET.foot) * scale}px; width: ${w * scale}px; height: ${h * scale}px; background-image: url('${picture}'); background-size: ${PET.width * scale}px ${PET.height * scale}px; background-position: ${-x * scale}px ${-y * scale}px${flipped ? '; transform: scaleX(-1)' : ''}`;
};

const sheets = new Map<string, Promise<string>>();

/**
 * The pet's sheet in a colour: coloured once in the browser (a blob kept for the page's life); the grey sheet as long
 * as it cannot be (no canvas).
 */
export const petSheet = (assets: string, colour: number): Promise<string> => {
	const plain = `${assets}/lm-pet.png?v=${PET.version}`;
	const palette = PET.palettes[((colour % PET_COLOURS) + PET_COLOURS) % PET_COLOURS];
	const key = `${plain}#${palette}`;
	let sheet = sheets.get(key);

	if (!sheet) {
		sheet = new Promise<string>((resolve) => {
			if (typeof document === 'undefined') return resolve(plain);
			const image = new Image();
			image.onerror = () => resolve(plain);
			image.onload = () => {
				const canvas = document.createElement('canvas');
				canvas.width = PET.width;
				canvas.height = PET.height;
				const context = canvas.getContext('2d', { willReadFrequently: true });
				if (!context) return resolve(plain);
				context.drawImage(image, 0, 0);

				// The colour of each grey: the palette's colours in the order of PET.used.
				const table = new Uint8Array(256 * 3);
				PET.used.forEach((grey, index) => {
					for (let channel = 0; channel < 3; channel++) table[grey * 3 + channel] = parseInt(palette.slice(index * 6 + channel * 2, index * 6 + channel * 2 + 2), 16);
				});
				const pixels = context.getImageData(0, 0, PET.width, PET.paletted);
				const data = pixels.data;
				for (let i = 0; i < data.length; i += 4) {
					if (!data[i + 3]) continue;
					const grey = data[i + 1] * 3;
					data[i] = table[grey];
					data[i + 1] = table[grey + 1];
					data[i + 2] = table[grey + 2];
				}
				context.putImageData(pixels, 0, 0);
				canvas.toBlob((blob) => resolve(blob ? URL.createObjectURL(blob) : plain));
			};
			image.src = plain;
		});
		sheets.set(key, sheet);
	}

	return sheet;
};
