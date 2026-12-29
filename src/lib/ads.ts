import { adsTxt } from './adsTxt';
import type { Consent } from './consent';

/** What the pages need to show Google's ads (website settings google_adsense_*). */
export interface Ads {
	/** ca-pub-... */
	client: string;
	/** The ad units over and under a page; empty: none there. */
	top: string;
	bottom: string;
	personalized: boolean;
	/** Google's tag for age treatment: 1 children, 2 teenagers, 0 no special treatment. */
	age: string;
}

/** Context: whether this page was loaded with the script rules of a page with ads (the root layout says so). */
export const LOADED_WITH_ADS = 'octane-loaded-with-ads';

/** Whose ads Google may show, for the list in the housekeeping. */
export const AD_AGES: Record<string, string> = { '2': 'Teenagers', '1': 'Children', '0': 'Everybody' };

/** An ad unit's number as AdSense shows it (data-ad-slot). */
export const isAdUnit = (value: string): boolean => /^\d{6,20}$/.test(value);

/** The ads of this hotel, or null when they are off or something they need is missing. */
export const adsFrom = (values: Map<string, string>): Ads | null => {
	const pick = (key: string) => (values.get(`google_adsense_${key}`) ?? '').trim();
	const unit = (key: string) => (isAdUnit(pick(key)) ? pick(key) : '');
	const [top, bottom] = [unit('unit_top'), unit('unit_bottom')];
	const publisher = pick('publisher_id').replace(/^ca-/, '');
	if (pick('enabled') !== '1' || !adsTxt(publisher) || (!top && !bottom)) return null;
	return { client: `ca-${publisher}`, top, bottom, personalized: pick('personalized') === '1', age: pick('age') in AD_AGES ? pick('age') : '2' };
};

/**
 * The pages with ads: public ones with something to read. Never where a player types a password or pays, never in the
 * game, the games or the housekeeping, and not where players put their own pictures and texts (Google's rules).
 */
const AD_PAGES = /^\/(community(\/(articles|article\/[^/]+|events|staff|teams|rooms|fansites|achievements))?|leaderboard|changelog|values(\/.+)?)\/?$/;

export const isAdPage = (pathname: string): boolean => AD_PAGES.test(pathname);

/** Ads show only to a visitor who allowed the "targeting" cookies. */
export const adsAllowed = (ads: Ads | null, consent: Consent | null): boolean => ads !== null && consent?.targeting === true;

/** Whether this very page (not an error in its place) shows ads. */
export const showsAds = (data: { ads: Ads | null; consent: Consent | null }, page: { url: { pathname: string }; error?: unknown }): boolean => adsAllowed(data.ads, data.consent) && !page.error && isAdPage(page.url.pathname);

/**
 * The Content Security Policy of a page with ads. Google changes the addresses its ads come from and supports only
 * this form (support.google.com/adsense/answer/16283098): scripts with the page's own nonce, and what those load. A
 * script somebody slips into a text still has no nonce, so it still never runs. Null: no nonce, so nothing is opened.
 */
export const adsPolicy = (policy: string): string | null => {
	const nonce = /'nonce-[^']+'/.exec(/(?:^|;)\s*script-src ([^;]*)/.exec(policy)?.[1] ?? '')?.[0];
	if (!nonce) return null;
	const opened: Record<string, string> = {
		'script-src': `script-src ${nonce} 'strict-dynamic' 'unsafe-eval'`,
		'connect-src': "connect-src 'self' https:",
		'font-src': "font-src 'self' data: https:"
	};
	return policy.split(';').map((part) => opened[part.trim().split(' ')[0]] ?? part.trim()).filter(Boolean).join('; ');
};
