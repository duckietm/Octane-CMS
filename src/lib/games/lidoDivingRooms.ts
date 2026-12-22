/** The two rooms of the Lido, as the hotel had them: the height of each tile (x: no floor; 7 and up is dry, lower is water) and the furniture. */
export type LidoArea = 'pool' | 'diving';

/** sprite, x, y, z, direction. */
export type LidoFurniture = [sprite: string, x: number, y: number, z: number, direction: number];

export interface LidoRoom {
	/** Where tile (0, 0) is on the room's picture. */
	ox: number;
	oy: number;
	heights: string[];
	furniture: LidoFurniture[];
}

export const LIDO_ROOMS: Record<LidoArea, LidoRoom> = {
	pool: {
		ox: 440,
		oy: 6,
		heights: [
			'',
			'',
			'xxxxxxxxxxxxxxxxx7',
			'xxxxxxxxxxxxxxxxx777',
			'xxxxxxxxxxxxxx7777777',
			'xxxxxxxxxxxxxx77777777',
			'xxxxxxxxxxxxxxx77777777',
			'xxxxxxxxxxxxxxx777777777',
			'xxxxxxxxxxxxxxx7xxx777777',
			'xxxxxxxxxxxxxxx7x777777777',
			'xxxxxxxxxxxxxxx7xxx77777777',
			'xxxxxxxxxxxxxxx7x777777777x7',
			'xxxxxxxxxxxxxxx7xxx7777777777',
			'xxxxxxxxxxxxxxx777777777777',
			'xxxxxxxxxxxxxxx77777777777x2111',
			'xxxxxxxxxxxxxxx7777777777x221111',
			'xxxxxxxxx7777777777777777x2211111',
			'xxxxxxxxx7777777777777777x22211111',
			'xxxxxxxxx7777777777777777x222211111',
			'xxxxxx77777777777777777777x222211111',
			'xxxxxx7777777xx777777777777x222211111',
			'xxxxxx7777777xx77777777777772222111111',
			'xxxxxx777777777777777777777x22221111111',
			'xx7777777777777777777777x322222211111111',
			'77777777777777777777777x33222222111111111',
			'7777777777777777777777x333222222211111111',
			'xx7777777777777777777x333322222222111111',
			'xx7777777777777777777333332222222221111',
			'xx777xxx777777777777733333222222222211',
			'xx777x7x77777777777773333322222222222',
			'xx777x7x7777777777777x33332222222222',
			'xxx77x7x7777777777777xx333222222222',
			'xxxx77777777777777777xxx3222222222',
			'xxxxx777777777777777777xx22222222',
			'xxxxxx777777777777777777x2222222',
			'xxxxxxx777777777777777777222222',
			'xxxxxxxx7777777777777777722222',
			'xxxxxxxxx77777777777777772222',
			'xxxxxxxxxx777777777777777222',
			'xxxxxxxxxxx77777777777777x2',
			'xxxxxxxxxxxx77777777777777',
			'xxxxxxxxxxxxx777777777777',
			'xxxxxxxxxxxxxx7777777777',
			'xxxxxxxxxxxxxxx77777777',
			'xxxxxxxxxxxxxxxx777777',
			'xxxxxxxxxxxxxxxxx7777',
			'xxxxxxxxxxxxxxxxxx77'
		],
		furniture: [
			['umbrella2', 18, 4, 7, 0], ['pool_2sofa2', 18, 5, 7, 2], ['pool_2sofa1', 18, 6, 7, 2], ['umbrella2', 7, 20, 7, 0],
			['pool_chair2', 8, 20, 7, 4], ['umbrella2', 24, 20, 7, 0], ['pool_chair2', 25, 20, 7, 4], ['pool_chair2', 7, 21, 7, 2],
			['pool_table2', 8, 21, 7, 0], ['pool_chair2', 9, 21, 7, 6], ['pool_chair2', 24, 21, 7, 2], ['pool_table2', 25, 21, 7, 0],
			['pool_chair2', 8, 22, 7, 0], ['flower2b', 2, 28, 7, 0], ['flower2a', 2, 29, 7, 0], ['box', 6, 32, 7, 0],
			['flower1', 13, 33, 7, 0], ['pool_chairy', 10, 34, 7, 4], ['umbrellay', 8, 35, 7, 0], ['pool_chairy', 9, 35, 7, 2],
			['pool_tabley', 10, 35, 7, 0], ['pool_chairy', 11, 35, 7, 6], ['umbrellap', 15, 35, 7, 0], ['umbrellao', 21, 35, 7, 0],
			['pool_chairy', 10, 36, 7, 0], ['pool_chairp', 15, 36, 7, 4], ['pool_chairo', 21, 36, 7, 4], ['pool_chairo', 22, 36, 7, 4],
			['pool_chairp', 14, 37, 7, 2], ['pool_tablep', 15, 37, 7, 0], ['pool_chairp', 16, 37, 7, 6], ['pool_tabo', 21, 37, 7, 6],
			['pool_tabo2', 22, 37, 7, 6], ['pool_chairp', 14, 38, 7, 2], ['pool_tablep2', 15, 38, 7, 0], ['pool_chairp', 16, 38, 7, 6],
			['pool_chairo', 21, 38, 7, 0], ['pool_chairo', 22, 38, 7, 0], ['pool_chairp', 15, 39, 7, 0], ['pool_chairg', 20, 41, 7, 4],
			['pool_chairg', 21, 41, 7, 4], ['pool_tablg', 20, 42, 7, 6], ['pool_tablg2', 21, 42, 7, 6], ['umbrellag', 19, 43, 7, 0],
			['pool_chairg', 20, 43, 7, 0], ['pool_chairg', 21, 43, 7, 0], ['poolBooth', 17, 11, 7, 0], ['poolBooth', 17, 9, 7, 0],
			['poolEnter', 20, 28, 7, 0], ['poolExit', 21, 28, 3, 0]
		]
	},
	diving: {
		ox: 200,
		oy: 38,
		heights: [
			'',
			'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx7',
			'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx777',
			'xxxxxxxxxxxxxxxxxx8888888x7xxx77777',
			'xxxxxxxxxxxxxxxxxx8888888x7xxx777777',
			'xxxxxxxxxxxxxxxx88xxxxx77x7x777777777',
			'xxxxxxxxxxxxxxxx88x7777777777777777777',
			'xxxxxxxxxxxxxxxx88x77777777777777777777',
			'xxxxxxxxxxxxxx9988x77777777777777777777',
			'xxxxxxxxxxxxxx9988x7777777777777777777x00',
			'xxxxxxxxxxxxxx9988x777777777777777777x0000',
			'xxxxxxxxxxxxxx9988x7777777x0000000000000000',
			'xxxxxxxxxxxxxx9988x777777x000000000000000000',
			'7777777777xxxx9988777777x0x0000000000000000',
			'x7777777777xxx998877777x000x00000000000000',
			'xx7777777777xx99887777x00000x000000000000',
			'xxx7777777777x9988777x0000000x0000000000',
			'xxxx777777777x777777x00000000x000000000',
			'xxxxx777777777777777000000000x00000000',
			'xxxxxx77777777777777000000000x0000000',
			'xxxxxxx777777x7777770000000000xxxx00',
			'xxxxxxxx77777777777xx0000000000000',
			'xxxxxxxxx777777110000x000000000000',
			'xxxxxxxxxx7x77x1100000x0000000000',
			'xxxxxxxxxxx777x11000000x00000000',
			'xxxxxxxxxxxx771110000000x000000',
			'xxxxxxxxxxxxx111100000000x0000',
			'xxxxxxxxxxxxxx11100000000x000',
			'xxxxxxxxxxxxxxx1100000000x00',
			'xxxxxxxxxxxxxxxx110000000x0',
			'xxxxxxxxxxxxxxxxx110000000',
			'xxxxxxxxxxxxxxxxxx1100000',
			'xxxxxxxxxxxxxxxxxxx11000',
			'xxxxxxxxxxxxxxxxxxxx110',
			'xxxxxxxxxxxxxxxxxxxxx1'
		],
		furniture: [
			['umbrella2', 33, 2, 7, 0], ['pool_2sofa2', 18, 3, 8, 4], ['pool_2sofa1', 19, 3, 8, 4], ['pool_2sofa2', 20, 3, 8, 4],
			['pool_2sofa1', 21, 3, 8, 4], ['pool_2sofa2', 22, 3, 8, 4], ['pool_2sofa1', 23, 3, 8, 4], ['pool_chair2', 33, 3, 7, 4],
			['pool_chair2', 32, 4, 7, 2], ['pool_table2', 33, 4, 7, 0], ['pool_chair2', 34, 4, 7, 6], ['pool_2sofa2', 16, 5, 8, 2],
			['pool_chair2', 33, 5, 7, 0], ['pool_2sofa1', 16, 6, 8, 2], ['pool_2sofa2', 16, 7, 8, 2], ['pool_chair2', 35, 7, 7, 4],
			['flower1', 14, 8, 9, 0], ['pool_2sofa1', 16, 8, 8, 2], ['umbrella2', 33, 8, 7, 0], ['pool_chair2', 34, 8, 7, 2],
			['pool_table2', 35, 8, 7, 0], ['pool_chair2', 36, 8, 7, 6], ['pool_2sofa2', 14, 9, 9, 2], ['pool_2sofa2', 16, 9, 8, 2],
			['pool_chair2', 35, 9, 7, 0], ['pool_2sofa1', 14, 10, 9, 2], ['pool_2sofa1', 16, 10, 8, 2], ['pool_2sofa2', 14, 11, 9, 2],
			['pool_2sofa2', 16, 11, 8, 2], ['pool_2sofa1', 14, 12, 9, 2], ['pool_2sofa1', 16, 12, 8, 2], ['flower2b', 3, 13, 7, 2],
			['flower2a', 4, 13, 7, 2], ['pool_2sofa2', 14, 13, 9, 2], ['pool_2sofa2', 16, 13, 8, 2], ['pool_2sofa1', 14, 14, 9, 2],
			['pool_2sofa1', 16, 14, 8, 2], ['poolLift', 26, 4, 7, 0], ['poolEnter', 17, 21, 7, 0], ['poolExit', 17, 22, 0, 0],
			['poolExit', 20, 19, 0, 0], ['poolEnter', 31, 10, 7, 0], ['poolExit', 31, 11, 0, 0], ['queue_tile2', 21, 9, 7, 0],
			['queue_tile2', 21, 7, 7, 2], ['queue_tile2', 23, 7, 7, 2], ['queue_tile2', 26, 7, 7, 0], ['queue_tile2', 25, 7, 7, 2],
			['queue_tile2', 22, 7, 7, 2], ['queue_tile2', 26, 5, 7, 0], ['queue_tile2', 21, 8, 7, 0], ['queue_tile2', 26, 6, 7, 0],
			['queue_tile2', 24, 7, 7, 2]
		]
	}
};
