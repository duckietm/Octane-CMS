import { adsFrom } from '#lib/ads.ts';
import { adsTxt } from '#lib/adsTxt.ts';
import { enabledProviders } from '#lib/server/auth/social.ts';
import { exchangeOpen } from '#lib/server/exchange.ts';
import { captchaConfig } from '#lib/server/captcha.ts';
import { clientHotelView, clientPreload } from '#lib/server/clientPreload.ts';
import { activeDesign, designChoice, designFor } from '#lib/server/designs.ts';
import { CONSENT_COOKIE, parseConsent } from '#lib/consent.ts';
import { balances } from '#lib/server/currency.ts';
import { canEnterHousekeeping, canUse } from '#lib/server/housekeeping/access.ts';
import { messagesFor } from '#lib/server/i18n/messages.ts';
import { siteRadio } from '#lib/server/radio.ts';
import { seasons } from '#lib/server/seasons.ts';
import { settings } from '#lib/server/settings.ts';
import { site } from '#lib/server/site.ts';
import { themeValues } from '#lib/server/themeSettings.ts';
import { themeName } from '#lib/theme.ts';
import { onlineCount } from '#lib/server/users.ts';
import { unreadCount } from '#lib/server/notifications.ts';
import type { LayoutServerLoad } from './$types';

/** The theme every other theme builds on (tools/theme.ts): its pages fill in what a theme leaves out. */
const BASE_THEME = 'Atom-Theme';

export const load: LayoutServerLoad = async ({ locals, cookies }) => {
	const [siteInfo, online, wallet, housekeeping, logoGenerator, themeSettings, live, choice, unread, exchange, season, radio] = await Promise.all([
		site(),
		onlineCount(),
		locals.user ? balances(locals.user.id, locals.user.credits) : Promise.resolve(null),
		canEnterHousekeeping(locals.user),
		canUse(locals.user, 'logo'),
		themeValues(),
		activeDesign(),
		locals.user ? designChoice(locals.user.id) : Promise.resolve(null),
		// A failing source or table must not take the whole site down with it: the bell then shows no number.
		locals.user ? unreadCount(locals.user).catch(() => 0) : Promise.resolve(0),
		exchangeOpen(),
		seasons(),
		locals.user ? siteRadio(locals.user) : Promise.resolve(null)
	]);
	// Players choose whether they wear the seasons (always, never, or when asked); guests see the live design.
	const { design, offer } = designFor(live, choice);
	const values = await settings();
	const publisher = (values.get('google_adsense_publisher_id') ?? '').trim().replace(/^ca-/, '');

	return {
		user: locals.user,
		wallet,
		/** Unread notifications, for the bell in the top bar (0 for guests). */
		unread,
		/** Whether the top bar offers the housekeeping link. */
		housekeeping,
		/** Whether the menu offers the logo creator (in the housekeeping, generate_logo). */
		logoGenerator,
		/** Whether the shop offers the points ↔ diamonds exchange (open in Housekeeping → Shop → Exchange). */
		exchange,
		/** The social sign-ins this hotel has keys for (Google, Facebook, Apple). */
		socialProviders: enabledProviders(),
		/** The bot checks the login and register forms show (keys in .env). */
		captcha: await captchaConfig(),
		/** The visitor's cookie choice (null until they made one: the banner shows). */
		consent: parseConsent(cookies.get(CONSENT_COOKIE)),
		/** Google's ads (website settings google_adsense_*), or null when they are off; who sees them where: lib/ads.ts. */
		ads: adsFrom(values),
		/** The AdSense account this site belongs to, which Google looks for in the head of the pages; null: none. */
		adsAccount: adsTxt(publisher) ? `ca-${publisher}` : null,
		site: siteInfo,
		/**
		 * The settings (housekeeping: Theme settings) of the theme in use and of the base theme whose pages it borrows, by
		 * theme name: the hotel's value or the theme's default. Other installed themes stay on the server: pages do not
		 * read them, and what a hotel has installed is not the visitors' business.
		 */
		themeSettings: Object.fromEntries([BASE_THEME, themeName].filter((name) => name in themeSettings).map((name) => [name, themeSettings[name]])),
		/** The site design this visitor sees now (housekeeping: Themes → Designs), or null: seasons and events for themes that wear them. */
		design,
		/** Seasons every theme wears (housekeeping: Theme settings → Seasons): X-Mas snow and Christmas lights. */
		seasons: season,
		/** The hotel radio on the website: its stations and who is live (players only; Theme settings → Radio); null: none. */
		siteRadio: radio,
		/** The live design the player is asked about (accept or decline), or null. */
		designOffer: offer
			? { name: offer.name, title: offer.offerTitle, text: offer.offerText, logo: offer.logo, background: offer.background, accent: offer.accent, offerKey: offer.offerKey }
			: null,
		/** How the player follows the designs (ask, always, never); null for guests. */
		designMode: choice?.mode ?? null,
		online,
		/** The game client's code and gamedata to fetch ahead while a player is on the website (players only). */
		clientPreload: locals.user ? clientPreload() : null,
		/** The client's day and night hotel view (its pictures' folder), for simple-theme's front page; null in other themes. */
		hotelView: themeName === 'simple-theme' ? clientHotelView() : null,
		locale: locals.locale,
		locales: locals.languages,
		messages: messagesFor(locals.locale)
	};
};
