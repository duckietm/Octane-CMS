import drama from './drama.json';
import island from './island.json';

/**
 * Lost Monkey's pictures (from the hotel client): the island's atlas (lm-island.png, its pieces in island.json as
 * name → [x, y, w, h]), the coins of Copy Writer (lm-coins.png: rows X, Y, Z, A, B; dark, lit, glowing) and the things of Banana
 * Drama (lm-drama.png, its pieces in drama.json).
 *
 * An atlas's version is the start of its picture's sha1 and goes in the picture's address, so a browser never cuts a
 * sheet it kept from before with the frames of a new one (a test checks that the two match).
 */
interface Atlas {
	version: string;
	width: number;
	height: number;
	frames: Record<string, [number, number, number, number]>;
}

const ATLAS = island as unknown as Atlas;
const DRAMA = drama as unknown as Atlas;

export const COIN_W = 107;
export const COIN_H = 98;
const COIN_ROWS = 'XYZAB';

export type Anchor = 'bottom' | 'centre' | 'none';

export const hasPiece = (name: string) => name in ATLAS.frames;

export const pieceSize = (name: string): [number, number] => {
	const frame = ATLAS.frames[name];
	return frame ? [frame[2], frame[3]] : [0, 0];
};

/** The style of a piece of an atlas, its bottom middle at (x, y) unless anchor says otherwise. */
const cut = (atlas: Atlas, picture: string, name: string, x: number, y: number, scale: number, anchor: Anchor): string => {
	const frame = atlas.frames[name];
	if (!frame) return 'display: none';

	const [fx, fy, w, h] = frame;
	const left = anchor === 'none' ? x : x - (w * scale) / 2;
	const top = anchor === 'bottom' ? y - h * scale : anchor === 'centre' ? y - (h * scale) / 2 : y;
	const place = anchor === 'none' && x === 0 && y === 0 ? 'position: relative;' : `left: ${left}px; top: ${top}px;`;

	return `${place} width: ${w * scale}px; height: ${h * scale}px; background-image: url('${picture}'); background-size: ${atlas.width * scale}px ${atlas.height * scale}px; background-position: ${-fx * scale}px ${-fy * scale}px`;
};

/** The pictures of a copy of the assets (/assets/games/lostmonkey by default). */
export const lostMonkeySheet = (assets: string) => ({
	/** The style of a piece of the island's atlas, its bottom middle at (x, y) unless anchor says otherwise. */
	piece(name: string, x = 0, y = 0, scale = 1, anchor: Anchor = 'bottom'): string {
		return cut(ATLAS, `${assets}/lm-island.png?v=${ATLAS.version}`, name, x, y, scale, anchor);
	},

	/** The style of a thing of Banana Drama (bd_banana, bd_bomb…), the same way. */
	drama(name: string, x = 0, y = 0, scale = 1, anchor: Anchor = 'bottom'): string {
		return cut(DRAMA, `${assets}/lm-drama.png?v=${DRAMA.version}`, name, x, y, scale, anchor);
	},

	/** The style of a coin of Copy Writer: state 0 dark, 1 lit, 2 glowing. */
	coin(letter: string, state: number, scale = 1): string {
		const row = Math.max(0, COIN_ROWS.indexOf(letter));
		return `width: ${COIN_W * scale}px; height: ${COIN_H * scale}px; background-image: url('${assets}/lm-coins.png'); background-size: ${COIN_W * 3 * scale}px ${COIN_H * 5 * scale}px; background-position: ${-state * COIN_W * scale}px ${-row * COIN_H * scale}px`;
	}
});

export type LostMonkeySheet = ReturnType<typeof lostMonkeySheet>;
