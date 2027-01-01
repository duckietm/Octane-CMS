import type { ColumnType, Generated } from 'kysely';

/**
 * The tables Octane CMS reads and writes. They are the existing Polaris / AtomCMS tables, unchanged; only the
 * columns the website uses are listed. Octane CMS's own tables are at the bottom.
 */
export interface UsersTable {
	id: Generated<number>;
	username: string;
	real_name: ColumnType<string, string | undefined, string>;
	password: string;
	mail: string | null;
	mail_verified: ColumnType<'0' | '1', '0' | '1' | undefined, '0' | '1'>;
	account_created: number;
	last_login: number;
	last_online: ColumnType<number, number | undefined, number>;
	motto: string;
	look: string;
	gender: 'M' | 'F';
	rank: ColumnType<number, number | undefined, number>;
	hidden_staff: ColumnType<number, number | undefined, number>;
	credits: ColumnType<number, number | undefined, number>;
	pixels: ColumnType<number, number | undefined, number>;
	points: ColumnType<number, number | undefined, number>;
	online: ColumnType<'0' | '1' | '2', '0' | '1' | '2' | undefined, '0' | '1' | '2'>;
	auth_ticket: ColumnType<string, string | undefined, string>;
	ip_register: string;
	ip_current: string;
	home_room: ColumnType<number, number | undefined, number>;
	referral_code: string | null;
	website_balance: ColumnType<number, number | undefined, number>;
	two_factor_secret: string | null;
	two_factor_recovery_codes: string | null;
	two_factor_confirmed_at: Date | null;
	team_id: number | null;
}

export interface WebsiteSettingsTable {
	id: Generated<number>;
	key: string;
	value: string;
	comment: string;
}

/** The hotel's ranks. What each may do is in permission_definitions, which only the hotel reads. */
export interface PermissionRanksTable {
	id: number;
	rank_name: string;
	badge: string;
	hidden_rank: number;
	staff_color: string | null;
	staff_background: string | null;
	job_description: string | null;
	prefix: string;
	prefix_color: string;
}

export interface BansTable {
	id: Generated<number>;
	user_id: number;
	ip: string;
	machine_id: string;
	user_staff_id: number;
	timestamp: number;
	ban_expire: number;
	ban_reason: string;
	type: 'account' | 'ip' | 'machine' | 'super';
}

/** Two-factor bookkeeping per player: the last accepted time step and recent wrong codes. */
export interface OctaneCmsPendingRegistrationsTable {
	token: string;
	mail: string;
	username: string;
	password: string;
	gender: string;
	look: string;
	beta_code: string;
	referral_code: string;
	ip: string;
	created_at: number;
}

export interface OctaneCmsSsoTicketsTable {
	user_id: number;
	ticket: string;
	issued_at: number;
	was_online: number;
}

export interface OctaneCmsLoginFailuresTable {
	user_id: number;
	failures: number;
	window_start: number;
}

export interface OctaneCmsTwoFactorTable {
	user_id: number;
	last_step: number;
	failures: number;
	window_start: number;
}

/** Octane CMS's own login sessions (only a hash of the cookie token is stored). */
export interface OctaneCmsSessionsTable {
	id: string;
	user_id: number;
	ip_address: string;
	user_agent: string;
	two_factor_passed: number;
	created_at: number;
	last_activity: number;
	expires_at: number;
}

/** Polaris' extra currencies: type 0 duckets, 5 diamonds, 101 points (AtomCMS CurrencyTypes). */
export interface UsersCurrencyTable {
	user_id: number;
	type: number;
	amount: number;
}

export interface WebsiteArticlesTable {
	id: Generated<number>;
	slug: string;
	title: string;
	short_story: string;
	full_story: string;
	user_id: string | number | null;
	image: string;
	can_comment: number;
	views: Generated<number>;
	category_id: Generated<number | null>;
	created_at: Date | null;
	updated_at: Date | null;
	deleted_at: Date | null;
}

export interface WebsitePasswordResetsTable {
	email: string;
	token: string;
	created_at: Date | null;
}

/** Seasonal and custom site designs (per theme): colours, pictures and when they apply. */
export interface WebsiteArticleCategoriesTable {
	id: Generated<number>;
	name: string;
	slug: string;
	color: string;
	description: string | null;
	position: number;
	created_at: Date | null;
	updated_at: Date | null;
}

export interface WebsiteThemeDesignsTable {
	id: Generated<number>;
	name: string;
	slug: string;
	accent: string;
	secondary: string;
	surface: string;
	surface_raised: string;
	surface_deep: string;
	background: string | null;
	logo: string | null;
	/** MM-DD; with ends_on a yearly window (may wrap past New Year). Both empty: always, while enabled. */
	starts_on: string | null;
	ends_on: string | null;
	priority: number;
	enabled: number;
	description: string | null;
	/** manual (enabled = live), yearly (starts_on/ends_on) or once (starts_at/ends_at). */
	schedule: Generated<string>;
	starts_at: Date | null;
	ends_at: Date | null;
	/** A message on the dashboard while the design is live (optional). */
	offer_title: string | null;
	offer_text: string | null;
	/** The theme this design is for. */
	theme: Generated<string>;
	/** Changes when the design is (re)published: players are asked again. */
	offer_key: string | null;
	created_at: Date | null;
	updated_at: Date | null;
}

export interface OctaneCmsEventsTable {
	id: Generated<number>;
	title: string;
	description: string | null;
	/** event, party, competition, quiz, building, games, official */
	category: string;
	image: string | null;
	/** The room it takes place in (the site's "Enter room" button opens the client there). */
	room_id: number | null;
	/** Who hosts it (a username). */
	host: string | null;
	starts_at: Date;
	ends_at: Date | null;
	published: number;
	/** When it was posted to Discord as new / as starting (Website settings → discord_events_*). */
	discord_announced_at: Date | null;
	discord_started_at: Date | null;
	created_at: Date | null;
	updated_at: Date | null;
}

export interface OctaneCmsBpSeasonsTable {
	id: Generated<number>;
	name: string;
	description: string | null;
	starts_at: Date;
	ends_at: Date;
	tier_xp: number;
	tier_growth: number;
	max_tier: number;
	gold_price: number;
	/** diamonds, credits, duckets or points */
	gold_currency: string;
	banner: string | null;
	accent: string;
	published: number;
	/** When the top player prizes were handed out (once, after the season ended). */
	prizes_awarded_at: Date | null;
	discord_announced_at: Date | null;
	created_at: Date | null;
	updated_at: Date | null;
}

export interface OctaneCmsBpPrizesTable {
	id: Generated<number>;
	season_id: number;
	rank_from: number;
	rank_to: number;
	type: string;
	value: string | null;
	amount: number;
	label: string | null;
	image: string | null;
	created_at: Date | null;
	updated_at: Date | null;
}

export interface OctaneCmsBpPrizeAwardsTable {
	prize_id: number;
	user_id: number;
	season_id: number;
	rank: number;
	/** pending, delivered or failed (gave up) */
	status: Generated<string>;
	attempts: Generated<number>;
	delivered_at: Date | null;
	created_at: Generated<Date>;
}

export interface OctaneCmsBpRewardsTable {
	id: Generated<number>;
	season_id: number;
	tier: number;
	/** free or gold */
	track: string;
	/** credits, duckets, diamonds, points, badge, furni, clothing, hc_days */
	type: string;
	value: string | null;
	amount: number;
	label: string | null;
	image: string | null;
	featured: number;
	created_at: Date | null;
	updated_at: Date | null;
}

export interface OctaneCmsBpMissionsTable {
	id: Generated<number>;
	season_id: number | null;
	title: string;
	description: string | null;
	/** daily, weekly or season */
	period: string;
	metric: string;
	target: number;
	xp: number;
	gold_only: number;
	enabled: number;
	position: number;
	created_at: Date | null;
	updated_at: Date | null;
}

export interface OctaneCmsBpPlayersTable {
	season_id: number;
	user_id: number;
	xp: Generated<number>;
	gold: Generated<number>;
	gold_at: Date | null;
	created_at: Generated<Date>;
}

export interface OctaneCmsBpMissionRunsTable {
	mission_id: number;
	user_id: number;
	period_key: string;
	baseline: number;
	claimed_at: Date | null;
	created_at: Generated<Date>;
}

export interface OctaneCmsBpClaimsTable {
	reward_id: number;
	user_id: number;
	season_id: number;
	/** delivering, then delivered */
	status: Generated<string>;
	claimed_at: Generated<Date>;
}

export interface OctaneCmsBpXpLogTable {
	id: Generated<number>;
	season_id: number;
	user_id: number;
	xp: number;
	source: string;
	created_at: Generated<Date>;
}

export interface OctaneCmsEventRemindersTable {
	event_id: number;
	user_id: number;
	/** The player's language when they asked (the alert is written in it). */
	locale: Generated<string>;
	sent_at: Date | null;
	created_at: Generated<Date>;
}

export interface OctaneCmsGameScoresTable {
	/** The game's key (fastfood, lostmonkey, splashduel, splatarena, lidodiving, snowstorm). */
	game: string;
	user_id: number;
	played: Generated<number>;
	wins: Generated<number>;
	/** What the game counts: stars in Fast Food, the scores of Lost Monkey's games. */
	points: Generated<number>;
	updated_at: Generated<Date>;
}

/** Lost Monkey: a player's island, as JSON (LostMonkeyIsland.toJson). */
export interface OctaneCmsLostMonkeyIslandsTable {
	user_id: number;
	state: string;
	updated_at: Generated<Date>;
}

export interface WebsiteChangelogReleasesTable {
	id: Generated<number>;
	version: string;
	title: string;
	summary: string | null;
	/** The part of the site the release is about (Shop, Housekeeping, ...). */
	area: string;
	/** stable, rc, beta, hotfix, development, ... */
	status: string;
	released_on: Date;
	published: number;
	created_at: Date | null;
	updated_at: Date | null;
}

export interface WebsiteChangelogEntriesTable {
	id: Generated<number>;
	release_id: number;
	/** new, feature, improvement, fix, change, security, design, accessibility, ... */
	type: string;
	title: string;
	body: string | null;
	position: number;
}

export interface WebsiteUserDesignsTable {
	user_id: number;
	/** ask (the dashboard asks per design), always or never. */
	mode: Generated<string>;
	/** The offer the player last answered, and how (accepted or declined). */
	offer_key: string | null;
	answer: string | null;
	updated_at: Date | null;
}

export interface WebsiteBetaCodesTable {
	id: Generated<number>;
	code: string;
	user_id: number | null;
	created_at: Date | null;
	updated_at: Date | null;
}

export interface UserReferralsTable {
	id: Generated<number>;
	user_id: number;
	referrals_total: number;
	created_at: Date | null;
	updated_at: Date | null;
}

export interface ReferralsTable {
	id: Generated<number>;
	user_id: number;
	referred_user_id: number;
	referred_user_ip: string;
	/** 0 while the referred player has not played long enough yet (migration 56). */
	counted: Generated<number>;
	created_at: Date | null;
	updated_at: Date | null;
}

export interface WebsiteWordfilterTable {
	id: Generated<number>;
	word: string;
}

export interface WebsiteMaintenanceTasksTable {
	id: Generated<number>;
	user_id: number | null;
	task: string;
	completed: number;
	created_at: Date | null;
	updated_at: Date | null;
}

export interface MessengerFriendshipsTable {
	id: Generated<number>;
	user_one_id: number;
	user_two_id: number;
}

export interface ClaimedReferralLogsTable {
	id: Generated<number>;
	user_id: number;
	ip_address: string;
	created_at: Date | null;
	updated_at: Date | null;
}

export interface UsersSettingsTable {
	user_id: number;
	online_time: number;
	respects_received: number;
	achievement_score: number;
	allow_name_change: '0' | '1';
	block_following: '0' | '1';
	block_friendrequests: '0' | '1';
	block_roominvites: '0' | '1';
	old_chat: '0' | '1';
	block_camera_follow: '0' | '1';
}

export interface WebsitePlayerPaymentsTable {
	id: Generated<number>;
	sender_id: number | null;
	sender_username: string;
	recipient_id: number | null;
	recipient_username: string;
	currency: string;
	currency_type: number;
	amount: number;
	status: 'completed' | 'refunded' | 'failed' | 'review';
	note: string | null;
	ip_address: string | null;
	created_at: ColumnType<Date, Date | undefined, never>;
}

export interface WebsiteArticleCommentsTable {
	id: Generated<number>;
	article_id: number;
	user_id: number;
	comment: string;
	created_at: Date | null;
	updated_at: Date | null;
}

export interface WebsiteArticleReactionsTable {
	id: Generated<number>;
	user_id: number;
	article_id: number;
	reaction: string;
	active: number;
	created_at: Date | null;
	updated_at: Date | null;
}

/** AtomCMS' website_permissions after its 2022_11_29 rename: permission -> lowest rank (min_rank). */
export interface WebsitePermissionsTable {
	id: Generated<number>;
	permission: string;
	min_rank: string | null;
	description: string | null;
}

export interface WebsiteTeamsTable {
	id: Generated<number>;
	rank_name: string;
	hidden_rank: number;
	badge: string | null;
	job_description: string | null;
	staff_color: string;
	staff_background: string;
}

export interface CameraWebTable {
	id: Generated<number>;
	user_id: number;
	room_id: number;
	timestamp: number;
	url: string;
	visible: number;
}

export interface WebsiteRulesTable {
	id: Generated<number>;
	category_id: Generated<number | null>;
	paragraph: string;
	rule: string;
}

export interface WebsiteRuleCategoriesTable {
	id: Generated<number>;
	name: string;
	description: string;
	badge: string;
}

export interface WebsiteOpenPositionsTable {
	id: Generated<number>;
	position_kind: 'rank' | 'team';
	permission_id: number | null;
	team_id: number | null;
	description: string;
	apply_from: Date | null;
	apply_to: Date | null;
	created_at: Date | null;
}

export interface WebsiteStaffApplicationsTable {
	id: Generated<number>;
	application_key: string | null;
	user_id: number;
	rank_id: number | null;
	team_id: number | null;
	content: string;
	status: ColumnType<string, string | undefined, string>;
	approved_by: number | null;
	approved_at: Date | null;
	rejected_by: number | null;
	rejected_at: Date | null;
	created_at: Date | null;
	updated_at: Date | null;
}

export interface WebsiteRareValueCategoriesTable {
	id: Generated<number>;
	name: string;
	badge: string;
	priority: number;
}

export interface WebsiteRareValuesTable {
	id: Generated<number>;
	category_id: number;
	item_id: number | null;
	name: string;
	credit_value: string | null;
	currency_value: string | null;
	currency_type: string;
	furniture_icon: string;
}

export interface ItemsTable {
	id: Generated<number>;
	user_id: number;
	item_id: number;
}

/** What a player has read of their notifications (notifications.ts), by the item's stable key. */
export interface OctaneCmsNotificationReadsTable {
	user_id: number;
	item_key: string;
	read_at: Generated<Date>;
}

/** The notification kinds a player switched off, comma separated. */
export interface OctaneCmsNotificationSettingsTable {
	user_id: number;
	muted: Generated<string>;
}

/** Friend requests waiting for an answer (Polaris'). */
export interface MessengerFriendrequestsTable {
	id: Generated<number>;
	user_to_id: number;
	user_from_id: number;
}

/** The emulator's room categories; caption_save is the key the client keeps each player's list mode under. */
export interface NavigatorFlatcatsTable {
	id: Generated<number>;
	min_rank: number;
	caption_save: string;
	caption: string;
	can_trade: '0' | '1';
	max_user_count: number;
	/** '1': an official category. */
	public: '0' | '1';
	/** 1: rooms shown as thumbnails. */
	list_type: number;
	order_num: number;
}

/** The emulator's featured room lists. */
export interface NavigatorPubliccatsTable {
	id: Generated<number>;
	name: string;
	image: ColumnType<'0' | '1', '0' | '1' | undefined, '0' | '1'>;
	visible: '0' | '1';
	order_num: number;
}

/** The rooms of a featured list. */
export interface NavigatorPublicsTable {
	public_cat_id: number;
	room_id: number;
	visible: '0' | '1';
}

/** One part of what a finishing position of an event wins: an amount of a currency (-1 credits) or a badge. */
export interface OctaneCmsEventPrizesTable {
	id: Generated<number>;
	event_id: number;
	position: number;
	currency_type: number | null;
	amount: Generated<number>;
	badge_code: string | null;
}

/** A winner of an event: the prize as it was then (JSON) and the parts the emulator did not hand over (JSON). */
export interface OctaneCmsEventWinnersTable {
	id: Generated<number>;
	event_id: number;
	position: number;
	user_id: number;
	prize: string;
	missed: Generated<string>;
	awarded_by: number;
	created_at: Generated<Date>;
}

/** Each currency's supply at the start of a UTC day (type -1 is credits); see housekeeping/economy.ts. */
export interface OctaneCmsEconomyDaysTable {
	day: Date;
	type: number;
	holders: number;
	total: number;
	staff: number;
}

/** A mail verification link per player (only its hash); see auth/mailVerification.ts. */
export interface OctaneCmsMailVerificationsTable {
	user_id: number;
	mail: string;
	token: string;
	created_at: number;
}

/** A top-up package: a price and a bonus on top, both cents of SHOP_CURRENCY. */
export interface OctaneCmsTopupPackagesTable {
	id: Generated<number>;
	price: number;
	bonus: Generated<number>;
	position: Generated<number>;
	active: Generated<number>;
	created_at: Date | null;
	updated_at: Date | null;
}

/** A Stripe Checkout top-up; reference is ours (client_reference_id), session_id and payment_intent are Stripe's. */
export interface OctaneCmsStripePaymentsTable {
	id: Generated<number>;
	user_id: number;
	reference: string;
	session_id: string | null;
	payment_intent: ColumnType<string | null, string | null | undefined, string | null>;
	package_id: number | null;
	/** Cents of `currency` paid. */
	amount: number;
	/** Cents of balance given on top. */
	bonus: Generated<number>;
	currency: string;
	status: string;
	description: ColumnType<string | null, string | null | undefined, string | null>;
	credited_at: ColumnType<Date | null, Date | null | undefined, Date | null>;
	created_at: Date | null;
	updated_at: Date | null;
}

/** Players online, every five minutes (UTC), for the housekeeping's charts. */
export interface OctaneCmsOnlineSamplesTable {
	sampled_at: Date;
	online: number;
}

/** A poll: a draft is unseen, an open one takes votes between its dates, a closed one shows its results. */
export interface OctaneCmsPollsTable {
	id: Generated<number>;
	title: string;
	description: string | null;
	status: 'draft' | 'active' | 'closed';
	show_results: number;
	starts_at: Date | null;
	ends_at: Date | null;
	created_by: number | null;
	created_at: ColumnType<Date, never, never>;
	updated_at: Date | null;
}

export interface OctaneCmsPollQuestionsTable {
	id: Generated<number>;
	poll_id: number;
	question: string;
	type: 'single' | 'multiple' | 'text';
	/** The choices, one per line (empty for a free-text question). */
	options: string;
	sort_order: number;
}

/** One player's answer to one question: a choice, the choices one per line, or what they wrote. */
export interface OctaneCmsPollVotesTable {
	id: Generated<number>;
	question_id: number;
	user_id: number;
	answer: string;
	created_at: ColumnType<Date, never, never>;
}

export interface OctaneCmsRankChangesTable {
	id: Generated<number>;
	user_id: number;
	from_rank: number;
	to_rank: number;
	actor_id: number | null;
	reason: string | null;
	until_at: ColumnType<Date | null, Date | null | undefined, Date | null>;
	created_at: Date;
}

/** A banned player's appeal against one ban (banAppeals.ts). */
export interface OctaneCmsBanAppealsTable {
	id: Generated<number>;
	ban_id: number;
	user_id: number;
	message: string;
	status: ColumnType<string, string | undefined, string>;
	reply: string | null;
	retry_after: number | null;
	staff_id: number | null;
	created_at: number;
	decided_at: number | null;
}

/** A staff member's note on a player (housekeeping/staffNotes.ts). */
export interface OctaneCmsStaffNotesTable {
	id: Generated<number>;
	user_id: number;
	author_id: number;
	body: string;
	pinned: ColumnType<number, number | undefined, number>;
	created_at: number;
}

export interface OctaneCmsTimedRanksTable {
	id: Generated<number>;
	user_id: number;
	rank_id: number;
	return_rank: number;
	expires_at: Date;
	actor_id: number | null;
	created_at: Date;
	ended_at: ColumnType<Date | null, Date | null | undefined, Date | null>;
	ended_how: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface OctaneCmsRolesTable {
	id: Generated<number>;
	name: string;
	description: string | null;
	color: string | null;
	created_at: Date;
}

export interface OctaneCmsRolePermissionsTable {
	role_id: number;
	permission: string;
}

export interface OctaneCmsUserRolesTable {
	user_id: number;
	role_id: number;
	granted_by: number | null;
	created_at: Date;
}

export interface OctaneCmsAuditTable {
	id: Generated<number>;
	user_id: number;
	username: string;
	action: string;
	target: string | null;
	details: string | null;
	ip_address: string | null;
	created_at: ColumnType<Date, never, never>;
}

export interface WebsiteHelpCenterCategoriesTable {
	id: Generated<number>;
	name: string;
	content: string;
	position: number;
	image_url: string | null;
	button_text: string | null;
	button_url: string | null;
	button_color: string;
	button_border_color: string;
	small_box: number;
}

/** Help articles (knowledge base): sections, each with its name per language. */
export interface OctaneCmsHelpSectionsTable {
	id: Generated<number>;
	position: number;
	created_at: Date | null;
	updated_at: Date | null;
}

export interface OctaneCmsHelpSectionTextsTable {
	section_id: number;
	locale: string;
	name: string;
}

/** A help article in a section; its title and text per language are in octane_cms_help_article_texts. */
export interface OctaneCmsHelpArticlesTable {
	id: Generated<number>;
	section_id: number;
	position: number;
	published: number;
	created_at: Date | null;
	updated_at: Date | null;
}

export interface OctaneCmsHelpArticleTextsTable {
	article_id: number;
	locale: string;
	title: string;
	body: string;
}

export interface WebsiteHelpCenterTicketsTable {
	id: Generated<number>;
	user_id: number | null;
	category_id: Generated<number | null>;
	title: string;
	content: string;
	open: number;
	created_at: Date | null;
	updated_at: Date | null;
}

export interface WebsiteHelpCenterTicketRepliesTable {
	id: Generated<number>;
	ticket_id: number;
	user_id: number;
	content: string;
	/** Whether the writer managed tickets when they wrote it (migration 71); NULL for older replies. */
	staff: ColumnType<number | null, number | null | undefined, number | null>;
	created_at: Date | null;
	updated_at: Date | null;
}

export interface WebsiteShopCategoriesTable {
	id: Generated<number>;
	name: string;
	slug: string;
	icon: string | null;
	sort_order: number;
	is_active: number;
}

export interface WebsiteShopPackagesTable {
	id: Generated<number>;
	website_shop_category_id: number | null;
	sort_order: number;
	name: string;
	description: string | null;
	image: string | null;
	price: number;
	min_rank: number | null;
	max_rank: number | null;
	limit_per_user: number | null;
	stock: number | null;
	is_giftable: number;
	available_from: Date | null;
	available_to: Date | null;
}

export interface WebsiteShopItemsTable {
	id: Generated<number>;
	name: string;
	image: string | null;
	type: string;
	type_value: string;
	is_active: number;
}

export interface WebsiteShopPackageItemsTable {
	id: Generated<number>;
	website_shop_package_id: number;
	website_shop_item_id: number;
	quantity: number;
}

export interface WebsiteShopPurchasesTable {
	id: Generated<number>;
	user_id: number;
	website_shop_package_id: number;
	gifted_to: number | null;
	created_at: Date | null;
	updated_at: Date | null;
}

export interface WebsiteShopVouchersTable {
	id: Generated<number>;
	code: string;
	max_uses: number;
	use_count: number;
	amount: number;
	expires_at: Date | null;
}

export interface WebsiteUsedShopVouchersTable {
	id: Generated<number>;
	user_id: number;
	voucher_id: number;
	/** The network it was redeemed from (an IPv4 address, or an IPv6 /64): one use per voucher per connection. */
	ip_address: string | null;
	created_at: Date | null;
	updated_at: Date | null;
}

export interface UsersBadgesTable {
	id: Generated<number>;
	user_id: number;
	slot_id: number;
	badge_code: string;
}

export interface HomeCategoriesTable {
	id: Generated<number>;
	order: number;
	name: string;
	icon: string | null;
	created_at: Date | null;
	updated_at: Date | null;
}

/** type: s sticker, n note, w widget, b background. currency_type: -1 credits, 0 duckets, 5 diamonds, 101 points. */
export interface HomeItemsTable {
	id: Generated<number>;
	home_category_id: number | null;
	type: 's' | 'n' | 'w' | 'b';
	order: number;
	name: string;
	image: string;
	price: number;
	currency_type: number;
	enabled: number;
	limit: number | null;
	total_bought: ColumnType<number, number | undefined, number>;
	created_at: Date | null;
	updated_at: Date | null;
}

export interface UserHomeItemsTable {
	id: Generated<number>;
	user_id: number;
	home_item_id: number;
	x: ColumnType<number, number | undefined, number>;
	y: ColumnType<number, number | undefined, number>;
	z: ColumnType<number, number | undefined, number>;
	placed: ColumnType<number, number | undefined, number>;
	is_reversed: ColumnType<number, number | undefined, number>;
	extra_data: string | null;
	theme: string | null;
	created_at: Date | null;
	updated_at: Date | null;
}

export interface UserHomeRatingsTable {
	id: Generated<number>;
	user_id: number;
	rated_user_id: number;
	rating: number;
}

export interface UserHomeMessagesTable {
	id: Generated<number>;
	user_id: number;
	recipient_user_id: number;
	content: string;
	created_at: Date | null;
	updated_at: Date | null;
}

export interface WebsiteDrawbadgesTable {
	id: Generated<number>;
	user_id: number;
	/** The file on disk (its name without .gif is the badge code). */
	badge_path: string;
	badge_url: string;
	badge_name: string;
	badge_desc: string;
	published: ColumnType<number, number | undefined, number>;
	created_at: Date | null;
	updated_at: Date | null;
}

export interface WebsitePaypalTransactionsTable {
	id: Generated<number>;
	user_id: number;
	/** PayPal's order id. */
	transaction_id: string;
	status: string | null;
	description: string | null;
	/** Cents of `currency`. */
	amount: number;
	currency: string;
	capture_id: ColumnType<string | null, string | null | undefined, string | null>;
	credited_at: ColumnType<Date | null, Date | null | undefined, Date | null>;
	created_at: Date | null;
	updated_at: Date | null;
	/** Cents of balance given on top (a top-up package's bonus). */
	bonus: Generated<number>;
	package_id: ColumnType<number | null, number | null | undefined, number | null>;
}

export interface WebsiteUserTagsTable {
	id: Generated<number>;
	user_id: number;
	tag: string;
	created_at: Generated<Date>;
}

export interface WebsiteSocialLoginsTable {
	id: Generated<number>;
	user_id: number;
	provider: string;
	subject: string;
	email: string | null;
	created_at: Date;
	last_used_at: Date | null;
}

/** One like of a published camera photo; a player likes a photo once. */
export interface WebsitePhotoLikesTable {
	id: Generated<number>;
	photo_id: number;
	user_id: number;
	created_at: Generated<Date>;
}

export interface TagsTable {
	id: Generated<number>;
	name: string;
	background_color: string;
	created_at: Date | null;
	updated_at: Date | null;
}

export interface TaggablesTable {
	tag_id: number;
	taggable_type: string;
	taggable_id: number;
}

/** Calls for help from the game (Polaris keeps open ones in memory and writes them back: the website only reads). */
export interface SupportTicketsTable {
	id: Generated<number>;
	/** 0 closed, 1 open, 2 picked by a moderator (Polaris' ModToolTicketState). */
	state: number;
	type: number;
	timestamp: number;
	score: number;
	sender_id: number;
	reported_id: number;
	room_id: number;
	mod_id: number;
	issue: string;
	category: number;
}

export interface SupportCfhTopicsTable {
	id: Generated<number>;
	category_id: number | null;
	name_internal: string | null;
	name_external: string | null;
}

export interface ChatlogsRoomTable {
	id: Generated<number>;
	room_id: number;
	user_from_id: number;
	user_to_id: number;
	message: string;
	timestamp: number;
}

export interface ChatlogsPrivateTable {
	id: Generated<number>;
	user_from_id: number;
	user_to_id: number;
	message: string;
	timestamp: number;
}

export interface CommandlogsTable {
	id: Generated<number>;
	user_id: number;
	timestamp: number;
	command: string;
	params: string;
	succes: 'no' | 'yes';
}

export interface EmulatorSettingsTable {
	key: string;
	value: string;
	comment: string | null;
}

export interface EmulatorTextsTable {
	key: string;
	value: string;
}

export interface AchievementsTable {
	id: Generated<number>;
	name: string;
	category: string;
	level: number;
	reward_amount: number;
	reward_type: number;
	points: number | null;
	progress_needed: number;
	/** 0 switched off, 1 open, 2 archived, 3 out of season, 4 counted by wired. An older emulator does not have these three. */
	state?: number;
	display_method?: number;
	subcategory?: string;
}

/** The emulator's achievement progress per player (one row per achievement; the level follows from the progress). */
export interface UsersAchievementsTable {
	user_id: number;
	achievement_name: string;
	progress: number;
}

export interface WordfilterTable {
	key: string;
	replacement: string;
	hide: '0' | '1';
	report: '0' | '1';
	mute: number;
}

/** The exchange's one pool (id 1) and its rules; see exchangeMarket.ts. */
export interface OctaneCmsExchangeTable {
	id: number;
	enabled: number;
	reserve_points: number;
	reserve_diamonds: number;
	fee_bps: number;
	target_rate: number;
	floor_rate: number;
	ceiling_rate: number;
	drift_bps: number;
	daily_limit: number;
	drifted_at: Date;
}

/** One trade on the exchange: buy is points in and diamonds out, sell the other way. */
export interface OctaneCmsExchangeTradesTable {
	id: Generated<number>;
	user_id: number;
	side: 'buy' | 'sell';
	amount_in: number;
	amount_out: number;
	fee: number;
	rate_after: number;
	created_at: Date;
}

/** The exchange rate at the start of each hour (UTC). */
export interface OctaneCmsExchangeRatesTable {
	hour: Date;
	rate: number;
}

export interface Database {
	octane_cms_exchange: OctaneCmsExchangeTable;
	octane_cms_exchange_trades: OctaneCmsExchangeTradesTable;
	octane_cms_exchange_rates: OctaneCmsExchangeRatesTable;
	users: UsersTable;
	website_settings: WebsiteSettingsTable;
	permission_ranks: PermissionRanksTable;
	bans: BansTable;
	octane_cms_sessions: OctaneCmsSessionsTable;
	octane_cms_two_factor: OctaneCmsTwoFactorTable;
	octane_cms_login_failures: OctaneCmsLoginFailuresTable;
	octane_cms_sso_tickets: OctaneCmsSsoTicketsTable;
	octane_cms_pending_registrations: OctaneCmsPendingRegistrationsTable;
	users_currency: UsersCurrencyTable;
	website_articles: WebsiteArticlesTable;
	website_password_resets: WebsitePasswordResetsTable;
	website_beta_codes: WebsiteBetaCodesTable;
	octane_cms_theme_designs: WebsiteThemeDesignsTable;
	octane_cms_user_designs: WebsiteUserDesignsTable;
	octane_cms_events: OctaneCmsEventsTable;
	octane_cms_event_reminders: OctaneCmsEventRemindersTable;
	octane_cms_bp_seasons: OctaneCmsBpSeasonsTable;
	octane_cms_bp_rewards: OctaneCmsBpRewardsTable;
	octane_cms_bp_missions: OctaneCmsBpMissionsTable;
	octane_cms_bp_players: OctaneCmsBpPlayersTable;
	octane_cms_bp_mission_runs: OctaneCmsBpMissionRunsTable;
	octane_cms_bp_claims: OctaneCmsBpClaimsTable;
	octane_cms_bp_xp_log: OctaneCmsBpXpLogTable;
	octane_cms_bp_prizes: OctaneCmsBpPrizesTable;
	octane_cms_bp_prize_awards: OctaneCmsBpPrizeAwardsTable;
	octane_cms_game_scores: OctaneCmsGameScoresTable;
	octane_cms_lostmonkey_islands: OctaneCmsLostMonkeyIslandsTable;
	octane_cms_changelog_releases: WebsiteChangelogReleasesTable;
	octane_cms_changelog_entries: WebsiteChangelogEntriesTable;
	octane_cms_article_categories: WebsiteArticleCategoriesTable;
	user_referrals: UserReferralsTable;
	referrals: ReferralsTable;
	website_wordfilter: WebsiteWordfilterTable;
	website_maintenance_tasks: WebsiteMaintenanceTasksTable;
	messenger_friendships: MessengerFriendshipsTable;
	claimed_referral_logs: ClaimedReferralLogsTable;
	users_settings: UsersSettingsTable;
	website_player_payments: WebsitePlayerPaymentsTable;
	website_article_comments: WebsiteArticleCommentsTable;
	website_article_reactions: WebsiteArticleReactionsTable;
	website_permissions: WebsitePermissionsTable;
	website_teams: WebsiteTeamsTable;
	camera_web: CameraWebTable;
	website_rules: WebsiteRulesTable;
	website_rule_categories: WebsiteRuleCategoriesTable;
	website_open_positions: WebsiteOpenPositionsTable;
	website_staff_applications: WebsiteStaffApplicationsTable;
	website_rare_value_categories: WebsiteRareValueCategoriesTable;
	website_rare_values: WebsiteRareValuesTable;
	items: ItemsTable;
	octane_cms_audit: OctaneCmsAuditTable;
	octane_cms_rank_changes: OctaneCmsRankChangesTable;
	octane_cms_ban_appeals: OctaneCmsBanAppealsTable;
	octane_cms_staff_notes: OctaneCmsStaffNotesTable;
	octane_cms_timed_ranks: OctaneCmsTimedRanksTable;
	octane_cms_roles: OctaneCmsRolesTable;
	octane_cms_role_permissions: OctaneCmsRolePermissionsTable;
	octane_cms_user_roles: OctaneCmsUserRolesTable;
	octane_cms_notification_reads: OctaneCmsNotificationReadsTable;
	octane_cms_notification_settings: OctaneCmsNotificationSettingsTable;
	messenger_friendrequests: MessengerFriendrequestsTable;
	navigator_flatcats: NavigatorFlatcatsTable;
	navigator_publiccats: NavigatorPubliccatsTable;
	navigator_publics: NavigatorPublicsTable;
	octane_cms_event_prizes: OctaneCmsEventPrizesTable;
	octane_cms_event_winners: OctaneCmsEventWinnersTable;
	octane_cms_topup_packages: OctaneCmsTopupPackagesTable;
	octane_cms_stripe_payments: OctaneCmsStripePaymentsTable;
	octane_cms_online_samples: OctaneCmsOnlineSamplesTable;
	octane_cms_economy_days: OctaneCmsEconomyDaysTable;
	octane_cms_mail_verifications: OctaneCmsMailVerificationsTable;
	octane_cms_polls: OctaneCmsPollsTable;
	octane_cms_poll_questions: OctaneCmsPollQuestionsTable;
	octane_cms_poll_votes: OctaneCmsPollVotesTable;
	website_help_center_categories: WebsiteHelpCenterCategoriesTable;
	octane_cms_help_sections: OctaneCmsHelpSectionsTable;
	octane_cms_help_section_texts: OctaneCmsHelpSectionTextsTable;
	octane_cms_help_articles: OctaneCmsHelpArticlesTable;
	octane_cms_help_article_texts: OctaneCmsHelpArticleTextsTable;
	website_help_center_tickets: WebsiteHelpCenterTicketsTable;
	website_help_center_ticket_replies: WebsiteHelpCenterTicketRepliesTable;
	website_shop_categories: WebsiteShopCategoriesTable;
	website_shop_packages: WebsiteShopPackagesTable;
	website_shop_items: WebsiteShopItemsTable;
	website_shop_package_items: WebsiteShopPackageItemsTable;
	website_shop_purchases: WebsiteShopPurchasesTable;
	website_shop_vouchers: WebsiteShopVouchersTable;
	website_used_shop_vouchers: WebsiteUsedShopVouchersTable;
	users_badges: UsersBadgesTable;
	home_categories: HomeCategoriesTable;
	home_items: HomeItemsTable;
	user_home_items: UserHomeItemsTable;
	user_home_ratings: UserHomeRatingsTable;
	user_home_messages: UserHomeMessagesTable;
	website_drawbadges: WebsiteDrawbadgesTable;
	website_paypal_transactions: WebsitePaypalTransactionsTable;
	website_user_tags: WebsiteUserTagsTable;
	website_social_logins: WebsiteSocialLoginsTable;
	website_photo_likes: WebsitePhotoLikesTable;
	tags: TagsTable;
	taggables: TaggablesTable;
	chatlogs_room: ChatlogsRoomTable;
	support_tickets: SupportTicketsTable;
	support_cfh_topics: SupportCfhTopicsTable;
	chatlogs_private: ChatlogsPrivateTable;
	commandlogs: CommandlogsTable;
	emulator_settings: EmulatorSettingsTable;
	emulator_texts: EmulatorTextsTable;
	achievements: AchievementsTable;
	users_achievements: UsersAchievementsTable;
	wordfilter: WordfilterTable;
}
