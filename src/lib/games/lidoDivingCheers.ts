import type { LidoCheer } from './lidoDiving';

/** The pictures of the cheers, on the buttons and in the balloon over a player's head: a letter for each pixel. */
const COLOURS: Record<string, string> = { k: '#1b2a33', s: '#ffd9a8', o: '#e8a765', y: '#ffc428', w: '#ffffff', r: '#e2483d' };

const PICTURES: Record<LidoCheer, string[]> = {
	clap: [
		'..y....y..y..',
		'...y...y.y...',
		'.............',
		'....kk..kk...',
		'...kssk.kssk.',
		'...kssskksssk',
		'.kkksssskssok',
		'kssksssssksok',
		'.kssssssssook',
		'..kssssssook.',
		'...kssssook..',
		'....kkkkk....'
	],
	wave: [
		'....kk.kk....',
		'...kssksskk..',
		'.y.kssksskssk',
		'y..ksskssksk.',
		'..kksskssssk.',
		'.kssksssssok.',
		'.kssssssssok.',
		'..ksssssssok.',
		'...ksssssok.y',
		'....kssook.y.',
		'....kssok....',
		'.....kkk.....'
	],
	wow: [
		'.....kkk.....',
		'....kyyyk....',
		'....kywyk....',
		'kkkkyywyykkkk',
		'kyyyyyyyyyyyk',
		'.kyykyyykyyk.',
		'..kykyyykyk..',
		'..kyyyyyyyk..',
		'..kyykkkyyk..',
		'.kyyykrkyyyk.',
		'.kyykkykkyyk.',
		'.kkk.kkk.kkk.'
	]
};

export const CHEER_WIDTH = 13;
export const CHEER_HEIGHT = 12;

/** A picture as runs of pixels of one colour: where each starts, how long it is and its colour. */
export const cheerPixels = (cheer: LidoCheer): { x: number; y: number; width: number; colour: string }[] =>
	PICTURES[cheer].flatMap((row, y) => [...row.matchAll(/([a-z])\1*/g)].map((run) => ({ x: run.index, y, width: run[0].length, colour: COLOURS[run[1]] })));
