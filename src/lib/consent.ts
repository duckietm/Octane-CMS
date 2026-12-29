/**
 * Cookie consent: which optional cookie groups a visitor allows, kept in one small cookie. Strictly necessary cookies
 * (login, language, social sign-in, two-factor, this choice) are always on. The CMS itself uses nothing optional (its
 * fonts come from the site itself); scripts or embeds a hotel adds can read the choice from `window.octaneConsent` and
 * the `octane:consent` event, and themes from the layout data (`consent`).
 */
export const CONSENT_COOKIE = 'octane_cms_consent';
export const CONSENT_DAYS = 180;

export interface Consent {
	functional: boolean;
	performance: boolean;
	targeting: boolean;
}

export const ALL_COOKIES: Consent = { functional: true, performance: true, targeting: true };
export const MANDATORY_ONLY: Consent = { functional: false, performance: false, targeting: false };

/** "v1:" then a 1 or 0 for functional, performance, targeting; anything else means no choice yet. */
export const parseConsent = (raw: string | null | undefined): Consent | null => {
	const match = /^v1:([01])([01])([01])$/.exec(raw ?? '');
	return match ? { functional: match[1] === '1', performance: match[2] === '1', targeting: match[3] === '1' } : null;
};

export const serializeConsent = (consent: Consent): string => `v1:${+consent.functional}${+consent.performance}${+consent.targeting}`;

export type GroupKey = 'necessary' | 'performance' | 'targeting' | 'functional';

export interface CookieGroup {
	key: GroupKey;
	title: string;
	text: string;
	/** The cookies (or outside services) in the group: name, what for, how long. */
	cookies: { name: string; purpose: string; lifetime: string }[];
}

/** The groups in the order of the settings window; texts are English and go through the lang files (:hotel = hotel name). */
export const COOKIE_GROUPS: CookieGroup[] = [
	{
		key: 'performance',
		title: 'Performance Cookies',
		text: 'These cookies would let us count visits and see which pages are used most, so we can improve the site. :hotel does not use them at the moment: if statistics are ever added, they only run when you allow this group.',
		cookies: []
	},
	{
		key: 'targeting',
		title: 'Targeting Cookies',
		text: 'These cookies would be set by advertising partners to show you adverts based on your interests. :hotel does not show such adverts: if that ever changes, they only run when you allow this group.',
		cookies: []
	},
	{
		key: 'necessary',
		title: 'Strictly Necessary Cookies',
		text: 'These cookies are needed for the site to work and cannot be switched off. They are only set when you do something, like logging in, choosing a language or saving these settings. They do not track you on other sites.',
		cookies: [
			{ name: 'octane_cms_session', purpose: 'Keeps you logged in.', lifetime: 'Until you log out' },
			{ name: 'octane_cms_locale', purpose: 'Remembers your language.', lifetime: '1 year' },
			{ name: 'octane_cms_social', purpose: 'Finishes a login with Facebook, Google or Apple.', lifetime: '10 minutes' },
			{ name: 'octane_cms_two_factor', purpose: 'Remembers the login step while you enter your two-factor code.', lifetime: 'A few minutes' },
			{ name: 'octane_cms_consent', purpose: 'Remembers these cookie settings.', lifetime: '180 days' },
			{ name: 'Cloudflare Turnstile / Google reCAPTCHA', purpose: 'Bot protection on the login and sign-up forms, when the hotel uses it.', lifetime: 'Set by the provider' }
		]
	},
	{
		key: 'functional',
		title: 'Functional Cookies',
		text: 'These would add extra features from other services, like videos or chat widgets from other sites. :hotel does not use them at the moment: if they are ever added, they only run when you allow this group.',
		cookies: []
	}
];

/** The targeting group of a hotel that shows Google's ads (website settings google_adsense_*). */
export const adsGroup = (personalized: boolean): CookieGroup => ({
	key: 'targeting',
	title: 'Targeting Cookies',
	text: personalized
		? 'With these cookies Google shows adverts on some pages of :hotel, also based on your interests, and counts how often they are seen. Without your permission you see no adverts.'
		: 'With these cookies Google shows adverts on some pages of :hotel and counts how often they are seen. The adverts are not based on your interests. Without your permission you see no adverts.',
	cookies: [{ name: 'Google AdSense', purpose: 'Shows adverts and counts how often they are seen and clicked.', lifetime: 'Set by the provider' }]
});

export const CONSENT_TEXTS = [
	'Privacy Preference Center',
	'Your Privacy',
	'When you visit a website, it may store or read information in your browser, mostly as cookies. This can be about you, your settings or your device, and is mostly used to make the site work as you expect. It does not usually identify you directly. You can choose not to allow some types of cookies: click the headings to read more and change the settings. Blocking some types may change how the site works for you.',
	':hotel uses cookies to keep you logged in and remember your settings. Optional cookies are only used with your permission. Choose "Accept all", "Accept mandatory" or look at the details.',
	'Personal data policy',
	'Show details',
	'Accept mandatory',
	'Accept all',
	'Confirm my choices',
	'Allow all',
	'Always active',
	'Cookie details',
	'No cookies in this group.',
	'Cookie settings',
	'Cookie categories',
	'Close'
];
