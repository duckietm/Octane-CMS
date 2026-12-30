import { describe, expect, it } from 'vitest';
import { furniIcon, pictureUrl } from './pictures';

describe('pictures from the database', () => {
	it('keeps an address and finds the rest from the root of the site', () => {
		for (const same of ['https://cdn.example/a.png', 'http://cdn.example/a.png', '/images/shop/offer_silver.png', '/storage/items/a.gif']) expect(pictureUrl(same)).toBe(same);
		expect(pictureUrl('shop/abc.png')).toBe('/storage/shop/abc.png');
		expect(pictureUrl('storage/shop/abc.png')).toBe('/storage/shop/abc.png');
		expect(pictureUrl('public/shop/abc.png')).toBe('/storage/shop/abc.png');
		expect(pictureUrl('assets/images/icons/credits.png')).toBe('/assets/images/icons/credits.png');
		expect(pictureUrl(' ./images/shop/my pack.png ')).toBe('/images/shop/my%20pack.png');
		expect(pictureUrl('offer_HC_6m')).toBe('/images/shop/offer_HC_6m.png');
		expect(pictureUrl('offer_HC_6m.png')).toBe('/images/shop/offer_HC_6m.png');
	});

	it('has none for nothing, or for what is no picture', () => {
		for (const none of [null, undefined, '', '  ', 'javascript:alert(1)', 'data:text/html,x']) expect(pictureUrl(none)).toBeNull();
	});

	it('fills in the furni, also in the way the game client writes it', () => {
		expect(furniIcon('https://cdn.example/%name%_icon.png', 'chair_plasto*2')).toBe('https://cdn.example/chair_plasto_icon.png');
		expect(furniIcon('https://cdn.example/%libname%%param%_icon.png', 'chair_plasto*2')).toBe('https://cdn.example/chair_plasto_2_icon.png');
		expect(furniIcon('https://cdn.example/%libname%%param%_icon.png', 'throne')).toBe('https://cdn.example/throne_icon.png');
		expect(furniIcon('', 'throne')).toBeNull();
	});
});
