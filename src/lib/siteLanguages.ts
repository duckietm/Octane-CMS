/**
 * Which languages visitors may pick, and the one they get when neither their choice nor their browser names one of
 * those. Staff choose both in the housekeeping (Languages); they are kept as one website setting so a change is never
 * half applied. Pure, so the hooks, the pages and the tests share it.
 */

export const SITE_LANGUAGES_SETTING = 'site_languages';

export interface SiteLanguages {
	/** In the order of `all`, never empty. */
	offered: string[];
	/** Always one of `offered`. */
	default: string;
}

/** Each language's own name, for the housekeeping; this site's codes are not all ISO ones (br, se). */
export const LANGUAGE_NAMES: Record<string, string> = {
	br: 'Português (Brasil)',
	da: 'Dansk',
	de: 'Deutsch',
	en: 'English',
	es: 'Español',
	fi: 'Suomi',
	fr: 'Français',
	it: 'Italiano',
	nl: 'Nederlands',
	no: 'Norsk',
	se: 'Svenska',
	tr: 'Türkçe'
};

export const languageName = (code: string): string => LANGUAGE_NAMES[code] ?? code.toUpperCase();

/**
 * The stored setting back to a usable pair, among the languages that have texts (`all`). Nothing stored, or anything
 * broken, offers every language; a default that is not offered falls back to `fallback` (APP_LOCALE), then the first.
 */
export const parseSiteLanguages = (stored: string | null | undefined, all: string[], fallback: string): SiteLanguages => {
	let raw: { offered?: unknown; default?: unknown } = {};
	try {
		const parsed: unknown = stored ? JSON.parse(stored) : {};
		if (parsed && typeof parsed === 'object') raw = parsed as typeof raw;
	} catch {
		raw = {};
	}
	const wanted = new Set(Array.isArray(raw.offered) ? raw.offered.filter((value): value is string => typeof value === 'string') : all);
	const picked = all.filter((code) => wanted.has(code));
	const offered = picked.length > 0 ? picked : [...all];
	const preferred = typeof raw.default === 'string' ? raw.default : fallback;
	return { offered, default: offered.includes(preferred) ? preferred : offered.includes(fallback) ? fallback : offered[0]! };
};

/** What a browser's language tag means here: this site names Brazilian Portuguese br and Swedish se. */
const ALIASES: Record<string, string> = { pt: 'br', sv: 'se', nb: 'no', nn: 'no' };

/** The languages an Accept-Language header asks for, most wanted first, as this site's codes. */
export const browserLanguages = (header: string | null): string[] =>
	(header ?? '')
		.split(',')
		.map((entry, index) => {
			const [tag = '', ...params] = entry.trim().split(';');
			const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
			const weight = q ? Number(q.slice(2)) : 1;
			const code = tag.trim().split('-')[0]!.toLowerCase();
			return { code: ALIASES[code] ?? code, weight: Number.isFinite(weight) ? weight : 0, index };
		})
		.filter((entry) => /^[a-z]{2}$/.test(entry.code) && entry.weight > 0)
		.sort((a, b) => b.weight - a.weight || a.index - b.index)
		.map((entry) => entry.code);

/**
 * The visitor's language: the one asked for (?lang=), then their earlier choice (the cookie), then the first their
 * browser asks for, then the default; only among those offered, so a language staff switched off is never served.
 */
export const pickLocale = (languages: SiteLanguages, requested: string | null | undefined, cookie: string | null | undefined, acceptLanguage: string | null): string => {
	const offered = (value: string | null | undefined): value is string => typeof value === 'string' && languages.offered.includes(value);
	if (offered(requested)) return requested;
	if (offered(cookie)) return cookie;
	return browserLanguages(acceptLanguage).find(offered) ?? languages.default;
};
