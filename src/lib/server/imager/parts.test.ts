import { describe, expect, it } from 'vitest';
import { EffectAnimation } from './effects';
import { parseFigure } from './figure';
import { FigureData, FigureMap } from './figureData';
import { clothes } from './fixtures';
import { FigureLibrary } from './library';
import { parseQuery } from './params';
import { librariesFor, placeSprites } from './render';
import { AvatarStructure } from './structure';

const structure = new AvatarStructure();
const figureData = new FigureData({
	palettes: [{ id: 1, colors: [{ id: 5, hexCode: 'FF8000' }] }],
	setTypes: [
		{ type: 'hd', paletteId: 1, sets: [{ id: 180, parts: [{ id: 1, type: 'bd', index: 0, colorindex: 1 }] }] },
		{ type: 'ha', paletteId: 1, sets: [{ id: 1001, parts: [{ id: 7, type: 'ha', index: 0, colorindex: 1 }] }] },
		{ type: 'hr', paletteId: 1, sets: [{ id: 100, parts: [{ id: 8, type: 'hr', index: 0, colorindex: 1 }] }] },
		{ type: 'pt', paletteId: 1, sets: [{ id: 9, parts: [{ id: 3, type: 'pt', index: 0, colorindex: 0 }] }] }
	]
});
const figureMap = new FigureMap({ libraries: [] });
const actionsOf = (query: string) => parseQuery(new URLSearchParams(`figure=hd-180-5&${query}`)).actions;

const place = (figureText: string, query: string, libraries: FigureLibrary[], effects: string[] = []) => {
	const animations = new Map(
		effects.map((name) => [name, new EffectAnimation({ name, avatars: [{ ink: 37, foreground: '#FFFFFF', background: '#000000' }] }, (id) => structure.actionById(id), (state) => structure.actionByState(state))])
	);
	const figure = parseFigure(figureText)!;
	return placeSprites({ figure, direction: 2, headDirection: 2, actions: actionsOf(query), headOnly: false, frame: 0 }, { structure, figureData, figureMap, libraries, animations } as Parameters<typeof placeSprites>[1]);
};

describe('the address', () => {
	it('takes a face as an action, as the players homes ask for it', () => {
		expect(actionsOf('action=sml')).toEqual([{ state: 'sml', parameter: '' }]);
		expect(actionsOf('action=wav,sml')).toEqual([{ state: 'wave', parameter: '' }, { state: 'sml', parameter: '' }]);
		expect(actionsOf('action=std')).toEqual([]);
	});

	it('refuses the names every object has', () => {
		for (const bad of ['gesture=constructor', 'action=constructor', 'size=constructor', 'gesture=__proto__', 'action=sml=1']) expect(() => actionsOf(bad), bad).toThrow();
	});
});

describe('the libraries of a look', () => {
	const figure = parseFigure('hd-180-5')!;
	const names = (map: FigureMap, query = '') => librariesFor(figure, actionsOf(query), { figureData, figureMap: map, structure }).map((library) => library.name);

	it('are all that have a part, but for the NFT ones that repeat it', () => {
		const part = [{ id: 1, type: 'bd' }];
		const map = new FigureMap({ libraries: [{ id: 'hh_human_body', parts: part }, { id: 'extra_body', parts: part }, { id: 'nft_suit', parts: part }, { id: 'hh_human_body', parts: part }] });
		expect(names(map)).toEqual(['hh_human_body', 'extra_body', 'hh_human_face']);
		expect(names(new FigureMap({ libraries: [{ id: 'nft_suit', parts: part }] }))).toEqual(['nft_suit', 'hh_human_face']);
	});

	it('have the item in the hand by the part it stands for, not by its own number', () => {
		const map = new FigureMap({ libraries: [{ id: 'first_items', parts: [{ id: 1, type: 'ri' }] }, { id: 'more_items', parts: [{ id: 6, type: 'ri' }] }] });
		expect(names(map, 'action=crr=1')).toEqual(['more_items', 'hh_human_face']);
	});
});

describe('the parts of a look', () => {
	const body = new FigureLibrary(clothes('body', { h_std_bd_1_2_0: [255, 255, 255], h_sit_bd_1_2_0: [255, 255, 255], h_lay_bd_1_2_0: [255, 255, 255], h_std_ha_7_2_0: [200, 200, 200], h_std_hr_8_2_0: [90, 90, 90] }));

	it('do not take over the colour of the part before when theirs is not known', () => {
		const coloured = (hair: string) => place(`ha-1001-5.${hair}`, '', [body]).sprites.filter((sprite) => sprite.color === 0xff8000).length;
		expect(coloured('hr-100-5')).toBe(2);
		expect(coloured('hr-100-0')).toBe(1);
		expect(coloured('hr-100-77')).toBe(1);
	});

	it('have no effect that cannot be had lying down', () => {
		const hasEffect = (query: string) => place('hd-180-5', query, [body], ['fx.1']).avatarData !== null;
		expect(hasEffect('effect=1')).toBe(true);
		expect(hasEffect('action=lay&effect=1')).toBe(false);
		// Nothing says that one cannot be had sitting.
		expect(hasEffect('action=sit&effect=1')).toBe(true);
	});

	it('have no standing pet on the shoulder of who sits or rides', () => {
		const standing = new FigureLibrary(clothes('pet', { h_std_pt_3_2_0: [1, 2, 3] }));
		const borrowed = new FigureLibrary(clothes('pet', { h_std_pt_3_2_0: [1, 2, 3] }, { h_sit_pt_3_2_0: 'h_std_pt_3_2_0' }));
		const sitting = new FigureLibrary(clothes('pet', { h_std_pt_3_2_0: [1, 2, 3], h_sit_pt_3_2_0: [4, 5, 6] }));
		const count = (query: string, pet: FigureLibrary) => place('hd-180-5.pt-9', query, [body, pet], ['fx.77']).sprites.length;
		expect(count('', standing)).toBe(2);
		expect(count('action=sit', standing)).toBe(1);
		expect(count('action=sit', borrowed)).toBe(1);
		expect(count('action=sit', sitting)).toBe(2);
		expect(count('effect=77', sitting)).toBe(1);
	});
});
