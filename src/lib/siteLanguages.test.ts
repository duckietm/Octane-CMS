import { describe, expect, it } from 'vitest';
import { browserLanguages, languageName, parseSiteLanguages, pickLocale } from './siteLanguages';

const ALL = ['br', 'de', 'en', 'it', 'nl'];

describe('site languages', () => {
	it('offers every language until staff choose, with APP_LOCALE as the default', () => {
		expect(parseSiteLanguages(null, ALL, 'nl')).toEqual({ offered: ALL, default: 'nl' });
		expect(parseSiteLanguages('not json', ALL, 'en')).toEqual({ offered: ALL, default: 'en' });
		expect(parseSiteLanguages('"text"', ALL, 'en')).toEqual({ offered: ALL, default: 'en' });
	});

	it('keeps the stored choice in the catalogue order and drops languages without texts', () => {
		expect(parseSiteLanguages('{"offered":["it","xx","en"],"default":"it"}', ALL, 'en')).toEqual({ offered: ['en', 'it'], default: 'it' });
	});

	it('never offers nothing and never defaults to a language not offered', () => {
		expect(parseSiteLanguages('{"offered":[],"default":"it"}', ALL, 'en')).toEqual({ offered: ALL, default: 'it' });
		expect(parseSiteLanguages('{"offered":["de","it"],"default":"nl"}', ALL, 'en')).toEqual({ offered: ['de', 'it'], default: 'de' });
		expect(parseSiteLanguages('{"offered":["de","en"]}', ALL, 'en')).toEqual({ offered: ['de', 'en'], default: 'en' });
	});

	it('reads a browser header by weight, with this site codes', () => {
		expect(browserLanguages('pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7')).toEqual(['br', 'br', 'en', 'en']);
		expect(browserLanguages('en;q=0.5, sv-SE, nb;q=0.8, *;q=0.1, fr;q=0')).toEqual(['se', 'no', 'en']);
		expect(browserLanguages(null)).toEqual([]);
	});

	it('picks the asked language, then the cookie, then the browser, then the default, all among those offered', () => {
		const languages = { offered: ['de', 'en', 'it'], default: 'en' };
		expect(pickLocale(languages, 'it', 'de', 'de')).toBe('it');
		expect(pickLocale(languages, 'nl', 'de', 'it')).toBe('de');
		expect(pickLocale(languages, null, 'nl', 'nl, it;q=0.5')).toBe('it');
		expect(pickLocale(languages, null, undefined, 'fr-FR')).toBe('en');
	});

	it('names each language in itself', () => {
		expect(languageName('br')).toBe('Português (Brasil)');
		expect(languageName('xx')).toBe('XX');
	});
});
