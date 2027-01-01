import { cleanHtml } from '#lib/server/html.ts';
import { forgetRadio } from '../radio';
import { CATEGORY_SLUG } from '../articleCategories';
import { EVENT_CATEGORIES } from '#lib/events.ts';
import { randomBytes } from 'node:crypto';
import { sql } from 'kysely';
import { db } from '../database';
import { checkTypeValue, ITEM_TYPES } from '../shop';
import { HOME_CURRENCIES } from '../homes';
import { FLAG_METRICS, GOLD_CURRENCIES, MISSION_METRICS, MISSION_PERIODS, REWARD_TYPES, type MissionMetric } from '#lib/battlePass.ts';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** A random code of easily read characters (no 0/O or 1/I), equally likely each. */
const randomCode = (length: number): string => [...randomBytes(length)].map((byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join('');

/** A beta code: HABBO-BETA-XXXX-XXXX (two groups of 4 easily read letters and digits, 32^8 possibilities). */
export const betaCode = (): string => `HABBO-BETA-${randomCode(4)}-${randomCode(4)}`;

/**
 * The housekeeping's simple tables, described once: one editor (list, add, edit, remove) serves them all. Each
 * field says how it is shown and checked; values are written as checked here, never as sent.
 */
/** image: an address or path, or a picture uploaded with the form (stored under /storage/<resource>/). */
export type FieldType = 'text' | 'textarea' | 'number' | 'checkbox' | 'select' | 'color' | 'datetime' | 'image';

export interface Field {
	name: string;
	label: string;
	type: FieldType;
	required?: boolean;
	max?: number;
	min?: number;
	pattern?: RegExp;
	patternHint?: string;
	/** For select: the choices, read when the form is shown and checked again when it is saved. */
	options?: () => Promise<{ value: string; label: string; color?: string }[]>;
	help?: string;
	/** Counted by the site itself while the form is open (sold, used): written only when staff changed it, so a save does not undo what was counted meanwhile. */
	counter?: boolean;
	/** The value a new row's form starts with (a random voucher code). */
	initial?: () => string;
	/** Holds HTML: cleaned when it is saved and again when the form shows it, so it never runs in a staff browser. */
	html?: boolean;
}

export interface Resource {
	key: string;
	section: 'community' | 'security' | 'shop' | 'homes' | 'themes' | 'battlepass';
	table: string;
	title: string;
	singular: string;
	fields: Field[];
	/** Columns shown in the list (field names). */
	list: string[];
	orderBy: string;
	/** Lists the highest orderBy first (the latest events on top). */
	orderDesc?: boolean;
	timestamps: boolean;
	/** Checks that need several fields together. */
	check?: (values: Values) => Record<string, string>;
	/** Runs after a row is added. */
	onInsert?: () => Promise<void>;
	/** Runs after a row is deleted (rows elsewhere that point at it). */
	onDelete?: (id: number) => Promise<void>;
	/** Runs after a row is changed, with the row as it was before (null when it was not found). */
	onUpdate?: (id: number, before: Values | null, after: Values) => Promise<void>;
	/** A "generate" button on the list: makes `max` or fewer new rows at once, `field` filled by `make` (unique codes). */
	generator?: { field: string; make: () => string; max: number };
	/** A "duplicate" button on the list: a copy of the row is made and opened for editing. */
	duplicable?: boolean;
	/**
	 * Its rows hand out currency, badges or shop balance (shop items, packages, vouchers, battle pass rewards):
	 * adding or changing one also needs housekeeping_currencies (or the top rank), the same rule as giving currency
	 * on a player's page, so a staff member cannot make a free package or a voucher for themselves.
	 */
	valuable?: boolean;
}

const ranks = async () => (await db().selectFrom('permission_ranks').select(['id', 'rank_name']).orderBy('id').execute()).map((rank) => ({ value: String(rank.id), label: `${rank.id} - ${rank.rank_name}` }));
const teams = async () => (await db().selectFrom('website_teams').select(['id', 'rank_name']).orderBy('rank_name').execute()).map((team) => ({ value: String(team.id), label: team.rank_name }));
const ruleCategories = async () => (await db().selectFrom('website_rule_categories').select(['id', 'name']).orderBy('name').execute()).map((row) => ({ value: String(row.id), label: row.name }));
const rareCategories = async () => (await db().selectFrom('website_rare_value_categories').select(['id', 'name']).orderBy('name').execute()).map((row) => ({ value: String(row.id), label: row.name }));

const shopCategories = async () => (await db().selectFrom('website_shop_categories').select(['id', 'name']).orderBy('sort_order').execute()).map((row) => ({ value: String(row.id), label: row.name }));
const shopPackages = async () => (await db().selectFrom('website_shop_packages').select(['id', 'name']).orderBy('sort_order').execute()).map((row) => ({ value: String(row.id), label: row.name }));
const shopItems = async () => (await db().selectFrom('website_shop_items').select(['id', 'name', 'type']).orderBy('name').execute()).map((row) => ({ value: String(row.id), label: `${row.name} (${row.type})` }));

const radioStations = async () => (await sql<{ id: number; name: string }>`SELECT id, name FROM octane_cms_radio_stations ORDER BY sort_order, id`.execute(db())).rows.map((row) => ({ value: String(row.id), label: row.name }));
const radioChanged = async () => forgetRadio();

const homeCategories = async () => (await db().selectFrom('home_categories').select(['id', 'name']).orderBy('order').execute()).map((row) => ({ value: String(row.id), label: row.name }));

const bpSeasons = async () => (await db().selectFrom('octane_cms_bp_seasons').select(['id', 'name']).orderBy('starts_at', 'desc').execute()).map((row) => ({ value: String(row.id), label: row.name }));
const choices = (list: Record<string, string | { label: string }>) => async () => Object.entries(list).map(([value, item]) => ({ value, label: typeof item === 'string' ? item : item.label }));

/** A battle pass reward or prize: the value and amount must fit its kind. */
const checkReward = (values: Values): Record<string, string> => {
	const type = String(values.type);
	const value = values.value === null ? '' : String(values.value);
	if (type === 'badge' && !BADGE.pattern.test(value)) return { value: BADGE.patternHint };
	if ((type === 'furni' || type === 'clothing') && !/^\d{1,10}$/.test(value)) return { value: 'A number (the id).' };
	if (!['badge', 'furni', 'clothing'].includes(type) && value !== '') return { value: 'Leave this empty for this reward.' };
	if ((type === 'badge' || type === 'clothing') && Number(values.amount) !== 1) return { amount: 'Badges and clothing are given once: 1.' };
	if (type === 'furni' && Number(values.amount) > 25) return { amount: 'At most 25 furni at once.' };
	return {};
};

const BADGE = { pattern: /^[A-Za-z0-9_-]{1,50}$/, patternHint: 'A badge code like ADM.' };
/** A sound stream: https only, as the site's content security policy (vite.config.ts, media-src) allows nothing else. */
const STREAM = { pattern: /^https:\/\/[^\s"'<>]+$/, patternHint: 'An address that starts with https://: browsers refuse http:// sound on this site.' };
const PATH_OR_URL = { pattern: /^(https?:\/\/|\/)[^\s"'<>()]*$/, patternHint: 'A URL or a path on this site.' };

export const RESOURCES: Resource[] = [
	{
		key: 'teams',
		section: 'community',
		table: 'website_teams',
		title: 'Teams',
		singular: 'team',
		orderBy: 'id',
		timestamps: true,
		list: ['rank_name', 'badge', 'hidden_rank'],
		fields: [
			{ name: 'rank_name', label: 'Name', type: 'text', required: true, max: 255 },
			{ name: 'job_description', label: 'Description', type: 'text', max: 255 },
			{ name: 'badge', label: 'Badge', type: 'text', max: 50, ...BADGE },
			{ name: 'staff_color', label: 'Colour', type: 'color', required: true },
			{ name: 'staff_background', label: 'Background image', type: 'text', required: true, max: 255, pattern: /^(?!.*\.\.)[A-Za-z0-9_-][A-Za-z0-9_./-]*$/, patternHint: 'A file name under /assets/images, like staff-bg.png.' },
			{ name: 'hidden_rank', label: 'Hidden from the teams page', type: 'checkbox' }
		]
	},
	{
		key: 'rule-categories',
		section: 'community',
		table: 'website_rule_categories',
		title: 'Rule categories',
		singular: 'rule category',
		orderBy: 'id',
		timestamps: true,
		list: ['name', 'badge'],
		fields: [
			{ name: 'name', label: 'Name', type: 'text', required: true, max: 255 },
			{ name: 'description', label: 'Description', type: 'text', required: true, max: 255 },
			{ name: 'badge', label: 'Badge', type: 'text', required: true, max: 50, ...BADGE }
		]
	},
	{
		key: 'rules',
		section: 'community',
		table: 'website_rules',
		title: 'Rules',
		singular: 'rule',
		orderBy: 'paragraph',
		timestamps: true,
		list: ['paragraph', 'rule', 'category_id'],
		fields: [
			{ name: 'category_id', label: 'Category', type: 'select', required: true, options: ruleCategories },
			{ name: 'paragraph', label: 'Paragraph', type: 'text', required: true, max: 8, help: 'Like 1.2' },
			{ name: 'rule', label: 'Rule', type: 'textarea', required: true, max: 5000 }
		]
	},
	{
		key: 'positions',
		section: 'community',
		table: 'website_open_positions',
		title: 'Open positions',
		singular: 'open position',
		orderBy: 'id',
		timestamps: true,
		list: ['position_kind', 'permission_id', 'team_id', 'apply_to'],
		fields: [
			{ name: 'position_kind', label: 'Kind', type: 'select', required: true, options: async () => [{ value: 'rank', label: 'Staff rank' }, { value: 'team', label: 'Team' }] },
			{ name: 'permission_id', label: 'Rank (for a staff rank)', type: 'select', options: ranks },
			{ name: 'team_id', label: 'Team (for a team)', type: 'select', options: teams },
			{ name: 'description', label: 'Description', type: 'text', required: true, max: 255 },
			{ name: 'apply_from', label: 'Open from', type: 'datetime', help: 'Empty: open now' },
			{ name: 'apply_to', label: 'Open until', type: 'datetime', help: 'Empty: no end' }
		]
	},
	{
		key: 'rare-categories',
		section: 'community',
		table: 'website_rare_value_categories',
		title: 'Rare value categories',
		singular: 'rare category',
		orderBy: 'priority',
		timestamps: true,
		list: ['name', 'priority'],
		fields: [
			{ name: 'name', label: 'Name', type: 'text', required: true, max: 255 },
			{ name: 'badge', label: 'Badge', type: 'text', required: true, max: 50, ...BADGE },
			{ name: 'priority', label: 'Order (low first)', type: 'number', required: true, min: 0, max: 100000 }
		]
	},
	{
		key: 'rare-values',
		section: 'community',
		table: 'website_rare_values',
		title: 'Rare values',
		singular: 'rare value',
		orderBy: 'name',
		timestamps: true,
		list: ['name', 'category_id', 'credit_value', 'currency_value'],
		fields: [
			{ name: 'category_id', label: 'Category', type: 'select', required: true, options: rareCategories },
			{ name: 'name', label: 'Name', type: 'text', required: true, max: 255 },
			{ name: 'item_id', label: 'Furniture id (items_base)', type: 'number', min: 1, max: 2147483647, help: 'Used to show who owns it' },
			{ name: 'credit_value', label: 'Value in credits', type: 'text', max: 255 },
			{ name: 'currency_value', label: 'Value in the other currency', type: 'text', max: 255 },
			{ name: 'currency_type', label: 'Other currency', type: 'select', required: true, options: async () => ['diamonds', 'duckets', 'points'].map((value) => ({ value, label: value })) },
			{ name: 'furniture_icon', label: 'Icon', type: 'text', required: true, max: 255, ...PATH_OR_URL }
		]
	},
	{
		key: 'help-categories',
		section: 'community',
		table: 'website_help_center_categories',
		title: 'Help center boxes',
		singular: 'help center box',
		orderBy: 'position',
		timestamps: true,
		list: ['name', 'position', 'small_box'],
		fields: [
			{ name: 'name', label: 'Title', type: 'text', required: true, max: 255, help: 'Also the category players choose when they submit a request.' },
			{ name: 'content', label: 'Text (HTML)', type: 'textarea', required: true, max: 20000, help: 'Cleaned before it is shown', html: true },
			{ name: 'position', label: 'Order (low first)', type: 'number', required: true, min: 0, max: 100000 },
			{ name: 'image_url', label: 'Image', type: 'text', max: 255, ...PATH_OR_URL },
			{ name: 'button_text', label: 'Button text', type: 'text', max: 255 },
			{ name: 'button_url', label: 'Button link', type: 'text', max: 255, ...PATH_OR_URL },
			{ name: 'button_color', label: 'Button colour', type: 'color', required: true },
			{ name: 'button_border_color', label: 'Button border colour', type: 'color', required: true },
			{ name: 'small_box', label: 'Small box (right column)', type: 'checkbox' }
		]
	},
	{
		key: 'events',
		section: 'community',
		table: 'octane_cms_events',
		title: 'Events',
		singular: 'event',
		orderBy: 'starts_at',
		orderDesc: true,
		timestamps: true,
		list: ['title', 'starts_at', 'category', 'room_id', 'published'],
		fields: [
			{ name: 'title', label: 'Title', type: 'text', required: true, max: 120 },
			{ name: 'starts_at', label: 'Starts', type: 'datetime', required: true },
			{ name: 'ends_at', label: 'Ends', type: 'datetime', help: 'Empty: no set end.' },
			{ name: 'category', label: 'Kind of event', type: 'select', required: true, options: async () => Object.entries(EVENT_CATEGORIES).map(([value, category]) => ({ value, label: category.label, color: category.color })) },
			{ name: 'room_id', label: 'Room id', type: 'number', min: 1, max: 2_000_000_000, help: 'The room it takes place in: the site shows an "Enter room" button that opens the client there.' },
			{ name: 'host', label: 'Host', type: 'text', max: 50, help: 'Who hosts it (a username).' },
			{ name: 'image', label: 'Picture', type: 'image', max: 255, ...PATH_OR_URL },
			{ name: 'description', label: 'Description', type: 'textarea', max: 2000 },
			{ name: 'published', label: 'Published', type: 'checkbox', help: 'Only published events are on the website (/community/events).' }
		]
	},
	{
		key: 'article-categories',
		section: 'community',
		table: 'octane_cms_article_categories',
		title: 'Article categories',
		singular: 'article category',
		orderBy: 'position',
		timestamps: true,
		list: ['name', 'slug', 'color', 'position'],
		fields: [
			{ name: 'name', label: 'Name', type: 'text', required: true, max: 50 },
			{ name: 'slug', label: 'Address', type: 'text', required: true, max: 60, pattern: CATEGORY_SLUG, patternHint: 'Lower case letters, digits and dashes (updates, events).', help: 'The news page filters with it: /community/articles?category=updates' },
			{ name: 'description', label: 'Description', type: 'textarea', max: 255, help: 'Shown on the news page when this category is chosen.' },
			{ name: 'color', label: 'Colour', type: 'color', required: true },
			{ name: 'position', label: 'Position', type: 'number', required: true, initial: () => '0', min: 0, max: 1000, help: 'Lower comes first.' }
		],
		onDelete: async (id) => {
			// Its articles stay, without a category.
			await db().updateTable('website_articles').set({ category_id: null }).where('category_id', '=', id).execute();
		}
	},
	{
		key: 'article-tags',
		section: 'community',
		table: 'tags',
		title: 'Article tags',
		singular: 'article tag',
		orderBy: 'name',
		timestamps: true,
		list: ['name', 'background_color'],
		fields: [
			{ name: 'name', label: 'Name', type: 'text', required: true, max: 50 },
			{ name: 'background_color', label: 'Colour', type: 'color', required: true }
		],
		onDelete: async (id) => {
			await db().deleteFrom('taggables').where('tag_id', '=', id).execute();
		}
	},
	{
		key: 'radio',
		section: 'community',
		table: 'octane_cms_radio_stations',
		title: 'Radio stations',
		singular: 'radio station',
		orderBy: 'sort_order',
		timestamps: false,
		list: ['name', 'kind', 'genre', 'url', 'sort_order', 'enabled'],
		fields: [
			{ name: 'name', label: 'Name', type: 'text', required: true, max: 60 },
			{ name: 'kind', label: 'Kind of stream', type: 'select', required: true, options: choices({ always: '24/7 radio', live: 'DJ / live stream' }), initial: () => 'always', help: '24/7 radio is always in the player. A DJ / live stream is only there while a show on it is running (Radio shows) or a DJ is live on it.' },
			{ name: 'genre', label: 'Genre', type: 'text', max: 60, help: 'A short line under the name, like Hotel Radio.' },
			{ name: 'url', label: 'Stream address', type: 'text', required: true, max: 500, ...STREAM, help: 'The address of the sound itself (mp3, aac or ogg, from Icecast or Shoutcast), not of a web page. It has to start with https://.' },
			{ name: 'logo', label: 'Logo', type: 'image', max: 255, ...PATH_OR_URL },
			{ name: 'sort_order', label: 'Order', type: 'number', required: true, min: 0, max: 9999, initial: () => '0', help: 'Lowest first. The first 24/7 station is the one that starts by itself.' },
			{ name: 'enabled', label: 'On', type: 'checkbox', help: 'With no station on, the hotel shows no radio.' }
		],
		onInsert: radioChanged,
		onDelete: radioChanged,
		onUpdate: radioChanged
	},
	{
		key: 'radio-shows',
		section: 'community',
		table: 'octane_cms_radio_shows',
		title: 'Radio shows',
		singular: 'radio show',
		orderBy: 'starts_at',
		timestamps: false,
		duplicable: true,
		list: ['title', 'dj', 'starts_at', 'minutes', 'repeats', 'automatic', 'enabled'],
		fields: [
			{ name: 'title', label: 'Title', type: 'text', required: true, max: 80 },
			{ name: 'dj', label: 'DJ', type: 'text', max: 50, help: 'The username of the DJ: their avatar stands behind the decks. To let them go live themselves, give them the permission radio_dj through a website role.' },
			{ name: 'station_id', label: 'Station', type: 'select', required: true, options: radioStations, help: 'The station the show is on: its stream is what the listeners hear.' },
			{ name: 'starts_at', label: 'Starts', type: 'datetime', required: true, help: "The first time, in the server's time." },
			{ name: 'minutes', label: 'Minutes', type: 'number', required: true, min: 5, max: 1440, initial: () => '60', help: 'How long the show takes.' },
			{ name: 'repeats', label: 'Repeats', type: 'select', required: true, options: choices({ weekly: 'Every week', daily: 'Every day', once: 'Once' }) },
			{ name: 'automatic', label: 'Goes live by itself', type: 'checkbox', help: 'The radio shows LIVE for the whole show without anyone pressing a button. Off: the DJ presses Go live on the DJ desk (/community/radio/desk).' },
			{ name: 'image', label: 'Picture', type: 'image', max: 255, ...PATH_OR_URL },
			{ name: 'description', label: 'Description', type: 'textarea', max: 500 },
			{ name: 'enabled', label: 'On', type: 'checkbox', help: 'Only shows that are on are in the schedule (/community/radio).' }
		],
		onInsert: radioChanged,
		onDelete: radioChanged,
		onUpdate: radioChanged
	},
	{
		key: 'maintenance-tasks',
		section: 'community',
		table: 'website_maintenance_tasks',
		title: 'Maintenance tasks',
		singular: 'maintenance task',
		orderBy: 'id',
		timestamps: true,
		list: ['task', 'completed'],
		fields: [
			{ name: 'task', label: 'Task', type: 'text', required: true, max: 255 },
			{ name: 'completed', label: 'Done', type: 'checkbox' }
		]
	},
	{
		key: 'wordfilter',
		section: 'security',
		table: 'website_wordfilter',
		title: 'Word filter',
		singular: 'word',
		orderBy: 'word',
		timestamps: true,
		list: ['word'],
		fields: [{ name: 'word', label: 'Word', type: 'text', required: true, max: 255 }]
	},
	{
		key: 'beta-codes',
		section: 'security',
		table: 'website_beta_codes',
		title: 'Beta codes',
		singular: 'beta code',
		orderBy: 'id',
		timestamps: true,
		list: ['code', 'user_id'],
		generator: { field: 'code', make: betaCode, max: 100 },
		fields: [
			{ name: 'code', label: 'Code', type: 'text', required: true, max: 255, pattern: /^[A-Za-z0-9_-]{4,255}$/, patternHint: 'At least 4 letters, digits, - or _.', initial: betaCode },
			{
				name: 'user_id',
				label: 'Player ID',
				type: 'number',
				min: 1,
				max: 2147483647,
				help: 'Empty: the code is free to use (at sign-up, or on the maintenance page). A player ID: that player holds the code and may log in during maintenance (setting maintenance_beta_access).'
			}
		]
	},
	{
		key: 'categories',
		section: 'shop',
		table: 'website_shop_categories',
		title: 'Shop categories',
		singular: 'shop category',
		orderBy: 'sort_order',
		timestamps: true,
		list: ['name', 'slug', 'is_active'],
		fields: [
			{ name: 'name', label: 'Name', type: 'text', required: true, max: 255 },
			{ name: 'slug', label: 'Address', type: 'text', required: true, max: 100, pattern: /^[a-z0-9-]+$/, patternHint: 'Lower-case letters, digits and dashes.', help: '/shop/...' },
			{ name: 'icon', label: 'Icon', type: 'image', max: 255, ...PATH_OR_URL },
			{ name: 'sort_order', label: 'Order (low first)', type: 'number', required: true, min: 0, max: 100000 },
			{ name: 'is_active', label: 'Shown', type: 'checkbox' }
		]
	},
	{
		key: 'items',
		section: 'shop',
		valuable: true,
		table: 'website_shop_items',
		title: 'Shop items',
		singular: 'shop item',
		orderBy: 'name',
		timestamps: true,
		list: ['name', 'type', 'type_value', 'is_active'],
		fields: [
			{ name: 'name', label: 'Name', type: 'text', required: true, max: 255 },
			{ name: 'image', label: 'Image', type: 'image', max: 255, ...PATH_OR_URL, help: 'Empty: the currency icon, the badge or the furni icon.' },
			{ name: 'type', label: 'Type', type: 'select', required: true, options: async () => ITEM_TYPES.map((value) => ({ value, label: value })) },
			{ name: 'type_value', label: 'Value', type: 'text', required: true, max: 255, help: 'currency: credits:100 / duckets:50 / diamonds:25 / points:10 · furniture: items_base id · badge: CODE;CODE2 · rank: rank id (not a staff rank)' },
			{ name: 'is_active', label: 'Active', type: 'checkbox' }
		],
		check: (values): Record<string, string> => {
			const problem = checkTypeValue(String(values.type ?? ''), String(values.type_value ?? ''));
			return problem ? { type_value: problem } : {};
		}
	},
	{
		key: 'packages',
		section: 'shop',
		valuable: true,
		table: 'website_shop_packages',
		title: 'Shop packages',
		singular: 'shop package',
		orderBy: 'sort_order',
		timestamps: true,
		list: ['name', 'price', 'website_shop_category_id', 'stock'],
		fields: [
			{ name: 'website_shop_category_id', label: 'Category', type: 'select', options: shopCategories },
			{ name: 'name', label: 'Name', type: 'text', required: true, max: 255 },
			{ name: 'description', label: 'Description', type: 'textarea', max: 5000 },
			{ name: 'image', label: 'Image', type: 'image', max: 255, ...PATH_OR_URL, help: 'A banner of 800 x 186 px; the habbo-template theme shows its right end on the tile. Ready to use: /images/shop/offer_HC_31d.png, offer_HC_6m, offer_HC_12m, offer_BC_14d, offer_BC_31d, offer_BC_3m, offer_BC_HC_CR_combo, offer_credits2, offer_credits4, offer_credits6, offer_silver, offer_silver2, offer_sc_500_mar26, offer_sc_1000_mar26 (.png)' },
			{ name: 'price', label: 'Price in cents', type: 'number', required: true, min: 0, max: 100000000, help: '500 = 5.00' },
			{ name: 'min_rank', label: 'Lowest rank', type: 'number', min: 1, max: 1000 },
			{ name: 'max_rank', label: 'Highest rank', type: 'number', min: 1, max: 1000 },
			{ name: 'limit_per_user', label: 'Times one player may buy it', type: 'number', min: 1, max: 100000 },
			{ name: 'stock', label: 'Stock', type: 'number', counter: true, min: 0, max: 100000000, help: 'Empty: unlimited' },
			{ name: 'is_giftable', label: 'May be bought for someone else', type: 'checkbox' },
			{ name: 'available_from', label: 'For sale from', type: 'datetime' },
			{ name: 'available_to', label: 'For sale until', type: 'datetime' },
			{ name: 'sort_order', label: 'Order (low first)', type: 'number', required: true, min: 0, max: 100000 }
		]
	},
	{
		key: 'package-items',
		section: 'shop',
		valuable: true,
		table: 'website_shop_package_items',
		title: 'Package contents',
		singular: 'package content',
		orderBy: 'website_shop_package_id',
		timestamps: true,
		list: ['website_shop_package_id', 'website_shop_item_id', 'quantity'],
		fields: [
			{ name: 'website_shop_package_id', label: 'Package', type: 'select', required: true, options: shopPackages },
			{ name: 'website_shop_item_id', label: 'Item', type: 'select', required: true, options: shopItems },
			{ name: 'quantity', label: 'Quantity', type: 'number', required: true, min: 1, max: 1000 }
		]
	},
	{
		key: 'vouchers',
		section: 'shop',
		valuable: true,
		table: 'website_shop_vouchers',
		title: 'Shop vouchers',
		singular: 'shop voucher',
		orderBy: 'id',
		timestamps: true,
		list: ['code', 'amount', 'use_count', 'max_uses', 'expires_at'],
		fields: [
			// A new voucher starts with a random 16-character code (about 95 bits): nobody guesses that one.
			{ name: 'code', label: 'Code', type: 'text', required: true, max: 255, pattern: /^[A-Za-z0-9_-]{4,255}$/, patternHint: 'At least 4 letters, digits, - or _.', initial: () => randomCode(16) },
			{ name: 'amount', label: 'Adds to the balance (cents)', type: 'number', required: true, min: 1, max: 100000000 },
			{ name: 'max_uses', label: 'Uses in total', type: 'number', required: true, min: 1, max: 1000000 },
			{ name: 'use_count', label: 'Used so far', type: 'number', counter: true, required: true, initial: () => '0', min: 0, max: 1000000 },
			{ name: 'expires_at', label: 'Expires', type: 'datetime' }
		]
	},
	{
		key: 'categories',
		section: 'homes',
		table: 'home_categories',
		title: 'Sticker categories',
		singular: 'sticker category',
		orderBy: 'order',
		timestamps: true,
		list: ['name', 'order'],
		fields: [
			{ name: 'name', label: 'Name', type: 'text', required: true, max: 255 },
			{ name: 'icon', label: 'Icon', type: 'text', max: 255, ...PATH_OR_URL },
			{ name: 'order', label: 'Order (low first)', type: 'number', required: true, min: 0, max: 100000 }
		],
		// Its stickers stay, without a category (as AtomCMS).
		onDelete: async (id) => {
			await db().updateTable('home_items').set({ home_category_id: null }).where('home_category_id', '=', id).execute();
		}
	},
	{
		key: 'items',
		section: 'homes',
		table: 'home_items',
		title: 'Home items',
		singular: 'home item',
		orderBy: 'type',
		timestamps: true,
		list: ['name', 'type', 'home_category_id', 'price', 'currency_type', 'enabled'],
		fields: [
			{ name: 'type', label: 'Type', type: 'select', required: true, options: async () => [{ value: 's', label: 'Sticker' }, { value: 'n', label: 'Note' }, { value: 'w', label: 'Widget' }, { value: 'b', label: 'Background' }] },
			{ name: 'home_category_id', label: 'Sticker category', type: 'select', options: homeCategories, help: 'Stickers only.' },
			{ name: 'name', label: 'Name', type: 'text', required: true, max: 255, help: 'A widget is picked by its name: My Profile, My Friends, My Guestbook, My Badges, My Rooms, My Groups or My Rating.' },
			{ name: 'image', label: 'Image', type: 'text', required: true, max: 255, ...PATH_OR_URL },
			{ name: 'price', label: 'Price', type: 'number', required: true, min: 0, max: 100000000 },
			{ name: 'currency_type', label: 'Currency', type: 'select', required: true, options: async () => [-1, 0, 5, 101].map((value) => ({ value: String(value), label: HOME_CURRENCIES[value] })) },
			{ name: 'limit', label: 'Sold at most (in total)', type: 'number', min: 1, max: 100000000, help: 'Empty: unlimited' },
			{ name: 'total_bought', label: 'Sold so far', type: 'number', counter: true, required: true, initial: () => '0', min: 0, max: 100000000 },
			{ name: 'order', label: 'Order (low first)', type: 'number', required: true, min: 0, max: 100000 },
			{ name: 'enabled', label: 'For sale', type: 'checkbox' }
		],
		check: (values): Record<string, string> => (values.type !== 's' && values.home_category_id !== null ? { home_category_id: 'Only stickers have a category.' } : {}),
		// Players' copies of a deleted item go with it (as AtomCMS).
		onDelete: async (id) => {
			await db().deleteFrom('user_home_items').where('home_item_id', '=', id).execute();
		}
	},
	{
		key: 'seasons',
		section: 'battlepass',
		table: 'octane_cms_bp_seasons',
		title: 'Seasons',
		singular: 'season',
		orderBy: 'starts_at',
		orderDesc: true,
		timestamps: true,
		list: ['name', 'starts_at', 'ends_at', 'max_tier', 'gold_price', 'published'],
		fields: [
			{ name: 'name', label: 'Name', type: 'text', required: true, max: 80, help: 'Like "Season 1: Winter Wonderland".' },
			{ name: 'description', label: 'Description', type: 'textarea', max: 500 },
			{ name: 'starts_at', label: 'Starts', type: 'datetime', required: true },
			{ name: 'ends_at', label: 'Ends', type: 'datetime', required: true, help: 'Players can still claim the rewards they reached for 3 days after the end.' },
			{ name: 'max_tier', label: 'Tiers', type: 'number', required: true, min: 1, max: 200 },
			{ name: 'tier_xp', label: 'XP for tier 1', type: 'number', required: true, min: 1, max: 1000000 },
			{ name: 'tier_growth', label: 'Extra XP per next tier', type: 'number', required: true, min: 0, max: 1000000, help: 'Each next tier costs this much more XP than the one before. 0: every tier costs the same.' },
			{ name: 'gold_price', label: 'Gold pass price', type: 'number', required: true, min: 0, max: 100000000, help: '0: the Gold pass is free.' },
			{ name: 'gold_currency', label: 'Gold pass currency', type: 'select', required: true, options: choices(GOLD_CURRENCIES) },
			{ name: 'accent', label: 'Accent colour', type: 'color', required: true },
			{ name: 'banner', label: 'Banner image', type: 'image', max: 255, ...PATH_OR_URL, help: 'Shown behind the season title; a wide picture works best.' },
			{ name: 'published', label: 'Published', type: 'checkbox', help: 'Only published seasons are shown. Seasons should not overlap: the one that started last is shown.' }
		],
		check: (values): Record<string, string> =>
			values.starts_at instanceof Date && values.ends_at instanceof Date && values.ends_at <= values.starts_at ? { ends_at: 'The season must end after it starts.' } : {},
		// Everything of the season goes with it (missions for every season stay).
		onDelete: async (id) => {
			for (const name of ['octane_cms_bp_rewards', 'octane_cms_bp_missions', 'octane_cms_bp_players', 'octane_cms_bp_claims', 'octane_cms_bp_xp_log', 'octane_cms_bp_prizes', 'octane_cms_bp_prize_awards']) {
				await sql`DELETE FROM ${sql.table(name)} WHERE season_id = ${id}`.execute(db());
			}
		}
	},
	{
		key: 'rewards',
		section: 'battlepass',
		valuable: true,
		table: 'octane_cms_bp_rewards',
		title: 'Rewards',
		singular: 'reward',
		orderBy: 'tier',
		timestamps: true,
		duplicable: true,
		list: ['season_id', 'tier', 'track', 'type', 'value', 'amount', 'label', 'featured'],
		fields: [
			{ name: 'season_id', label: 'Season', type: 'select', required: true, options: bpSeasons },
			{ name: 'tier', label: 'Tier', type: 'number', required: true, min: 1, max: 200 },
			{ name: 'track', label: 'Track', type: 'select', required: true, options: async () => [{ value: 'free', label: 'Free' }, { value: 'gold', label: 'Gold' }] },
			{ name: 'type', label: 'Reward', type: 'select', required: true, options: choices(REWARD_TYPES) },
			{ name: 'value', label: 'Value', type: 'text', max: 100, help: 'Badge: the badge code (ADM). Furni: the items_base id; it arrives as a gift. Clothing: the clothing id. Empty for currencies and Habbo Club.' },
			{ name: 'amount', label: 'Amount', type: 'number', required: true, min: 1, max: 100000000, help: 'Currencies: how much. Habbo Club: days. Furni: how many. Badges and clothing: 1.' },
			{ name: 'label', label: 'Name', type: 'text', max: 80, help: 'The name players see. Empty: "500 Credits", "Badge" and so on.' },
			{ name: 'image', label: 'Image', type: 'image', max: 255, ...PATH_OR_URL, help: 'Empty: the currency icon, the badge or the furni icon.' },
			{ name: 'featured', label: 'Featured', type: 'checkbox', help: 'Shines on the track, to draw the eye to the best rewards.' }
		],
		check: checkReward,
		onDelete: async (id) => {
			await db().deleteFrom('octane_cms_bp_claims').where('reward_id', '=', id).execute();
		}
	},
	{
		key: 'prizes',
		section: 'battlepass',
		valuable: true,
		table: 'octane_cms_bp_prizes',
		title: 'Top player prizes',
		singular: 'top player prize',
		orderBy: 'rank_from',
		timestamps: true,
		duplicable: true,
		list: ['season_id', 'rank_from', 'rank_to', 'type', 'value', 'amount', 'label'],
		fields: [
			{ name: 'season_id', label: 'Season', type: 'select', required: true, options: bpSeasons },
			{ name: 'rank_from', label: 'From rank', type: 'number', required: true, min: 1, max: 1000, help: 'The best player is rank 1 (most XP; on a tie, who started first).' },
			{ name: 'rank_to', label: 'To rank', type: 'number', required: true, min: 1, max: 1000, help: 'The same as "From rank" for one place; 4 to 10 gives every player from 4th to 10th this prize.' },
			{ name: 'type', label: 'Prize', type: 'select', required: true, options: choices(REWARD_TYPES) },
			{ name: 'value', label: 'Value', type: 'text', max: 100, help: 'Badge: the badge code (ADM). Furni: the items_base id; it arrives as a gift. Clothing: the clothing id. Empty for currencies and Habbo Club.' },
			{ name: 'amount', label: 'Amount', type: 'number', required: true, min: 1, max: 100000000, help: 'Currencies: how much. Habbo Club: days. Furni: how many. Badges and clothing: 1.' },
			{ name: 'label', label: 'Name', type: 'text', max: 80, help: 'The name players see. Empty: "500 Credits", "Badge" and so on.' },
			{ name: 'image', label: 'Image', type: 'image', max: 255, ...PATH_OR_URL, help: 'Empty: the currency icon, the badge or the furni icon.' }
		],
		check: (values): Record<string, string> => (Number(values.rank_to) < Number(values.rank_from) ? { rank_to: 'At least "From rank".' } : checkReward(values)),
		// Prizes are sent once, when the season ends; a removed prize is no longer sent.
		onDelete: async (id) => {
			await db().deleteFrom('octane_cms_bp_prize_awards').where('prize_id', '=', id).where('status', '!=', 'delivered').execute();
		}
	},
	{
		key: 'missions',
		section: 'battlepass',
		table: 'octane_cms_bp_missions',
		title: 'Missions',
		singular: 'mission',
		orderBy: 'position',
		timestamps: true,
		duplicable: true,
		list: ['title', 'season_id', 'period', 'metric', 'target', 'xp', 'gold_only', 'enabled'],
		fields: [
			{ name: 'title', label: 'Title', type: 'text', required: true, max: 80, help: 'Like "Give 3 respects".' },
			{ name: 'description', label: 'Description', type: 'text', max: 255 },
			{ name: 'season_id', label: 'Season', type: 'select', options: bpSeasons, help: 'Empty: in every season.' },
			{ name: 'period', label: 'Repeats', type: 'select', required: true, options: choices(MISSION_PERIODS), help: 'Daily missions start over every day, weekly ones every Monday; a season mission is done once per season.' },
			{
				name: 'metric',
				label: 'What counts',
				type: 'select',
				required: true,
				options: choices(MISSION_METRICS),
				help: Object.values(MISSION_METRICS)
					.map((metric) => `${metric.label}: ${metric.help}`)
					.join(' ')
			},
			{ name: 'target', label: 'Target', type: 'number', required: true, min: 1, max: 1000000, help: 'How much of it (minutes, respects, ...). 1 for "Open the battle pass" and "Visit the hotel".' },
			{ name: 'xp', label: 'XP', type: 'number', required: true, min: 1, max: 1000000 },
			{ name: 'gold_only', label: 'Gold pass only', type: 'checkbox' },
			{ name: 'enabled', label: 'Active', type: 'checkbox' },
			{ name: 'position', label: 'Order (low first)', type: 'number', required: true, min: -100000, max: 100000 }
		],
		check: (values): Record<string, string> => (FLAG_METRICS.has(values.metric as MissionMetric) && Number(values.target) !== 1 ? { target: 'This mission is done or not: the target is 1.' } : {}),
		onDelete: async (id) => {
			await db().deleteFrom('octane_cms_bp_mission_runs').where('mission_id', '=', id).execute();
		},
		// The players' starting counts were noted for what the mission counted before (a claimed "Open the battle
		// pass" run even notes 0): kept, a mission changed to "Make new friends" would be done at once with every
		// friend the player ever made. Unclaimed runs start over; a claimed one stays claimed for its period.
		onUpdate: async (id, before, after) => {
			if (!missionCountsSomethingElse(before, after)) return;
			await db().deleteFrom('octane_cms_bp_mission_runs').where('mission_id', '=', id).where('claimed_at', 'is', null).execute();
		}
	}
];

/** True when an edit changes what a mission counts, or the period its runs are noted for. */
export const missionCountsSomethingElse = (before: Values | null, after: Values): boolean =>
	before !== null && (String(before.metric) !== String(after.metric) || String(before.period) !== String(after.period));

export const resource = (key: string, section: string): Resource | null => RESOURCES.find((item) => item.key === key && item.section === section) ?? null;

export type Values = Record<string, string | number | null | Date>;

/** Checks and converts the submitted fields; returns the row values or the field errors. */
export const readForm = async (item: Resource, form: FormData): Promise<{ values: Values } | { errors: Record<string, string> }> => {
	const values: Values = {};
	const errors: Record<string, string> = {};

	for (const field of item.fields) {
		const raw = String(form.get(field.name) ?? '').trim();

		if (field.type === 'checkbox') {
			values[field.name] = form.has(field.name) ? 1 : 0;
			continue;
		}

		if (raw === '') {
			if (field.required) errors[field.name] = 'This field is required.';
			values[field.name] = null;
			continue;
		}

		if (field.max !== undefined && field.type !== 'number' && raw.length > field.max) errors[field.name] = `At most ${field.max} characters.`;
		else if (field.pattern && !field.pattern.test(raw)) errors[field.name] = field.patternHint ?? 'This value is not allowed.';
		else if (field.type === 'number') {
			const number = Number(raw);
			if (!Number.isInteger(number) || (field.min !== undefined && number < field.min) || (field.max !== undefined && number > field.max)) errors[field.name] = 'A whole number in range.';
			else values[field.name] = number;
			continue;
		} else if (field.type === 'color' && !/^#[0-9a-fA-F]{6}$/.test(raw)) errors[field.name] = 'A colour like #327fa8.';
		else if (field.type === 'datetime') {
			const date = new Date(raw);
			if (Number.isNaN(date.getTime())) errors[field.name] = 'A date and time.';
			else values[field.name] = date;
			continue;
		} else if (field.type === 'select' && field.options && !(await field.options()).some((option) => option.value === raw)) errors[field.name] = 'Choose one of the options.';

		values[field.name] = field.type === 'select' && /^\d+$/.test(raw) && field.name.endsWith('_id') ? Number(raw) : field.html ? cleanHtml(raw) : raw;
	}

	if (item.check && Object.keys(errors).length === 0) Object.assign(errors, item.check(values));

	// A position is for a rank or for a team, never both.
	if (item.key === 'positions') {
		const kind = values.position_kind;
		if (kind === 'rank' && values.permission_id === null) errors.permission_id = 'Choose the rank.';
		if (kind === 'team' && values.team_id === null) errors.team_id = 'Choose the team.';
		if (kind === 'rank') values.team_id = null;
		if (kind === 'team') values.permission_id = null;
	}

	return Object.keys(errors).length > 0 ? { errors } : { values };
};

// The table name comes from RESOURCES above (never from the request), so building the statements is safe.
const table = (item: Resource) => sql.table(item.table);

export const listRows = async (item: Resource): Promise<Values[]> =>
	(await sql<Values>`SELECT * FROM ${table(item)} ORDER BY ${sql.ref(item.orderBy)} ${sql.raw(item.orderDesc ? 'DESC' : 'ASC')}, id LIMIT 2000`.execute(db())).rows;

export const getRow = async (item: Resource, id: number): Promise<Values | null> =>
	(await sql<Values>`SELECT * FROM ${table(item)} WHERE id = ${id}`.execute(db())).rows[0] ?? null;

const columns = (item: Resource, values: Values) => Object.keys(values).filter((name) => item.fields.some((field) => field.name === name));

export const insertRow = async (item: Resource, values: Values): Promise<number> => {
	// An empty optional field is left out, so the table's own default applies.
	const names = columns(item, values).filter((name) => values[name] !== null);
	const data: Values = Object.fromEntries(names.map((name) => [name, values[name]]));

	if (item.timestamps) {
		data.created_at = new Date();
		data.updated_at = new Date();
	}

	const keys = Object.keys(data);
	const result = await sql`INSERT INTO ${table(item)} (${sql.join(keys.map((key) => sql.ref(key)))}) VALUES (${sql.join(keys.map((key) => data[key]))})`.execute(db());

	await item.onInsert?.();
	return Number(result.insertId);
};

/** What a counter's form field was shown with, next to it in the form. */
export const shownName = (field: string) => `${field}__was`;

/** The values to write over a row: a counter that staff left as it was shown is not among them. */
export const withoutUntouchedCounters = (item: Resource, form: FormData, values: Values): Values => {
	const untouched = item.fields.filter((field) => field.counter && form.has(shownName(field.name)) && String(form.get(shownName(field.name))).trim() === String(form.get(field.name) ?? '').trim());
	return Object.fromEntries(Object.entries(values).filter(([name]) => !untouched.some((field) => field.name === name)));
};

export const updateRow = async (item: Resource, id: number, values: Values): Promise<void> => {
	const before = item.onUpdate ? await getRow(item, id) : null;
	const names = columns(item, values);
	const assignments = names.map((name) => sql`${sql.ref(name)} = ${values[name]}`);

	if (item.timestamps) assignments.push(sql`updated_at = ${new Date()}`);

	await sql`UPDATE ${table(item)} SET ${sql.join(assignments)} WHERE id = ${id}`.execute(db());
	await item.onUpdate?.(id, before, values);
};

export const deleteRow = async (item: Resource, id: number): Promise<void> => {
	await sql`DELETE FROM ${table(item)} WHERE id = ${id}`.execute(db());
	await item.onDelete?.(id);
};

/** Field definitions without their functions, with the select options read now (for the page). */
export const formFields = async (item: Resource) =>
	Promise.all(item.fields.map(async ({ options, pattern, initial, ...field }) => ({ ...field, options: options ? await options() : null })));
