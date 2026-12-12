/**
 * The word filter's matching. A plain "contains" is easy to get around: a zero-width space or soft hyphen inside the
 * word, accents (bád), full-width or look-alike letters (Cyrillic а), digits for letters (b4d), or dots and spaces
 * between the letters (b.a.d, b a d). Text and filter words are brought to one plain form first, and the text is
 * also checked with the punctuation inside words removed and with spelled-out letters joined.
 */

/** Invisible characters that are not format characters (\p{Cf}): Hangul fillers, the braille blank. */
const INVISIBLE = /[\p{Cf}ᅟᅠㅤﾠ⠀]/gu;

/** Letters from other scripts that look like Latin ones, and digits or signs used for letters. */
const LOOK_ALIKES: Record<string, string> = {
	а: 'a', в: 'b', е: 'e', ё: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x', і: 'i', ј: 'j', ѕ: 's',
	α: 'a', β: 'b', ε: 'e', ι: 'i', κ: 'k', ν: 'v', ο: 'o', ρ: 'p', τ: 't', υ: 'u', χ: 'x',
	'0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', $: 's', '!': 'i', '|': 'i', '€': 'e'
};
const LOOK_ALIKE = new RegExp(`[${Object.keys(LOOK_ALIKES).map((sign) => sign.replace(/[\\\]^$|-]/g, '\\$&')).join('')}]`, 'gu');

/** One plain form: compatibility letters (full-width, ligatures), no accents, lower case, no invisible characters, single spaces. */
export const plainForm = (text: string): string =>
	text
		.normalize('NFKC')
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.replace(INVISIBLE, '')
		.toLowerCase()
		.replace(LOOK_ALIKE, (sign) => LOOK_ALIKES[sign])
		.replace(/\s+/gu, ' ');

/** Single letters with only separators between them (b.a.d, b a d, b-a-d): joined into one word. */
const SPELLED = /(?<![\p{L}\p{N}])[\p{L}\p{N}](?:[^\p{L}\p{N}]{1,3}[\p{L}\p{N}](?![\p{L}\p{N}])){2,}/gu;

/** The forms of a text the filter words are looked for in. */
export const filterForms = (text: string): string[] => {
	const plain = plainForm(text);
	const forms = new Set([
		plain,
		// Punctuation inside words removed (sh.it, b_ad), spaces kept so separate words stay separate.
		plain.replace(/[^\p{L}\p{N}\s]+/gu, ''),
		plain.replace(SPELLED, (run) => run.replace(/[^\p{L}\p{N}]+/gu, ''))
	]);
	return [...forms];
};

/** Whether the text holds one of the (already plain) filter words. */
export const matchesFilter = (text: string, words: string[]): boolean => {
	if (!words.length) return false;
	const forms = filterForms(text);
	return words.some((word) => forms.some((form) => form.includes(word)));
};

/** A filter word in the form it is matched in (empty when nothing is left of it). */
export const plainWord = (word: string): string => plainForm(word).trim();
