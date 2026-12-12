import { describe, expect, it } from 'vitest';
import { matchesFilter, plainWord } from '#lib/server/wordFilter.ts';

const words = ['scam', 'free credits', 'shit'].map(plainWord);
const blocked = (text: string) => matchesFilter(text, words);

describe('word filter', () => {
	it('finds the plain words', () => {
		expect(blocked('this is a SCAM')).toBe(true);
		expect(blocked('get Free Credits here')).toBe(true);
	});

	it('is not fooled by hidden characters, accents or look-alikes', () => {
		expect(blocked('sc​am')).toBe(true); // zero-width space
		expect(blocked('sc­am')).toBe(true); // soft hyphen
		expect(blocked('scám')).toBe(true);
		expect(blocked('ｓｃａｍ')).toBe(true); // full-width
		expect(blocked('sсаm')).toBe(true); // Cyrillic с and а
		expect(blocked('5c4m')).toBe(true);
		expect(blocked('$c@m')).toBe(true);
	});

	it('is not fooled by letters spelled out or punctuation inside a word', () => {
		expect(blocked('s.c.a.m')).toBe(true);
		expect(blocked('s c a m')).toBe(true);
		expect(blocked('s - c - a - m')).toBe(true);
		expect(blocked('sh.it')).toBe(true);
		expect(blocked('sc_am')).toBe(true);
		expect(blocked('free  credits')).toBe(true);
		expect(blocked('free\ncredits')).toBe(true);
	});

	it('leaves ordinary text alone', () => {
		expect(blocked('Welcome to the hotel!')).toBe(false);
		expect(blocked('is hit by a car')).toBe(false); // words are not glued together
		expect(blocked('the scamp')).toBe(true); // a plain "contains", as before
		expect(blocked('I scored 100 points')).toBe(false);
		expect(blocked('a b c')).toBe(false);
	});

	it('does nothing without filter words', () => {
		expect(matchesFilter('scam', [])).toBe(false);
	});
});
