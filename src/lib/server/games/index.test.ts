import { describe, expect, it } from 'vitest';
import { countsToday, DAILY_SCORED, lostMonkeyPetName } from './index';

describe('the games scores', () => {
	it('count a player\'s first games of the day, per game, and again the next day', () => {
		const day = 20_000 * 86_400_000;
		for (let n = 0; n < DAILY_SCORED; n++) expect(countsToday('lostmonkey', 1, day + n)).toBe(true);
		expect(countsToday('lostmonkey', 1, day + 1000)).toBe(false);
		// Another player, another game: their own count.
		expect(countsToday('lostmonkey', 2, day + 1000)).toBe(true);
		expect(countsToday('fastfood', 1, day + 1000)).toBe(true);
		// The next day it starts again.
		expect(countsToday('lostmonkey', 1, day + 86_400_000)).toBe(true);
	});
});

describe('Lost Monkey pet name', () => {
	it('keeps letters and digits only, as the hotel takes them', () => {
		expect(lostMonkeyPetName('Coco')).toBe('Coco');
		expect(lostMonkeyPetName('Mr. Coco 2')).toBe('MrCoco2');
		expect(lostMonkeyPetName('Señor Bánana')).toBe('SeñorBánana');
		expect(lostMonkeyPetName('A very long monkey name')).toBe('Averylongmonkey');
	});

	it('falls back to Monkey when too little is left', () => {
		expect(lostMonkeyPetName('!!')).toBe('Monkey');
		expect(lostMonkeyPetName('Al')).toBe('Monkey');
	});
});
