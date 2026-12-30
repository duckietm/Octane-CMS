import { clientPathAllowed } from '../client';
import { db } from '../database';
import { forgetSettings } from '../settings';
import { emulatorShared, forgetEmulatorShared, SHARED_WITH_EMULATOR } from '../sharedSettings';
import { MAX_START_AMOUNT, phpRegex } from '../auth/registration';
import { DATE_FORMATS, TIME_FORMATS } from '#lib/datetime.ts';
import { AD_AGES, isAdUnit } from '#lib/ads.ts';
import { isPublisherId } from '#lib/adsTxt.ts';
import { isDiscordWebhook } from '../discordEvents';
import { CANNED_REPLY_KEYS } from './cannedReplies';

/**
 * Checks for the settings whose value decides where tickets, RCON commands or images go: a wrong value there could
 * send login tickets to a stranger or break the site, so it is refused instead of saved.
 */
/** A captcha key as Cloudflare and Google hand them out (letters, digits, - _ .); empty: none. */
const captchaKey = (value: string): string | null => (value === '' || /^[A-Za-z0-9_.-]{8,200}$/.test(value) ? null : 'The key exactly as Cloudflare or Google shows it.');

/** An ad unit's number; empty: no ad there. */
const adUnit = (value: string): string | null => (value === '' || isAdUnit(value) ? null : 'The number of the ad unit: data-ad-slot in the code Google AdSense gives.');

const RULES: Record<string, (value: string) => string | null> = {
	nitro_path: (value) => (clientPathAllowed(value) ? null : 'Use a path on this site (/client/nitro) or a URL on ORIGIN / NITRO_ALLOWED_ORIGINS.'),
	rcon_ip: (value) => (/^[A-Za-z0-9.:-]{1,253}$/.test(value) ? null : 'A host name or IP address.'),
	rcon_port: (value) => (/^\d+$/.test(value) && Number(value) > 0 && Number(value) < 65536 ? null : 'A port from 1 to 65535.'),
	username_regex: (value) => (phpRegex(value, /^$/).source !== '^$' ? null : 'A regular expression like /^[a-zA-Z0-9_.-]+$/u.'),
	avatar_imager: (value) => (/^(https?:\/\/|\/)[^\s"'<>]*$/.test(value) ? null : 'A URL (https://...) or a path on this site.'),
	cms_logo: (value) => (value === '' || /^(https?:\/\/|\/)[^\s"'<>()]*$/.test(value) ? null : 'A URL or a path on this site.'),
	cms_header: (value) => (value === '' || /^(https?:\/\/|\/)[^\s"'<>()]*$/.test(value) ? null : 'A URL or a path on this site.'),
	cms_me_backdrop: (value) => (value === '' || /^(https?:\/\/|\/)[^\s"'<>()]*$/.test(value) ? null : 'A URL or a path on this site.'),
	furniture_icons_path: (value) => (value === '' || (/^(https?:\/\/|\/)[^\s"'<>()]*$/.test(value) && /%(lib)?name%/.test(value)) ? null : 'A URL or a path on this site with %name% (or %libname%%param%) where the furni name goes.'),
	room_thumbnail_url: (value) => (value === '' || (/^(https?:\/\/|\/)[^\s"'<>()]*$/.test(value) && value.includes('%thumbnail%')) ? null : 'A URL or a path on this site with %thumbnail% where the room id goes.'),
	discord_invitation_link: (value) => (value === '' || /^https:\/\/[^\s"'<>]*$/.test(value) ? null : 'An https:// link.'),
	discord_events_webhook: (value) => (value === '' || isDiscordWebhook(value) ? null : 'A Discord webhook: https://discord.com/api/webhooks/...'),
	cloudflare_turnstile_site_key: (value) => captchaKey(value),
	cloudflare_turnstile_secret_key: (value) => captchaKey(value),
	google_recaptcha_site_key: (value) => captchaKey(value),
	google_recaptcha_secret_key: (value) => captchaKey(value),
	google_adsense_publisher_id: (value) => (value === '' || isPublisherId(value) ? null : 'The publisher ID from Google AdSense: pub- and 16 digits.'),
	google_adsense_unit_top: (value) => adUnit(value),
	google_adsense_unit_bottom: (value) => adUnit(value),
	discord_events_mention: (value) => (value === '' || /^(@everyone|@here|<@&\d{1,25}>)$/.test(value) ? null : '@everyone, @here or <@&role id>.')
};

const NUMBERS = /^(referrals_needed|referral_reward_amount|referral_min_online_minutes|min_staff_rank|min_rank_to_see_hidden_staff|min_maintenance_login_rank|max_accounts_per_ip|hotel_home_room|max_comment_per_article|cache_timer|rcon_port)$/;
const FLAGS = /^(maintenance_enabled|google_recaptcha_enabled|cloudflare_turnstile_enabled|force_staff_2fa|website_wordfilter_enabled|requires_beta_code|disable_registration|enable_caching|leaderboard_show_staff|maintenance_beta_access|discord_events_on_publish|discord_events_on_start|discord_battlepass_on_start|battlepass_tier_alerts|radio_autostart|discord_radio_on_live|google_adsense_enabled|google_adsense_personalized)$/;

/** What a new player starts with: whole numbers that fit the emulator's columns. */
const START_AMOUNTS = /^start_(credits|duckets|diamonds)$/;

/** Settings with a fixed set of values (shown as a list to pick from): value → label. */
const CHOICES: Record<string, Record<string, string>> = {
	date_format: DATE_FORMATS,
	time_format: TIME_FORMATS,
	google_adsense_age: AD_AGES
};

export const choicesOf = (key: string): { value: string; label: string }[] | null => (CHOICES[key] ? Object.entries(CHOICES[key]).map(([value, label]) => ({ value, label })) : null);

export const validateSetting = (key: string, value: string): string | null => {
	if (CHOICES[key] && !(value in CHOICES[key])) return 'Choose one of the options.';
	if (value.length > 5000) return 'At most 5000 characters.';
	if (FLAGS.test(key) && !['0', '1'].includes(value)) return '0 (off) or 1 (on).';
	if (START_AMOUNTS.test(key) && (!/^\d+$/.test(value) || Number(value) > MAX_START_AMOUNT)) return `A whole number from 0 to ${MAX_START_AMOUNT}.`;
	if (NUMBERS.test(key) && !/^\d+$/.test(value)) return 'A whole number.';

	return RULES[key]?.(value) ?? null;
};

export const isFlag = (key: string): boolean => FLAGS.test(key);

/** Settings that hold one entry per line (shown as a text area). */
export const isMultiline = (key: string): boolean => key === 'fansites';

/**
 * The website settings as the housekeeping edits them; a setting the emulator keeps too (SHARED_WITH_EMULATOR) shows
 * the emulator's value when it has that key, and `emulator` names that key.
 */
export const allSettings = async () => {
	// Canned replies are JSON lists with pages of their own (Help tickets and Bans > Appeals > Canned replies).
	const [rows, shared] = await Promise.all([db().selectFrom('website_settings').select(['key', 'value', 'comment']).where('key', 'not in', CANNED_REPLY_KEYS).orderBy('key').execute(), emulatorShared()]);
	return rows.map((row) => (shared.has(row.key) ? { ...row, value: shared.get(row.key) ?? '', emulator: SHARED_WITH_EMULATOR[row.key] } : { ...row, emulator: null as string | null }));
};

export const allPermissions = () => db().selectFrom('website_permissions').select(['permission', 'min_rank', 'description']).orderBy('permission').execute();

/**
 * Settings that decide who is staff, who gets in during maintenance and where RCON commands (with RCON_SECRET) go:
 * only the hotel's owner (top rank) changes them, so a settings manager cannot make ranks for sale out of staff
 * ranks or send the RCON secret to a server of their own.
 */
export const OWNER_SETTINGS = new Set([
	'min_staff_rank', 'min_rank_to_see_hidden_staff', 'min_maintenance_login_rank', 'force_staff_2fa', 'rcon_ip', 'rcon_port', 'nitro_path', 'avatar_imager', 'discord_events_webhook',
	// Switching the bot check off, or pointing it at keys of one's own, opens the sign-up and login forms to scripts.
	'cloudflare_turnstile_enabled', 'cloudflare_turnstile_site_key', 'cloudflare_turnstile_secret_key', 'google_recaptcha_enabled', 'google_recaptcha_site_key', 'google_recaptcha_secret_key',
	// Whose AdSense account the ads of this site pay.
	'google_adsense_publisher_id', 'google_adsense_enabled', 'google_adsense_unit_top', 'google_adsense_unit_bottom', 'google_adsense_personalized', 'google_adsense_age',
	// What new accounts get and what names are allowed: free currency or look-alike staff names for whoever sets them.
	'username_regex', 'start_credits', 'start_duckets', 'start_diamonds', 'referrals_needed', 'referral_reward_amount', 'max_accounts_per_ip'
]);

/**
 * Settings that hold a secret: never sent back to the housekeeping page (it only says whether one is saved), never
 * written in the log, and a field left empty keeps the saved one.
 */
/** What the "remove" box of a secret sends: the saved secret is removed (here and in emulator_settings). */
export const CLEAR = '\u0000clear';

export const SECRET_SETTINGS = new Set(['cloudflare_turnstile_secret_key', 'google_recaptcha_secret_key']);

/** Saves the changed values; returns what changed (old -> new) and the refused ones with their reason. */
export const saveSettings = async (values: Map<string, string>, owner = false) => {
	// Compared without spaces or line breaks at either end: a value stored as "key \n" is not a change when the form
	// sends it back as "key" (it would then be checked, and refused for a rank that may not change it).
	const current = new Map((await allSettings()).map((row) => [row.key, (row.value ?? '').trim()]));
	const changed: { key: string; from: string; to: string }[] = [];
	const errors: Record<string, string> = {};

	for (const [key, raw] of values) {
		if (!current.has(key)) continue;

		const value = raw.trim();
		// An empty secret field keeps the saved secret; removing it is its own choice (the "remove" box: CLEAR).
		if (SECRET_SETTINGS.has(key) && value === '') continue;
		if (value === current.get(key) || (SECRET_SETTINGS.has(key) && value === CLEAR && !current.get(key))) continue;

		if (OWNER_SETTINGS.has(key) && !owner) {
			errors[key] = 'Only the highest rank can change this setting.';
			continue;
		}

		if (SECRET_SETTINGS.has(key) && value === CLEAR) {
			changed.push({ key, from: current.get(key) ?? '', to: '' });
			continue;
		}

		const problem = validateSetting(key, value);
		if (problem) {
			errors[key] = problem;
			continue;
		}

		changed.push({ key, from: current.get(key) ?? '', to: value });
	}

	// A setting the emulator keeps too goes to its emulator_settings and to the website's copy, so the two never
	// disagree; the caller then asks the emulator to reload its settings.
	const shared = await emulatorShared();
	let emulatorChanged = false;
	if (Object.keys(errors).length === 0) {
		for (const { key, to } of changed) {
			await db().updateTable('website_settings').set({ value: to }).where('key', '=', key).execute();
			if (shared.has(key)) {
				await db().updateTable('emulator_settings').set({ value: to }).where('key', '=', SHARED_WITH_EMULATOR[key]).execute();
				emulatorChanged = true;
			}
		}
		forgetSettings();
		forgetEmulatorShared();
	}

	return { changed: Object.keys(errors).length === 0 ? changed : [], errors, emulatorChanged: Object.keys(errors).length === 0 && emulatorChanged };
};

/**
 * Saves permission ranks. Staff only change permissions they hold themselves, and only to ranks up to their own:
 * nobody gives their own rank rights they do not have, or takes rights away from the ranks above them.
 */
export const savePermissions = async (values: Map<string, string>, actorRank: number, owner = false) => {
	const current = new Map((await allPermissions()).map((row) => [row.permission, row.min_rank ?? '']));
	const changed: { key: string; from: string; to: string }[] = [];
	const errors: Record<string, string> = {};
	const minStaff = Number((await db().selectFrom('website_settings').select('value').where('key', '=', 'min_staff_rank').executeTakeFirst())?.value) || 4;

	for (const [key, raw] of values) {
		if (!current.has(key) || raw.trim() === current.get(key)) continue;
		if (!/^\d{1,3}$/.test(raw.trim())) {
			errors[key] = 'A rank number.';
			continue;
		}
		// A permission without a rank number is held by nobody, so only the highest rank can hand it out.
		if ((!owner && !/^\d+$/.test(String(current.get(key)))) || Number(current.get(key)) > actorRank || Number(raw.trim()) > actorRank) {
			errors[key] = 'You can only change permissions you have yourself, to a rank up to your own.';
			continue;
		}

		// Handing a housekeeping right to players (and so to one's own second account) is for the owner only.
		if (!owner && key.startsWith('housekeeping') && Number(raw.trim()) < minStaff && Number(raw.trim()) < Number(current.get(key))) {
			errors[key] = 'Only the owner can give a housekeeping permission to ranks below the staff ranks.';
			continue;
		}

		changed.push({ key, from: current.get(key) ?? '', to: raw.trim() });
	}

	if (Object.keys(errors).length === 0) {
		for (const { key, to } of changed) await db().updateTable('website_permissions').set({ min_rank: to }).where('permission', '=', key).execute();
	}

	return { changed: Object.keys(errors).length === 0 ? changed : [], errors };
};
