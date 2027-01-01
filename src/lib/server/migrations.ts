import { seedHelpArticles } from './help/seed';
import { sql, type Kysely } from 'kysely';
import type { Database } from './db/schema';
import defaultHomeItems from './homes/defaultItems.json';
import { themeDesignSeeds } from './themeSettings';
import { env } from './env';
import { rankChangeFromAudit } from './housekeeping/rankHistory';

/** What the captcha switches say in the housekeeping. */
const TURNSTILE_SWITCH = '1 = Cloudflare Turnstile on the login, register and application forms (needs both its keys)';
const RECAPTCHA_SWITCH = '1 = Google reCAPTCHA on the login, register and application forms (needs both its keys)';

/** What the captcha key settings say in the housekeeping (the .env keys are not used any more). */
const CAPTCHA_KEY_COMMENTS: [key: string, comment: string][] = [
	['cloudflare_turnstile_site_key', 'Cloudflare Turnstile site key (with Polaris kept in emulator_settings too: login.turnstile.sitekey)'],
	['cloudflare_turnstile_secret_key', 'Cloudflare Turnstile secret key, never shown again once saved (with Polaris kept in emulator_settings too: login.turnstile.secretkey)'],
	['google_recaptcha_site_key', 'Google reCAPTCHA (v2 checkbox) site key'],
	['google_recaptcha_secret_key', 'Google reCAPTCHA secret key, never shown again once saved']
];

/**
 * Octane CMS's own database setup. Every change is a numbered migration that runs once, in order, at startup
 * (recorded in octane_cms_migrations, under a MySQL lock so two processes never run one twice). The hotel tables
 * belong to the emulator (Polaris); Octane CMS only adds its own website_* tables and a few columns to users,
 * permission_ranks and camera_web. Table names match AtomCMS', so a hotel moving from AtomCMS keeps its data: every
 * statement is "if missing".
 *
 * Add a change by appending a migration with the next number; never edit one that has shipped.
 */
type Db = Kysely<Database>;

interface Migration {
	id: number;
	name: string;
	up: (db: Db) => Promise<void>;
}

const TABLE = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';

const run = (db: Db, statement: string) => sql.raw(statement).execute(db);

const create = (db: Db, name: string, columns: string) => run(db, `CREATE TABLE IF NOT EXISTS \`${name}\` (${columns}) ${TABLE}`);

/** Adds a column when the table has none of that name (works on MySQL and MariaDB alike). */
export const addColumn = async (db: Db, table: string, column: string, definition: string): Promise<void> => {
	const found = await sql<{ n: number }>`SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ${table} AND column_name = ${column}`.execute(db);

	if (Number(found.rows[0]?.n) === 0) await run(db, `ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
};

const tableExists = async (db: Db, table: string): Promise<boolean> => {
	const found = await sql<{ n: number }>`SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ${table}`.execute(db);
	return Number(found.rows[0]?.n) > 0;
};

const columnExists = async (db: Db, table: string, column: string): Promise<boolean> => {
	const found = await sql<{ n: number }>`SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ${table} AND column_name = ${column}`.execute(db);
	return Number(found.rows[0]?.n) > 0;
};

/**
 * The tables this CMS added later have octane_cms_ names: an older site (Hubbo Prime) may have tables called
 * website_article_categories and the like with columns of its own. A table an earlier version of this CMS made under
 * the website_ name is renamed (only when it has exactly this CMS' columns); anyone else's table is left alone.
 */
const adoptTable = async (db: Db, from: string, to: string, required: string[], optional: string[] = []): Promise<void> => {
	const columns = async (table: string) =>
		(await sql<{ name: string }>`SELECT column_name AS name FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ${table}`.execute(db)).rows.map((row) => row.name.toLowerCase());
	if ((await columns(to)).length) return;
	const found = await columns(from);
	if (!found.length || !required.every((column) => found.includes(column))) return;
	if (!found.every((column) => required.includes(column) || optional.includes(column))) return;
	await run(db, `RENAME TABLE \`${from}\` TO \`${to}\``);
};

const DESIGN_COLUMNS = ['id', 'name', 'slug', 'accent', 'secondary', 'surface', 'surface_raised', 'surface_deep', 'background', 'logo', 'starts_on', 'ends_on', 'priority', 'enabled', 'created_at', 'updated_at'];
const DESIGN_LATER = ['description', 'schedule', 'starts_at', 'ends_at', 'offer_title', 'offer_text', 'theme', 'offer_key'];

/** The site designs table: taken over from an earlier version (website_theme_designs) or made. */
const designsTable = async (db: Db): Promise<void> => {
	await adoptTable(db, 'website_theme_designs', 'octane_cms_theme_designs', DESIGN_COLUMNS, DESIGN_LATER);
	await create(db, 'octane_cms_theme_designs', `id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, name VARCHAR(100) NOT NULL, slug VARCHAR(64) NOT NULL UNIQUE,
		accent CHAR(7) NOT NULL, secondary CHAR(7) NOT NULL, surface CHAR(7) NOT NULL, surface_raised CHAR(7) NOT NULL, surface_deep CHAR(7) NOT NULL,
		background VARCHAR(255) NULL, logo VARCHAR(255) NULL, starts_on CHAR(5) NULL, ends_on CHAR(5) NULL, priority INT NOT NULL DEFAULT 0,
		enabled TINYINT(1) NOT NULL DEFAULT 0, ${stamps}`);
};

/** The article categories table: taken over from an earlier version (website_article_categories) or made. */
const categoriesTable = async (db: Db): Promise<void> => {
	await adoptTable(db, 'website_article_categories', 'octane_cms_article_categories', ['id', 'name', 'slug', 'color', 'position', 'created_at', 'updated_at'], ['description']);
	await create(db, 'octane_cms_article_categories', `id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, name VARCHAR(50) NOT NULL, slug VARCHAR(60) NOT NULL UNIQUE,
		color CHAR(7) NOT NULL DEFAULT '#327fa8', position INT NOT NULL DEFAULT 0, ${stamps}`);
};

/** The players' design choices: taken over from an earlier version (website_user_designs) or made. */
const userDesignsTable = async (db: Db): Promise<void> => {
	await adoptTable(db, 'website_user_designs', 'octane_cms_user_designs', ['user_id', 'mode', 'offer_key', 'answer', 'updated_at']);
	await create(db, 'octane_cms_user_designs', `user_id INT UNSIGNED NOT NULL PRIMARY KEY, mode VARCHAR(10) NOT NULL DEFAULT 'ask',
		offer_key CHAR(36) NULL, answer VARCHAR(10) NULL, updated_at TIMESTAMP NULL`);
};

/**
 * website_permissions started with key / value / comment and AtomCMS renamed them to permission / min_rank /
 * description (2022_11_29). A table still on the old names (an old AtomCMS, or an early Octane CMS build) is renamed.
 */
const renameOldPermissionColumns = async (db: Db): Promise<void> => {
	if (!(await columnExists(db, 'website_permissions', 'key')) || (await columnExists(db, 'website_permissions', 'permission'))) return;

	await run(db, 'ALTER TABLE website_permissions CHANGE `key` permission VARCHAR(255) NOT NULL, CHANGE `value` min_rank VARCHAR(255) NULL, CHANGE `comment` description VARCHAR(255) NULL');
};

const stamps = '`created_at` TIMESTAMP NULL, `updated_at` TIMESTAMP NULL';

/** The website settings a fresh hotel starts with (AtomCMS' defaults, adapted to Octane CMS). */
export const DEFAULT_SETTINGS: [key: string, value: string, comment: string][] = [
	['hotel_name', 'Hotel', 'The name of the hotel'],
	['rcon_ip', '127.0.0.1', 'The RCON address of the emulator'],
	['rcon_port', '3001', 'The RCON port of the emulator'],
	['start_motto', 'Welcome to the hotel!', 'The motto of a new player'],
	['start_credits', '5000', 'Credits a new player starts with'],
	['start_look', 'hr-100-61.hd-180-1.ch-210-66.lg-270-110.sh-305-62', 'The look of a new player who picks none'],
	['avatar_imager', 'https://www.habbo.com/habbo-imaging/avatarimage?figure=', 'The avatar imager (figure is appended)'],
	['referrals_needed', '5', 'Referrals needed to claim the referral reward'],
	['referral_reward_amount', '30', 'Diamonds given for a referral reward'],
	['discord_invitation_link', '', 'Invitation link of the Discord server'],
	['discord_widget_id', '', 'Discord server ID for the widget on the me page'],
	['min_staff_rank', '4', 'The lowest rank counted as staff'],
	['min_rank_to_see_hidden_staff', '6', 'The lowest rank that sees hidden staff'],
	['badges_path', '/c_images/album1584/', 'Where badge images are (URL)'],
	['leaderboard_show_staff', '0', '1 = staff (min_staff_rank and up) are on the leaderboards too'],
	['reception_images_path', '/c_images/reception/', 'Where the reception images are (URL; the client login screen look of simple-theme)'],
	['maintenance_enabled', '0', '1 = maintenance on'],
	['min_maintenance_login_rank', '5', 'The lowest rank that may use the site during maintenance'],
	['maintenance_message', "We're working very hard on making the hotel even better. We will be back soon!", 'The maintenance message'],
	['username_regex', '/^[a-zA-Z0-9_.-]+$/u', 'Allowed usernames (PHP-style regex)'],
	['max_accounts_per_ip', '2', 'Accounts that may be registered per address'],
	['google_recaptcha_enabled', '0', RECAPTCHA_SWITCH],
	['google_recaptcha_site_key', '', CAPTCHA_KEY_COMMENTS[2][1]],
	['google_recaptcha_secret_key', '', CAPTCHA_KEY_COMMENTS[3][1]],
	['cloudflare_turnstile_enabled', '0', TURNSTILE_SWITCH],
	['cloudflare_turnstile_site_key', '', CAPTCHA_KEY_COMMENTS[0][1]],
	['cloudflare_turnstile_secret_key', '', CAPTCHA_KEY_COMMENTS[1][1]],
	['cms_logo', '/assets/images/octane-cms-logo.png', 'Logo'],
	['cms_header', '/assets/images/kasja_mepage_header.png', 'Header image'],
	['cms_me_backdrop', '/assets/images/kasja_mepage_image.png', 'Backdrop of the me page'],
	['hotel_home_room', '0', 'Home room of a new player'],
	['force_staff_2fa', '0', '1 = staff must use two-factor authentication'],
	['website_wordfilter_enabled', '1', '1 = the website word filter is on'],
	['requires_beta_code', '0', '1 = registration needs a beta code'],
	['disable_registration', '0', '1 = registration is closed'],
	['max_comment_per_article', '2', 'Comments one player may post per article'],
	['nitro_path', '/client/nitro', 'Where the Nitro client (index.html) is'],
	['enable_caching', '0', '1 = cache some community pages'],
	['cache_timer', '5', 'Minutes community pages are cached']
];

/** The website permissions a fresh hotel starts with: key -> lowest rank (AtomCMS' defaults). */
export const DEFAULT_PERMISSIONS: [key: string, minRank: string, comment: string][] = [
	['housekeeping_access', '7', 'Lowest rank with access to the housekeeping'],
	['delete_article_comments', '7', 'Lowest rank that deletes article comments of others'],
	['manage_website_tickets', '7', 'Lowest rank that views and answers the tickets of others'],
	['delete_website_tickets', '7', 'Lowest rank that deletes the tickets of others'],
	['delete_website_ticket_replies', '7', 'Lowest rank that deletes ticket replies'],
	['generate_logo', '7', 'Lowest rank that uses the logo generator']
];

/** One permission per housekeeping section (lowest rank); housekeeping_access opens the housekeeping itself. */
export const HOUSEKEEPING_PERMISSIONS: [key: string, minRank: string, comment: string][] = [
	['housekeeping_settings', '7', 'Lowest rank that edits the website settings and permissions'],
	['housekeeping_articles', '6', 'Lowest rank that writes and edits news articles'],
	['housekeeping_users', '6', 'Lowest rank that edits players (rank, motto, mail, two-factor)'],
	['housekeeping_bans', '5', 'Lowest rank that bans and unbans players'],
	['housekeeping_audit', '7', 'Lowest rank that reads the housekeeping log']
];

/** Housekeeping part 2 (migration 8). */
export const HOUSEKEEPING_PERMISSIONS_2: [key: string, minRank: string, comment: string][] = [
	['housekeeping_community', '6', 'Lowest rank that edits teams, rules, open positions, rare values and maintenance tasks'],
	['housekeeping_applications', '6', 'Lowest rank that approves and rejects staff and team applications'],
	['housekeeping_security', '7', 'Lowest rank that edits the word filter and beta codes'],
	['housekeeping_payments', '7', 'Lowest rank that reads the player payments log']
];

/** Housekeeping part 3 (migration 16): moderation and hotel sections. */
export const HOUSEKEEPING_PERMISSIONS_3: [key: string, minRank: string, comment: string][] = [
	['housekeeping_chatlogs', '5', 'Lowest rank that reads room chat logs'],
	['housekeeping_chatlogs_private', '7', 'Lowest rank that also reads private messages (every look is logged)'],
	['housekeeping_commandlogs', '6', 'Lowest rank that reads the command log'],
	['housekeeping_photos', '5', 'Lowest rank that hides, shows and deletes camera photos'],
	['housekeeping_ranks', '7', 'Lowest rank that edits rank names, badges and staff colours'],
	['housekeeping_emulator', '7', 'Lowest rank that edits the emulator settings and texts']
];

/** Housekeeping part 4 (migration 18): hotel content. */
export const HOUSEKEEPING_PERMISSIONS_4: [key: string, minRank: string, comment: string][] = [
	['housekeeping_achievements', '7', 'Lowest rank that edits achievements (levels, rewards, points)'],
	['housekeeping_wordfilter', '6', 'Lowest rank that edits the hotel chat word filter'],
	['housekeeping_ads', '6', 'Lowest rank that uploads and deletes room ad images']
];

export const MIGRATIONS: Migration[] = [
	{
		id: 1,
		name: 'sessions',
		up: (db) =>
			create(db, 'octane_cms_sessions', `
				id CHAR(64) NOT NULL PRIMARY KEY, user_id INT NOT NULL, ip_address VARCHAR(45) NOT NULL DEFAULT '',
				user_agent VARCHAR(255) NOT NULL DEFAULT '', two_factor_passed TINYINT(1) NOT NULL DEFAULT 0,
				created_at INT UNSIGNED NOT NULL, last_activity INT UNSIGNED NOT NULL, expires_at INT UNSIGNED NOT NULL,
				KEY octane_cms_sessions_user (user_id), KEY octane_cms_sessions_expires (expires_at)`).then(() => undefined)
	},
	{
		id: 2,
		name: 'columns on the emulator tables',
		up: async (db) => {
			await addColumn(db, 'users', 'two_factor_secret', 'TEXT NULL');
			await addColumn(db, 'users', 'two_factor_recovery_codes', 'TEXT NULL');
			await addColumn(db, 'users', 'two_factor_confirmed_at', 'TIMESTAMP NULL');
			await addColumn(db, 'users', 'referral_code', 'VARCHAR(255) NULL');
			await addColumn(db, 'users', 'hidden_staff', 'TINYINT(1) NOT NULL DEFAULT 0');
			await addColumn(db, 'users', 'website_balance', 'INT NOT NULL DEFAULT 0');
			await addColumn(db, 'users', 'team_id', 'BIGINT UNSIGNED NULL');
			await addColumn(db, 'permission_ranks', 'hidden_rank', 'TINYINT(1) NOT NULL DEFAULT 0');
			await addColumn(db, 'permission_ranks', 'job_description', "VARCHAR(255) NOT NULL DEFAULT 'Here to help'");
			await addColumn(db, 'permission_ranks', 'staff_color', "VARCHAR(8) NOT NULL DEFAULT '#327fa8'");
			await addColumn(db, 'permission_ranks', 'staff_background', "VARCHAR(255) NOT NULL DEFAULT 'staff-bg.png'");

			if (await tableExists(db, 'camera_web')) await addColumn(db, 'camera_web', 'visible', 'TINYINT(1) NOT NULL DEFAULT 1');
		}
	},
	{
		id: 3,
		name: 'settings and permissions',
		up: async (db) => {
			await create(db, 'website_settings', 'id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, `key` VARCHAR(255) NOT NULL UNIQUE, `value` TEXT NULL, `comment` VARCHAR(255) NOT NULL DEFAULT \'\'');
			await create(db, 'website_permissions', `id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, permission VARCHAR(255) NOT NULL UNIQUE, min_rank VARCHAR(255) NULL, description VARCHAR(255) NULL, ${stamps}`);
			await renameOldPermissionColumns(db);

			for (const [key, value, comment] of DEFAULT_SETTINGS) {
				await sql`INSERT IGNORE INTO website_settings (\`key\`, \`value\`, \`comment\`) VALUES (${key}, ${value}, ${comment})`.execute(db);
			}

			for (const [key, value, comment] of DEFAULT_PERMISSIONS) {
				await sql`INSERT IGNORE INTO website_permissions (permission, min_rank, description, created_at, updated_at) VALUES (${key}, ${value}, ${comment}, NOW(), NOW())`.execute(db);
			}
		}
	},
	{
		id: 4,
		name: 'accounts',
		up: async (db) => {
			await create(db, 'website_password_resets', 'email VARCHAR(255) NOT NULL, token VARCHAR(255) NOT NULL PRIMARY KEY, created_at TIMESTAMP NULL, KEY website_password_resets_email (email)');
			await create(db, 'website_beta_codes', `id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, code VARCHAR(255) NOT NULL UNIQUE, user_id INT NULL, ${stamps}`);
			await create(db, 'user_referrals', `id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL, referrals_total BIGINT UNSIGNED NOT NULL DEFAULT 0, ${stamps}, KEY user_referrals_user (user_id)`);
			await create(db, 'referrals', `id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL, referred_user_id BIGINT UNSIGNED NOT NULL, referred_user_ip VARCHAR(255) NOT NULL, ${stamps}, KEY referrals_user (user_id)`);
			await create(db, 'claimed_referral_logs', `id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL, ip_address VARCHAR(255) NOT NULL, ${stamps}, KEY claimed_referral_logs_user (user_id)`);
			await create(db, 'website_wordfilter', `id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, word VARCHAR(255) NOT NULL UNIQUE, ${stamps}`);
			await create(db, 'website_maintenance_tasks', `id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id INT NULL, task VARCHAR(255) NOT NULL, completed TINYINT(1) NOT NULL DEFAULT 0, ${stamps}`);
			await create(db, 'website_player_payments', `
				id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, sender_id INT NULL, sender_username VARCHAR(50) NOT NULL, recipient_id INT NULL,
				recipient_username VARCHAR(50) NOT NULL, currency VARCHAR(20) NOT NULL, currency_type INT NOT NULL, amount INT UNSIGNED NOT NULL,
				status VARCHAR(10) NOT NULL, note VARCHAR(255) NULL, ip_address VARCHAR(45) NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
				KEY website_player_payments_sender (sender_id, currency, created_at), KEY website_player_payments_status (status, created_at)`);
		}
	},
	{
		id: 5,
		name: 'news and community',
		up: async (db) => {
			await create(db, 'website_articles', `
				id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, slug VARCHAR(255) NOT NULL UNIQUE, title VARCHAR(255) NOT NULL, short_story VARCHAR(255) NOT NULL,
				full_story LONGTEXT NOT NULL, user_id VARCHAR(255) NOT NULL, image VARCHAR(255) NOT NULL DEFAULT 'website_news_images/default.png',
				can_comment TINYINT(1) NOT NULL DEFAULT 1, ${stamps}, deleted_at TIMESTAMP NULL`);
			await create(db, 'website_article_comments', `id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, article_id BIGINT UNSIGNED NOT NULL, user_id INT NOT NULL, comment VARCHAR(255) NOT NULL, ${stamps}, KEY website_article_comments_article (article_id)`);
			await create(db, 'website_article_reactions', `
				id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id INT UNSIGNED NOT NULL, article_id BIGINT UNSIGNED NOT NULL, reaction VARCHAR(50) NOT NULL,
				active TINYINT(1) NOT NULL DEFAULT 1, ${stamps}, UNIQUE KEY website_article_reactions_unique (article_id, user_id, reaction)`);
			await create(db, 'website_teams', `
				id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, rank_name VARCHAR(255) NOT NULL UNIQUE, hidden_rank TINYINT(1) NOT NULL DEFAULT 0, badge VARCHAR(255) NULL,
				job_description VARCHAR(255) NULL, staff_color VARCHAR(255) NOT NULL DEFAULT '#327fa8', staff_background VARCHAR(255) NOT NULL DEFAULT 'staff-bg.png', ${stamps}`);
			await create(db, 'website_rule_categories', `id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, name VARCHAR(255) NOT NULL UNIQUE, description VARCHAR(255) NOT NULL, badge VARCHAR(255) NOT NULL, ${stamps}`);
			await create(db, 'website_rules', `id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, category_id BIGINT UNSIGNED NULL, paragraph VARCHAR(8) NOT NULL, rule TEXT NOT NULL, ${stamps}`);
			await create(db, 'website_open_positions', `
				id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, position_kind VARCHAR(255) NOT NULL DEFAULT 'rank', permission_id INT NULL, team_id BIGINT UNSIGNED NULL,
				description VARCHAR(255) NOT NULL, apply_from TIMESTAMP NULL, apply_to TIMESTAMP NULL, ${stamps}`);
			await create(db, 'website_staff_applications', `
				id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, application_key VARCHAR(255) NULL, user_id INT NOT NULL, rank_id INT NULL, team_id BIGINT UNSIGNED NULL,
				content TEXT NOT NULL, status VARCHAR(20) NOT NULL DEFAULT 'pending', ${stamps}, UNIQUE KEY staff_applications_key_unique (application_key), KEY website_staff_applications_user (user_id)`);
			await create(db, 'website_rare_value_categories', `id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, name VARCHAR(255) NOT NULL UNIQUE, badge VARCHAR(255) NOT NULL, priority INT UNSIGNED NOT NULL DEFAULT 1, ${stamps}`);
			await create(db, 'website_rare_values', `
				id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, category_id BIGINT UNSIGNED NOT NULL, item_id INT NULL, name VARCHAR(255) NOT NULL, credit_value VARCHAR(255) NULL,
				currency_value VARCHAR(255) NULL, currency_type VARCHAR(255) NOT NULL DEFAULT 'diamonds', furniture_icon VARCHAR(255) NOT NULL, ${stamps},
				KEY website_rare_values_item (item_id), KEY website_rare_values_name (name)`);
		}
	},
	{
		id: 6,
		name: 'website_permissions column names',
		up: renameOldPermissionColumns
	},
	{
		id: 7,
		name: 'housekeeping',
		up: async (db) => {
			await create(db, 'octane_cms_audit', `
				id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL, username VARCHAR(50) NOT NULL, action VARCHAR(100) NOT NULL,
				target VARCHAR(255) NULL, details TEXT NULL, ip_address VARCHAR(45) NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
				KEY octane_cms_audit_created (created_at), KEY octane_cms_audit_user (user_id)`);

			for (const [key, value, comment] of HOUSEKEEPING_PERMISSIONS) {
				await sql`INSERT IGNORE INTO website_permissions (permission, min_rank, description, created_at, updated_at) VALUES (${key}, ${value}, ${comment}, NOW(), NOW())`.execute(db);
			}
		}
	},
	{
		id: 8,
		name: 'housekeeping part 2',
		up: async (db) => {
			await addColumn(db, 'website_staff_applications', 'approved_by', 'INT NULL');
			await addColumn(db, 'website_staff_applications', 'approved_at', 'TIMESTAMP NULL');
			await addColumn(db, 'website_staff_applications', 'rejected_by', 'INT NULL');
			await addColumn(db, 'website_staff_applications', 'rejected_at', 'TIMESTAMP NULL');

			for (const [key, value, comment] of HOUSEKEEPING_PERMISSIONS_2) {
				await sql`INSERT IGNORE INTO website_permissions (permission, min_rank, description, created_at, updated_at) VALUES (${key}, ${value}, ${comment}, NOW(), NOW())`.execute(db);
			}
		}
	},
	{
		id: 9,
		name: 'help center',
		up: async (db) => {
			await create(db, 'website_help_center_categories', `
				id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, name VARCHAR(255) NOT NULL UNIQUE, content TEXT NOT NULL, position INT UNSIGNED NOT NULL DEFAULT 1,
				image_url VARCHAR(255) NULL, button_text VARCHAR(255) NULL, button_url VARCHAR(255) NULL, button_color VARCHAR(16) NOT NULL DEFAULT '#eeb425',
				button_border_color VARCHAR(16) NOT NULL DEFAULT '#facc15', small_box TINYINT(1) NOT NULL DEFAULT 0, ${stamps}`);
			await create(db, 'website_help_center_tickets', `
				id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id INT NULL, category_id BIGINT UNSIGNED NULL, title VARCHAR(255) NOT NULL, content TEXT NOT NULL,
				open TINYINT(1) NOT NULL DEFAULT 1, ${stamps}, KEY website_help_center_tickets_user (user_id), KEY website_help_center_tickets_open (open)`);
			await create(db, 'website_help_center_ticket_replies', `
				id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, ticket_id BIGINT UNSIGNED NOT NULL, user_id INT NOT NULL, content TEXT NOT NULL, ${stamps},
				KEY website_help_center_ticket_replies_ticket (ticket_id)`);
		}
	},
	{
		id: 10,
		name: 'shop',
		up: async (db) => {
			await create(db, 'website_shop_categories', `
				id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, name VARCHAR(255) NOT NULL, slug VARCHAR(255) NOT NULL UNIQUE, icon VARCHAR(255) NULL,
				sort_order INT UNSIGNED NOT NULL DEFAULT 0, is_active TINYINT(1) NOT NULL DEFAULT 1, ${stamps}`);
			await create(db, 'website_shop_packages', `
				id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, website_shop_category_id BIGINT UNSIGNED NULL, sort_order INT UNSIGNED NOT NULL DEFAULT 0, name VARCHAR(255) NOT NULL,
				description TEXT NULL, image VARCHAR(255) NULL, price INT UNSIGNED NOT NULL, min_rank INT UNSIGNED NULL, max_rank INT UNSIGNED NULL, limit_per_user INT UNSIGNED NULL,
				stock INT UNSIGNED NULL, is_giftable TINYINT(1) NOT NULL DEFAULT 1, available_from TIMESTAMP NULL, available_to TIMESTAMP NULL, ${stamps}`);
			await create(db, 'website_shop_items', `
				id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, name VARCHAR(255) NOT NULL, image VARCHAR(255) NULL, type VARCHAR(255) NOT NULL, type_value VARCHAR(255) NOT NULL,
				is_active TINYINT(1) NOT NULL DEFAULT 1, ${stamps}`);
			await create(db, 'website_shop_package_items', `
				id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, website_shop_package_id BIGINT UNSIGNED NOT NULL, website_shop_item_id BIGINT UNSIGNED NOT NULL,
				quantity INT UNSIGNED NOT NULL DEFAULT 1, ${stamps}, UNIQUE KEY package_item_unique (website_shop_package_id, website_shop_item_id)`);
			await create(db, 'website_shop_purchases', `
				id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL, website_shop_package_id BIGINT UNSIGNED NOT NULL, gifted_to INT NULL, ${stamps},
				KEY website_shop_purchases_user (user_id, website_shop_package_id)`);
			await create(db, 'website_shop_vouchers', `
				id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, code VARCHAR(255) NOT NULL UNIQUE, max_uses INT UNSIGNED NOT NULL DEFAULT 1, use_count INT UNSIGNED NOT NULL DEFAULT 0,
				amount BIGINT UNSIGNED NOT NULL, expires_at TIMESTAMP NULL, ${stamps}`);
			await create(db, 'website_used_shop_vouchers', `
				id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL, voucher_id BIGINT UNSIGNED NOT NULL, ${stamps},
				UNIQUE KEY website_used_shop_vouchers_unique (user_id, voucher_id)`);

			await sql`INSERT IGNORE INTO website_permissions (permission, min_rank, description, created_at, updated_at) VALUES ('housekeeping_shop', '7', 'Lowest rank that edits the shop and shop balances', NOW(), NOW())`.execute(db);
		}
	},
	{
		id: 11,
		name: 'user homes',
		up: async (db) => {
			await create(db, 'home_categories', `id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, \`order\` INT NOT NULL DEFAULT 0, name VARCHAR(255) NOT NULL, icon VARCHAR(255) NULL, ${stamps}`);
			await create(db, 'home_items', `
				id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, home_category_id BIGINT UNSIGNED NULL, type CHAR(1) NOT NULL, \`order\` INT NOT NULL DEFAULT 0,
				name VARCHAR(255) NOT NULL, image VARCHAR(255) NOT NULL, price INT NOT NULL, currency_type INT NOT NULL DEFAULT -1, enabled TINYINT(1) NOT NULL DEFAULT 1,
				\`limit\` INT NULL, total_bought INT NOT NULL DEFAULT 0, ${stamps}, KEY home_items_category (home_category_id), KEY home_items_type (type)`);
			await create(db, 'user_home_items', `
				id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL, home_item_id BIGINT UNSIGNED NOT NULL, x INT NOT NULL DEFAULT 0, y INT NOT NULL DEFAULT 0,
				z INT NOT NULL DEFAULT 0, placed TINYINT(1) NOT NULL DEFAULT 0, is_reversed TINYINT(1) NOT NULL DEFAULT 0, extra_data TEXT NULL, theme VARCHAR(15) NULL, ${stamps},
				KEY user_home_items_user (user_id, placed), KEY user_home_items_item (home_item_id)`);
			await create(db, 'user_home_ratings', `
				id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL, rated_user_id INT NOT NULL, rating INT NOT NULL,
				UNIQUE KEY user_home_ratings_user_id_rated_user_id_unique (user_id, rated_user_id), KEY user_home_ratings_rated (rated_user_id)`);
			await create(db, 'user_home_messages', `
				id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL, recipient_user_id INT NOT NULL, content TEXT NOT NULL, ${stamps},
				KEY user_home_messages_recipient (recipient_user_id, created_at), KEY user_home_messages_user (user_id, created_at)`);

			await seedHomeItems(db);

			await sql`INSERT IGNORE INTO website_settings (\`key\`, \`value\`, \`comment\`) VALUES ('group_badges_path', '', 'Where group badge images are (URL, the badge code and .gif are appended); empty = no group badges on homes')`.execute(db);

			await sql`INSERT IGNORE INTO website_permissions (permission, min_rank, description, created_at, updated_at) VALUES ('housekeeping_homes', '7', 'Lowest rank that edits the home shop (categories and items)', NOW(), NOW())`.execute(db);
		}
	},
	{
		id: 12,
		name: 'badge drawer',
		up: async (db) => {
			await create(db, 'website_drawbadges', `
				id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL, badge_path VARCHAR(255) NOT NULL, badge_url VARCHAR(255) NOT NULL,
				badge_name VARCHAR(255) NOT NULL, badge_desc VARCHAR(255) NOT NULL, published TINYINT(1) NOT NULL DEFAULT 0, ${stamps}, KEY website_drawbadges_user (user_id)`);

			for (const [key, value, comment] of [
				['drawbadge_currency_value', '150', 'What a drawn badge costs'],
				['drawbadge_currency_type', 'credits', 'The currency of a drawn badge (credits, duckets, diamonds, points)']
			]) {
				await sql`INSERT IGNORE INTO website_settings (\`key\`, \`value\`, \`comment\`) VALUES (${key}, ${value}, ${comment})`.execute(db);
			}

			await sql`INSERT IGNORE INTO website_permissions (permission, min_rank, description, created_at, updated_at) VALUES ('housekeeping_badges', '6', 'Lowest rank that publishes, edits and deletes drawn badges', NOW(), NOW())`.execute(db);
		}
	},
	{
		id: 13,
		name: 'paypal top-ups',
		up: async (db) => {
			// amount is in cents of `currency`; one capture credits one order (unique capture_id).
			await create(db, 'website_paypal_transactions', `
				id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL, transaction_id VARCHAR(255) NOT NULL, status VARCHAR(255) NULL,
				description VARCHAR(512) NULL, amount INT NOT NULL, currency VARCHAR(255) NOT NULL DEFAULT 'EUR', capture_id VARCHAR(255) NULL, credited_at TIMESTAMP NULL, ${stamps},
				UNIQUE KEY website_paypal_transactions_transaction_id_unique (transaction_id), UNIQUE KEY website_paypal_transactions_capture_id_unique (capture_id),
				KEY website_paypal_transactions_user (user_id)`);
		}
	},
	{
		id: 14,
		name: 'player tags and article tags',
		up: async (db) => {
			await create(db, 'website_user_tags', `
				id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL, tag VARCHAR(25) NOT NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
				UNIQUE KEY website_user_tags_unique (user_id, tag), KEY website_user_tags_tag (tag)`);
			// AtomCMS' article tags (tags + the polymorphic taggables).
			await create(db, 'tags', `id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, name VARCHAR(255) NOT NULL, background_color VARCHAR(10) NOT NULL, ${stamps}`);
			await create(db, 'taggables', `tag_id BIGINT UNSIGNED NOT NULL, taggable_type VARCHAR(255) NOT NULL, taggable_id BIGINT UNSIGNED NOT NULL, KEY taggables_taggable_type_taggable_id_index (taggable_type, taggable_id), KEY taggables_tag (tag_id)`);
			await sql`INSERT IGNORE INTO website_settings (\`key\`, \`value\`, \`comment\`) VALUES ('max_user_tags', '8', 'How many tags a player may have')`.execute(db);
		}
	},
	{
		id: 15,
		name: 'octane cms logo',
		// The AtomCMS logo files are gone; a hotel still on that default gets the Octane CMS logo. A logo of its own stays.
		up: async (db) => {
			await sql`UPDATE website_settings SET \`value\` = '/assets/images/octane-cms-logo.png'
				WHERE \`key\` = 'cms_logo' AND \`value\` IN ('/assets/images/kasja_atomlogo.png', '/assets/images/kasja_atomlogo.jpeg', '/assets/images/kasja_atomlogo_old.png', '')`.execute(db);
		}
	},
	{
		id: 16,
		name: 'housekeeping part 3',
		up: async (db) => {
			for (const [key, value, comment] of HOUSEKEEPING_PERMISSIONS_3) {
				await sql`INSERT IGNORE INTO website_permissions (permission, min_rank, description, created_at, updated_at) VALUES (${key}, ${value}, ${comment}, NOW(), NOW())`.execute(db);
			}
		}
	},
	{
		id: 17,
		name: 'social logins',
		// Which Google / Facebook / Apple account signs in as which player (one of each per player).
		up: async (db) => {
			await create(db, 'website_social_logins', `id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL, provider VARCHAR(16) NOT NULL,
				subject VARCHAR(255) NOT NULL, email VARCHAR(255) NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, last_used_at TIMESTAMP NULL,
				UNIQUE KEY social_logins_subject (provider, subject), UNIQUE KEY social_logins_user (user_id, provider)`);
		}},
	{
		id: 18,
		name: 'housekeeping part 4',
		up: async (db) => {
			for (const [key, value, comment] of HOUSEKEEPING_PERMISSIONS_4) {
				await sql`INSERT IGNORE INTO website_permissions (permission, min_rank, description, created_at, updated_at) VALUES (${key}, ${value}, ${comment}, NOW(), NOW())`.execute(db);
			}
			await sql`INSERT IGNORE INTO website_settings (\`key\`, \`value\`, \`comment\`) VALUES ('ads_picture_path', '/gamedata/custom/', 'Where room ad images are (URL; the file name is appended)')`.execute(db);
		}},
	{
		id: 19,
		name: 'player currencies',
		up: async (db) => {
			await sql`INSERT IGNORE INTO website_permissions (permission, min_rank, description, created_at, updated_at)
				VALUES ('housekeeping_currencies', '7', 'Lowest rank that gives or takes hotel currencies on the player page', NOW(), NOW())`.execute(db);
		}
	},
	{
		id: 20,
		name: 'room gallery and fansites',
		up: async (db) => {
			await sql`INSERT IGNORE INTO website_settings (\`key\`, \`value\`, \`comment\`) VALUES
				('room_thumbnail_url', '', 'Room thumbnails for the Room Gallery, as the client setting thumbnails.url: %thumbnail% is the room id (empty: no pictures)'),
				('fansites', '', 'The fansites page: one per line, Name | https://link | what it is about')`.execute(db);
		}
	},
	{
		id: 21,
		name: 'photo likes',
		// Who liked which published camera photo (camera_web); the unique key keeps it to one like per player.
		up: async (db) => {
			await create(db, 'website_photo_likes', `id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, photo_id INT NOT NULL, user_id INT NOT NULL,
				created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE KEY photo_likes_once (photo_id, user_id), KEY photo_likes_user (user_id)`);
		}
	},
	{
		id: 22,
		name: 'captcha from env',
		// Turnstile / reCAPTCHA now follow their .env keys alone; the old switches stay for AtomCMS but say so.
		up: async (db) => {
			await sql`UPDATE website_settings SET \`comment\` = 'Not used by Octane-CMS: Turnstile is on when TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY are in .env'
				WHERE \`key\` = 'cloudflare_turnstile_enabled'`.execute(db);
			await sql`UPDATE website_settings SET \`comment\` = 'Not used by Octane-CMS: reCAPTCHA is on when GOOGLE_RECAPTCHA_SITE_KEY and GOOGLE_RECAPTCHA_SECRET_KEY are in .env'
				WHERE \`key\` = 'google_recaptcha_enabled'`.execute(db);
		}
	},
	{
		id: 23,
		name: 'reception images',
		up: async (db) => {
			await sql`INSERT IGNORE INTO website_settings (\`key\`, \`value\`, \`comment\`)
				VALUES ('reception_images_path', '/c_images/reception/', 'Where the reception images are (URL; the client login screen look of simple-theme)')`.execute(db);
		}
	},
	{
		id: 24,
		name: 'leaderboard staff',
		up: async (db) => {
			await sql`INSERT IGNORE INTO website_settings (\`key\`, \`value\`, \`comment\`)
				VALUES ('leaderboard_show_staff', '0', '1 = staff (min_staff_rank and up) are on the leaderboards too')`.execute(db);
		}
	},
	{
		id: 25,
		name: 'two-factor attempts',
		up: async (db) => {
			// Per player: the last accepted code's time step (a code works once) and the wrong codes in the current
			// window, kept in the database so a restart does not reset them.
			await create(db, 'octane_cms_two_factor', `user_id INT NOT NULL PRIMARY KEY, last_step BIGINT NOT NULL DEFAULT -1,
				failures INT UNSIGNED NOT NULL DEFAULT 0, window_start INT UNSIGNED NOT NULL DEFAULT 0`);
		}
	},
	{
		id: 26,
		name: 'voucher addresses',
		up: async (db) => {
			// Where a voucher was redeemed, so one person with many accounts gets it once, not once per account.
			await addColumn(db, 'website_used_shop_vouchers', 'ip_address', 'VARCHAR(64) NULL');
			const index = await sql<{ n: number }>`SELECT COUNT(*) AS n FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'website_used_shop_vouchers' AND index_name = 'website_used_shop_vouchers_address'`.execute(db);
			if (Number(index.rows[0]?.n) === 0) await run(db, 'CREATE INDEX website_used_shop_vouchers_address ON website_used_shop_vouchers (voucher_id, ip_address)');
		}
	},
	{
		id: 27,
		name: 'beta testers during maintenance',
		up: async (db) => {
			await sql`INSERT IGNORE INTO website_settings (\`key\`, \`value\`, \`comment\`)
				VALUES ('maintenance_beta_access', '1', '1 = players holding a beta code may log in during maintenance')`.execute(db);
		}
	},
	{
		id: 28,
		name: 'site designs',
		up: async (db) => {
			// Seasonal and custom looks a theme can wear: colours, background, logo, and when they apply.
			await designsTable(db);
			// A theme's starter designs come from its own theme.json ("designs"), seeded once for the themes that are here.
		}
	},
	{
		id: 29,
		name: 'article views',
		up: async (db) => {
			// How often an article was read (the Prime newsroom shows it and sorts by it).
			await addColumn(db, 'website_articles', 'views', 'INT UNSIGNED NOT NULL DEFAULT 0');
		}
	},
	{
		id: 30,
		name: 'article categories',
		up: async (db) => {
			// One category per article (news, updates, events...), next to the free tags.
			await categoriesTable(db);
			await addColumn(db, 'website_articles', 'category_id', 'BIGINT UNSIGNED NULL');
			const index = await sql<{ n: number }>`SELECT COUNT(*) AS n FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'website_articles' AND index_name = 'website_articles_category'`.execute(db);
			if (Number(index.rows[0]?.n) === 0) await run(db, 'CREATE INDEX website_articles_category ON website_articles (category_id)');
			// The Hubbo Prime newsroom's categories; the hotel renames, removes or adds its own in the housekeeping.
			await run(db, `INSERT IGNORE INTO octane_cms_article_categories (name, slug, color, position, created_at, updated_at) VALUES
				('Updates', 'updates', '#4da3ff', 1, NOW(), NOW()), ('Events', 'events', '#ff8a3d', 2, NOW(), NOW()),
				('Community', 'community', '#8edb32', 3, NOW(), NOW()), ('Development', 'development', '#b07cff', 4, NOW(), NOW()),
				('Hotel', 'hotel', '#1fc8c3', 5, NOW(), NOW()), ('Maintenance', 'maintenance', '#ffcb45', 6, NOW(), NOW()),
				('Competitions', 'competitions', '#ff5c8a', 7, NOW(), NOW())`);
		}
	},
	{
		id: 31,
		name: 'article category descriptions',
		up: async (db) => {
			// A line about the category, shown on the news page when it is chosen.
			await categoriesTable(db);
			await addColumn(db, 'octane_cms_article_categories', 'description', 'VARCHAR(255) NULL');
		}
	},
	{
		id: 32,
		name: 'site design publishing',
		up: async (db) => {
			// How a design goes live: manual (on/off), yearly (MM-DD window) or once (a date and time window), plus a
			// description for the housekeeping and an optional message on the dashboard while it is live.
			await designsTable(db);
			await addColumn(db, 'octane_cms_theme_designs', 'description', 'VARCHAR(255) NULL');
			await addColumn(db, 'octane_cms_theme_designs', 'schedule', "VARCHAR(10) NOT NULL DEFAULT 'yearly'");
			await addColumn(db, 'octane_cms_theme_designs', 'starts_at', 'DATETIME NULL');
			await addColumn(db, 'octane_cms_theme_designs', 'ends_at', 'DATETIME NULL');
			await addColumn(db, 'octane_cms_theme_designs', 'offer_title', 'VARCHAR(100) NULL');
			await addColumn(db, 'octane_cms_theme_designs', 'offer_text', 'VARCHAR(500) NULL');
			// The seasons without dates are events: switched on by hand.
			await run(db, "UPDATE octane_cms_theme_designs SET schedule = 'manual' WHERE starts_on IS NULL AND ends_on IS NULL");
			const describe = (slug: string, text: string) => sql`UPDATE octane_cms_theme_designs SET description = ${text} WHERE slug = ${slug} AND description IS NULL`.execute(db);
			await describe('prime_opening', 'The biggest show in the hotel: fireworks, laser light, golden rain, fountains of sparks and a glowing entrance.');
			await describe('hubbo_festival', 'An elegant festival night with a big lotus stage, light architecture, water installations and a sparkling night sky.');
			await describe('neon_nights', 'Midnight blue, electric cyan and violet over a glowing hotel skyline.');
			await describe('first_anniversary', 'Midnight blue, champagne gold and an elegant first anniversary evening in the hotel.');
			await describe('valentine', 'Ruby red, rosé and warm gold with hearts, roses and romantic hotel lights.');
			await describe('spring', 'Fresh leaf green, blossom pink and soft morning light around the hotel entrance.');
			await describe('easter', 'Pastel pink, mint and lavender with flowers, Easter eggs and playful details.');
			await describe('summer', 'Petrol, turquoise and sun gold in front of a warm hotel panorama.');
			await describe('pride', 'The biggest pride festival in the hotel with rainbow fireworks, laser light, fountains, confetti and festival arches.');
			await describe('autumn', 'Copper leaves, warm orange and golden light for a calm, cosy hotel season.');
			await describe('halloween', 'Midnight violet, pumpkin orange and playfully spooky hotel details without horror.');
			await describe('winter', 'Ice blue, cool cyan and fresh snow: wintry without Christmas decorations.');
			await describe('christmas', 'Ruby red, warm gold and dark fir green with a festive hotel panorama.');
		}
	},
	{
		id: 33,
		name: 'designs per theme and player choice',
		up: async (db) => {
			// Every design belongs to one theme; the designs made so far (the first seasons) were the Prime theme's.
			await designsTable(db);
			await addColumn(db, 'octane_cms_theme_designs', 'theme', "VARCHAR(64) NOT NULL DEFAULT ''");
			await run(db, "UPDATE octane_cms_theme_designs SET theme = 'prime-theme' WHERE theme = ''");
			// Changes when a design is (re)published: players are asked again.
			await addColumn(db, 'octane_cms_theme_designs', 'offer_key', 'CHAR(36) NULL');
			await run(db, 'UPDATE octane_cms_theme_designs SET offer_key = UUID() WHERE offer_key IS NULL');
			// Per player: follow the seasons always, never, or when asked (with the answer to the latest offer).
			await userDesignsTable(db);
		}
	},
	{
		id: 34,
		name: 'changelog',
		// Replaced by 35: these names could be the old Prime site's own changelog tables.
		up: async () => {}
	},
	{
		id: 35,
		name: 'changelog tables of our own',
		up: async (db) => {
			// The hotel's releases (version, title, summary, area, status, date) and their changes, kept in the housekeeping.
			await create(db, 'octane_cms_changelog_releases', `id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, version VARCHAR(40) NOT NULL UNIQUE,
				title VARCHAR(150) NOT NULL, summary VARCHAR(1000) NULL, area VARCHAR(60) NOT NULL DEFAULT 'Website',
				status VARCHAR(30) NOT NULL DEFAULT 'stable', released_on DATE NOT NULL, published TINYINT(1) NOT NULL DEFAULT 0,
				${stamps}, INDEX octane_cms_changelog_releases_list (published, released_on)`);
			await create(db, 'octane_cms_changelog_entries', `id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, release_id BIGINT UNSIGNED NOT NULL,
				type VARCHAR(30) NOT NULL DEFAULT 'feature', title VARCHAR(150) NOT NULL, body VARCHAR(2000) NULL, position INT NOT NULL DEFAULT 0,
				INDEX octane_cms_changelog_entries_release (release_id, position), INDEX octane_cms_changelog_entries_type (type)`);

			// A hotel that ran the first version (34) has its releases under the website_ names: moved here when those
			// tables have exactly our columns (an old site's tables of that name are left alone).
			const ours = async (table: string, columns: string[]) => {
				const found = await sql<{ name: string }>`SELECT column_name AS name FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ${table}`.execute(db);
				const names = found.rows.map((row) => row.name.toLowerCase());
				return names.length === columns.length + 1 && columns.every((column) => names.includes(column));
			};
			if (
				(await ours('website_changelog_releases', ['version', 'title', 'summary', 'area', 'status', 'released_on', 'published', 'created_at', 'updated_at'])) &&
				(await ours('website_changelog_entries', ['release_id', 'type', 'title', 'body', 'position']))
			) {
				await run(db, `INSERT IGNORE INTO octane_cms_changelog_releases (id, version, title, summary, area, status, released_on, published, created_at, updated_at)
					SELECT id, version, title, summary, area, status, released_on, published, created_at, updated_at FROM website_changelog_releases`);
				await run(db, `INSERT IGNORE INTO octane_cms_changelog_entries (id, release_id, type, title, body, position)
					SELECT id, release_id, type, title, body, position FROM website_changelog_entries`);
				await run(db, 'DROP TABLE website_changelog_entries');
				await run(db, 'DROP TABLE website_changelog_releases');
			}
		}
	},
	{
		id: 36,
		name: 'own names for designs and article categories',
		up: async (db) => {
			// A hotel that ran 28-33 of an earlier version has these tables under website_ names: taken over here.
			await designsTable(db);
			await categoriesTable(db);
			await userDesignsTable(db);
		}
	},
	{
		id: 37,
		name: 'event calendar',
		up: async (db) => {
			// The hotel's events (housekeeping: Community → Events), shown on /community/events.
			await create(db, 'octane_cms_events', `id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, title VARCHAR(120) NOT NULL, description VARCHAR(2000) NULL,
				category VARCHAR(40) NOT NULL DEFAULT 'event', image VARCHAR(255) NULL, room_id INT UNSIGNED NULL, host VARCHAR(50) NULL,
				starts_at DATETIME NOT NULL, ends_at DATETIME NULL, published TINYINT(1) NOT NULL DEFAULT 0, ${stamps},
				INDEX octane_cms_events_list (published, starts_at)`);
		}
	},
	{
		id: 38,
		name: 'date and time format',
		up: async (db) => {
			await sql`INSERT IGNORE INTO website_settings (\`key\`, \`value\`, \`comment\`) VALUES
				('date_format', 'locale', 'How dates look: locale (the visitor''s language), DD-MM-YYYY, DD/MM/YYYY, DD.MM.YYYY, MM/DD/YYYY or YYYY-MM-DD'),
				('time_format', '24', 'How times look: 24 (21:30) or 12 (9:30 PM)')`.execute(db);
		}
	},
	{
		id: 39,
		name: 'date formats with month names',
		up: async (db) => {
			await sql`UPDATE website_settings SET \`comment\` = 'How dates look: locale (the visitor''s language) or a pattern like DD-MM-YYYY, MM/DD/YYYY, YYYY-MM-DD, DD MONTH YYYY, MON DD, YYYY (MONTH and MON: the month''s name)' WHERE \`key\` = 'date_format'`.execute(db);
		}
	},
	{
		id: 40,
		name: 'event calendar on for every theme',
		up: async (db) => {
			// The event calendar is now on by default in every theme. Saving Theme settings stored the switch as off
			// even when nobody touched it (it was off by default then): those stored values go, so the default applies.
			await run(db, "DELETE FROM website_settings WHERE `key` LIKE 'theme:%:events' AND `value` = '0'");
		}
	},
	{
		id: 41,
		name: 'event reminders',
		up: async (db) => {
			// A player's "Remind me" on an event: an alert in the game when it starts (sent_at once it went out).
			await create(db, 'octane_cms_event_reminders', `event_id BIGINT UNSIGNED NOT NULL, user_id INT UNSIGNED NOT NULL, locale VARCHAR(10) NOT NULL DEFAULT 'en',
				sent_at DATETIME NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (event_id, user_id), INDEX octane_cms_event_reminders_user (user_id),
				INDEX octane_cms_event_reminders_due (sent_at, event_id)`);
		}
	},
	{
		id: 42,
		name: 'event announcements on discord',
		up: async (db) => {
			// When an event was posted to Discord: as new (once published) and as starting (at its start).
			await addColumn(db, 'octane_cms_events', 'discord_announced_at', 'DATETIME NULL');
			await addColumn(db, 'octane_cms_events', 'discord_started_at', 'DATETIME NULL');
			// Events planned before this have no announcement: only those still to come get one.
			await run(db, 'UPDATE octane_cms_events SET discord_announced_at = NOW(), discord_started_at = NOW() WHERE starts_at <= NOW()');
			await sql`INSERT IGNORE INTO website_settings (\`key\`, \`value\`, \`comment\`) VALUES
				('discord_events_webhook', '', 'Discord webhook (https://discord.com/api/webhooks/...) where events are announced; empty = off'),
				('discord_events_on_publish', '1', '1 = post an event to Discord when it is published'),
				('discord_events_on_start', '1', '1 = post an event to Discord when it starts'),
				('discord_events_mention', '', 'Put before every announcement, e.g. @everyone, @here or <@&role id>; empty = no mention')`.execute(db);
		}
	},
	{
		id: 43,
		name: 'battle pass',
		up: async (db) => {
			const stamps = 'created_at TIMESTAMP NULL DEFAULT NULL, updated_at TIMESTAMP NULL DEFAULT NULL';
			// A season: its tiers (XP curve), the Gold pass price and its look.
			await create(db, 'octane_cms_bp_seasons', `id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, name VARCHAR(80) NOT NULL, description VARCHAR(500) NULL,
				starts_at DATETIME NOT NULL, ends_at DATETIME NOT NULL, tier_xp INT UNSIGNED NOT NULL DEFAULT 100, tier_growth INT UNSIGNED NOT NULL DEFAULT 10,
				max_tier INT UNSIGNED NOT NULL DEFAULT 30, gold_price INT UNSIGNED NOT NULL DEFAULT 250, gold_currency VARCHAR(20) NOT NULL DEFAULT 'diamonds',
				banner VARCHAR(255) NULL, accent VARCHAR(7) NOT NULL DEFAULT '#f5b800', published TINYINT(1) NOT NULL DEFAULT 0, ${stamps},
				INDEX octane_cms_bp_seasons_time (published, starts_at, ends_at)`);
			// What a tier gives, on the free or the Gold track.
			await create(db, 'octane_cms_bp_rewards', `id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, season_id INT UNSIGNED NOT NULL, tier INT UNSIGNED NOT NULL,
				track VARCHAR(10) NOT NULL DEFAULT 'free', type VARCHAR(20) NOT NULL, value VARCHAR(100) NULL, amount INT UNSIGNED NOT NULL DEFAULT 1,
				label VARCHAR(80) NULL, image VARCHAR(255) NULL, featured TINYINT(1) NOT NULL DEFAULT 0, ${stamps},
				INDEX octane_cms_bp_rewards_season (season_id, tier)`);
			// Missions: what to do (a metric and a target) for how much XP, per day, week or season.
			await create(db, 'octane_cms_bp_missions', `id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, season_id INT UNSIGNED NULL, title VARCHAR(80) NOT NULL,
				description VARCHAR(255) NULL, period VARCHAR(10) NOT NULL DEFAULT 'daily', metric VARCHAR(30) NOT NULL, target INT UNSIGNED NOT NULL DEFAULT 1,
				xp INT UNSIGNED NOT NULL DEFAULT 50, gold_only TINYINT(1) NOT NULL DEFAULT 0, enabled TINYINT(1) NOT NULL DEFAULT 1, position INT NOT NULL DEFAULT 0, ${stamps}`);
			// A player in a season: XP and whether they have the Gold pass.
			await create(db, 'octane_cms_bp_players', `season_id INT UNSIGNED NOT NULL, user_id INT UNSIGNED NOT NULL, xp INT UNSIGNED NOT NULL DEFAULT 0,
				gold TINYINT(1) NOT NULL DEFAULT 0, gold_at DATETIME NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
				PRIMARY KEY (season_id, user_id), INDEX octane_cms_bp_players_xp (season_id, xp)`);
			// A mission in one period for one player: the counter when it started, and when its XP was claimed.
			await create(db, 'octane_cms_bp_mission_runs', `mission_id INT UNSIGNED NOT NULL, user_id INT UNSIGNED NOT NULL, period_key VARCHAR(12) NOT NULL,
				baseline BIGINT NOT NULL DEFAULT 0, claimed_at DATETIME NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
				PRIMARY KEY (mission_id, user_id, period_key), INDEX octane_cms_bp_runs_user (user_id, period_key)`);
			// Rewards a player claimed (once each).
			await create(db, 'octane_cms_bp_claims', `reward_id INT UNSIGNED NOT NULL, user_id INT UNSIGNED NOT NULL, season_id INT UNSIGNED NOT NULL,
				status VARCHAR(12) NOT NULL DEFAULT 'delivering', claimed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
				PRIMARY KEY (reward_id, user_id), INDEX octane_cms_bp_claims_user (season_id, user_id)`);
			// Where XP came from (missions, staff), for the housekeeping.
			await create(db, 'octane_cms_bp_xp_log', `id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, season_id INT UNSIGNED NOT NULL, user_id INT UNSIGNED NOT NULL,
				xp INT NOT NULL, source VARCHAR(120) NOT NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, INDEX octane_cms_bp_xp_user (season_id, user_id)`);
			await sql`INSERT IGNORE INTO website_permissions (permission, min_rank, description, created_at, updated_at)
				VALUES ('housekeeping_battlepass', '6', 'Lowest rank that manages the battle pass (seasons, rewards, missions, players)', NOW(), NOW())`.execute(db);
		}
	},
	{
		id: 44,
		name: 'battle pass top player prizes',
		up: async (db) => {
			const stamps = 'created_at TIMESTAMP NULL DEFAULT NULL, updated_at TIMESTAMP NULL DEFAULT NULL';
			// Prizes for the best players of a season (rank 1, ranks 2-3, ...), sent when the season ends.
			await create(db, 'octane_cms_bp_prizes', `id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, season_id INT UNSIGNED NOT NULL, rank_from INT UNSIGNED NOT NULL DEFAULT 1,
				rank_to INT UNSIGNED NOT NULL DEFAULT 1, type VARCHAR(20) NOT NULL, value VARCHAR(100) NULL, amount INT UNSIGNED NOT NULL DEFAULT 1, label VARCHAR(80) NULL,
				image VARCHAR(255) NULL, ${stamps}, INDEX octane_cms_bp_prizes_season (season_id, rank_from)`);
			// Who won what: noted when the season ends, then delivered (and tried again while the hotel is unreachable).
			await create(db, 'octane_cms_bp_prize_awards', `prize_id INT UNSIGNED NOT NULL, user_id INT UNSIGNED NOT NULL, season_id INT UNSIGNED NOT NULL,
				\`rank\` INT UNSIGNED NOT NULL, status VARCHAR(12) NOT NULL DEFAULT 'pending', attempts INT UNSIGNED NOT NULL DEFAULT 0, delivered_at DATETIME NULL,
				created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (prize_id, user_id), INDEX octane_cms_bp_awards_status (status, season_id), INDEX octane_cms_bp_awards_user (user_id, season_id)`);
			await addColumn(db, 'octane_cms_bp_seasons', 'prizes_awarded_at', 'DATETIME NULL');
		}
	},
	{
		id: 45,
		name: 'battle pass alerts',
		up: async (db) => {
			// When a season's start was posted to Discord; seasons that already started get none.
			await addColumn(db, 'octane_cms_bp_seasons', 'discord_announced_at', 'DATETIME NULL');
			await run(db, 'UPDATE octane_cms_bp_seasons SET discord_announced_at = NOW() WHERE starts_at <= NOW()');
			await sql`INSERT IGNORE INTO website_settings (\`key\`, \`value\`, \`comment\`) VALUES
				('discord_battlepass_on_start', '1', '1 = post a new battle pass season to Discord when it starts (the events webhook)'),
				('battlepass_tier_alerts', '1', '1 = alert a player in the hotel when they reach a new battle pass tier')`.execute(db);
		}
	},
	{
		id: 46,
		name: 'captcha keys in housekeeping',
		// The keys can be set in the housekeeping now, and the switches decide again. A hotel whose captcha already
		// runs on .env keys gets its switch turned on, so nothing goes off by this update.
		up: async (db) => {
			await sql`INSERT IGNORE INTO website_settings (\`key\`, \`value\`, \`comment\`) VALUES
				('cloudflare_turnstile_site_key', '', 'Cloudflare Turnstile site key; empty: TURNSTILE_SITE_KEY from .env'),
				('cloudflare_turnstile_secret_key', '', 'Cloudflare Turnstile secret key (never shown again once saved); empty: TURNSTILE_SECRET_KEY from .env'),
				('google_recaptcha_site_key', '', 'Google reCAPTCHA (v2 checkbox) site key; empty: GOOGLE_RECAPTCHA_SITE_KEY from .env'),
				('google_recaptcha_secret_key', '', 'Google reCAPTCHA secret key (never shown again once saved); empty: GOOGLE_RECAPTCHA_SECRET_KEY from .env')`.execute(db);
			await sql`UPDATE website_settings SET \`comment\` = ${TURNSTILE_SWITCH} WHERE \`key\` = 'cloudflare_turnstile_enabled'`.execute(db);
			await sql`UPDATE website_settings SET \`comment\` = ${RECAPTCHA_SWITCH} WHERE \`key\` = 'google_recaptcha_enabled'`.execute(db);
			if (env.turnstileSiteKey && env.turnstileSecretKey) await sql`UPDATE website_settings SET \`value\` = '1' WHERE \`key\` = 'cloudflare_turnstile_enabled'`.execute(db);
			if (env.recaptchaSiteKey && env.recaptchaSecretKey) await sql`UPDATE website_settings SET \`value\` = '1' WHERE \`key\` = 'google_recaptcha_enabled'`.execute(db);
		}
	},
	{
		id: 47,
		name: 'captcha keys only from housekeeping',
		// The .env captcha keys are not read any more: a hotel that still has them there gets them copied once into the
		// housekeeping settings left empty (the emulator's Turnstile keys follow at startup), so its captcha keeps working.
		up: async (db) => {
			const fromEnv: [key: string, value: string][] = [
				['cloudflare_turnstile_site_key', env.turnstileSiteKey],
				['cloudflare_turnstile_secret_key', env.turnstileSecretKey],
				['google_recaptcha_site_key', env.recaptchaSiteKey],
				['google_recaptcha_secret_key', env.recaptchaSecretKey]
			];
			for (const [key, value] of fromEnv) {
				if (/^[A-Za-z0-9_.-]{8,200}$/.test(value)) await sql`UPDATE website_settings SET \`value\` = ${value} WHERE \`key\` = ${key} AND TRIM(COALESCE(\`value\`, '')) = ''`.execute(db);
			}
			for (const [key, comment] of CAPTCHA_KEY_COMMENTS) await sql`UPDATE website_settings SET \`comment\` = ${comment} WHERE \`key\` = ${key}`.execute(db);
			await sql`UPDATE website_settings SET \`comment\` = ${TURNSTILE_SWITCH} WHERE \`key\` = 'cloudflare_turnstile_enabled'`.execute(db);
			await sql`UPDATE website_settings SET \`comment\` = ${RECAPTCHA_SWITCH} WHERE \`key\` = 'google_recaptcha_enabled'`.execute(db);
		}
	},
	{
		id: 48,
		name: 'indexes for leaderboards, staff and room lists',
		// Measured on a hotel with 100,000 players: the leaderboards, the staff page, the ranks and the online count
		// read every player row without these (100-300 ms a time). An index the emulator already has (any index that
		// starts with these columns) is not added twice; a table or column this emulator does not have is skipped.
		up: async (db) => {
			for (const [table, name, columns] of PAGE_INDEXES) await addIndex(db, table, name, columns);
		}
	},
	{
		id: 49,
		name: 'help articles',
		// The help center's articles in sections, every name, title and text per language (English is shown where a
		// language has none). A new hotel starts with a set of starter articles in every language of the site.
		up: async (db) => {
			const stamps = 'created_at TIMESTAMP NULL DEFAULT NULL, updated_at TIMESTAMP NULL DEFAULT NULL';
			await create(db, 'octane_cms_help_sections', `id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, position INT NOT NULL DEFAULT 0, ${stamps}`);
			await create(db, 'octane_cms_help_section_texts', `section_id INT UNSIGNED NOT NULL, locale VARCHAR(5) NOT NULL, name VARCHAR(120) NOT NULL,
				PRIMARY KEY (section_id, locale)`);
			await create(db, 'octane_cms_help_articles', `id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, section_id INT UNSIGNED NOT NULL, position INT NOT NULL DEFAULT 0,
				published TINYINT(1) NOT NULL DEFAULT 1, ${stamps}, INDEX octane_cms_help_articles_section (section_id, published, position)`);
			await create(db, 'octane_cms_help_article_texts', `article_id INT UNSIGNED NOT NULL, locale VARCHAR(5) NOT NULL, title VARCHAR(255) NOT NULL, body MEDIUMTEXT NOT NULL,
				PRIMARY KEY (article_id, locale), INDEX octane_cms_help_article_texts_locale (locale)`);
			await seedHelpArticles(db);
		}
	},
	{
		id: 50,
		name: 'ticket categories',
		// The categories a player picks when submitting a request (housekeeping: Community → Help center boxes, where
		// staff can rename, reorder or remove them). Only added to a hotel that has none yet.
		up: async (db) => {
			const has = await sql<{ id: number }>`SELECT id FROM website_help_center_categories LIMIT 1`.execute(db);
			if (has.rows.length) return;
			for (const [position, [name, content]] of TICKET_CATEGORIES.entries()) {
				await sql`INSERT INTO website_help_center_categories (name, content, position, created_at, updated_at)
					VALUES (${name}, ${content}, ${position + 1}, NOW(), NOW())`.execute(db);
			}
		}
	},
	{
		id: 51,
		name: 'game scores',
		// The games of the Games page (Fast Food, ...): per player and game how often they played and won.
		up: async (db) => {
			await run(db, `CREATE TABLE IF NOT EXISTS octane_cms_game_scores (
				game VARCHAR(32) NOT NULL,
				user_id INT NOT NULL,
				played INT UNSIGNED NOT NULL DEFAULT 0,
				wins INT UNSIGNED NOT NULL DEFAULT 0,
				points INT UNSIGNED NOT NULL DEFAULT 0,
				updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
				PRIMARY KEY (game, user_id),
				KEY octane_cms_game_scores_top (game, wins, points)
			) ${TABLE}`);
		}
	},
	{
		id: 52,
		name: 'lost monkey islands',
		// Lost Monkey (Games page): every player's island (the monkey's needs, bananas, coins, rocket) as JSON.
		up: async (db) => {
			await run(db, `CREATE TABLE IF NOT EXISTS octane_cms_lostmonkey_islands (
				user_id INT NOT NULL PRIMARY KEY,
				state TEXT NOT NULL,
				updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
			) ${TABLE}`);
		}
	},
	{
		id: 53,
		name: 'paypal columns for an atomcms table',
		// Migration 13 makes the table only when it is missing: a hotel coming from AtomCMS keeps AtomCMS' own
		// website_paypal_transactions, which has no currency, capture_id or credited_at. Without them a top-up can
		// not be stored nor credited. What the table lacks is added; its rows stay.
		up: (db) => paypalColumns(db)
	},
	{
		id: 54,
		name: 'login failures',
		// Per player: the wrong passwords in the current window, over every address. Kept in the database, so a flood
		// of attempts on made-up names cannot push a real account's count out of memory, and restarts keep it.
		up: async (db) => {
			await create(db, 'octane_cms_login_failures', `user_id INT NOT NULL PRIMARY KEY, failures INT UNSIGNED NOT NULL DEFAULT 0,
				window_start INT UNSIGNED NOT NULL DEFAULT 0`);
		}
	},
	{
		id: 55,
		name: 'sso tickets',
		// When each player's game login ticket was made, and whether they were in the hotel then: a ticket is cleared
		// once it was used or after SSO_TICKET_MINUTES, so one that leaks (a log, the browser history) soon stops working.
		up: async (db) => {
			await create(db, 'octane_cms_sso_tickets', `user_id INT NOT NULL PRIMARY KEY, ticket VARCHAR(255) NOT NULL,
				issued_at INT UNSIGNED NOT NULL, was_online TINYINT(1) NOT NULL DEFAULT 0`);
		}
	},
	{
		id: 56,
		name: 'referrals count after playing',
		// A referral counts once the new player has spent referral_min_online_minutes in the hotel (alts made only for
		// the reward never do). Referrals made before stay counted.
		up: async (db) => {
			if (await tableExists(db, 'referrals')) await addColumn(db, 'referrals', 'counted', 'TINYINT(1) NOT NULL DEFAULT 1');
			await sql`INSERT IGNORE INTO website_settings (\`key\`, \`value\`, \`comment\`) VALUES
				('referral_min_online_minutes', '30', 'Minutes a referred player must spend in the hotel before the referral counts (0 = at sign-up)')`.execute(db);
		}
	},
	{
		id: 57,
		name: 'sign-ups confirmed by mail',
		// A sign-up waiting for its mail link (pendingRegistration.ts): the form answers the same for a free address
		// and one with an account, so it cannot be used to find out who plays here. The token is stored hashed.
		up: async (db) => {
			await create(db, 'octane_cms_pending_registrations', `token CHAR(64) NOT NULL PRIMARY KEY, mail VARCHAR(255) NOT NULL,
				username VARCHAR(50) NOT NULL, password VARCHAR(255) NOT NULL, gender CHAR(1) NOT NULL DEFAULT 'M', look VARCHAR(256) NOT NULL DEFAULT '',
				beta_code VARCHAR(255) NOT NULL DEFAULT '', referral_code VARCHAR(255) NOT NULL DEFAULT '', ip VARCHAR(45) NOT NULL,
				created_at INT UNSIGNED NOT NULL, INDEX octane_cms_pending_registrations_mail (mail)`);
		}
	},
	{
		id: 58,
		name: 'online history and the system section',
		// How many players were online, every five minutes (the emulator keeps no history): the housekeeping dashboard
		// charts it. Every process samples; the row for a five minutes is shared, so two do not double it. Old rows go
		// after 90 days (onlineHistory.ts). The system section (status, error log) gets its own permission.
		up: async (db) => {
			await create(db, 'octane_cms_online_samples', 'sampled_at DATETIME NOT NULL PRIMARY KEY, online INT UNSIGNED NOT NULL');
			await sql`INSERT IGNORE INTO website_permissions (permission, min_rank, description, created_at, updated_at)
				VALUES ('housekeeping_system', '7', 'Lowest rank that sees the system status and the error log', NOW(), NOW())`.execute(db);
		}
	},
	{
		id: 59,
		name: 'notifications',
		// Notifications (notifications.ts) are things that already exist, seen from the player's side: nothing is written
		// when something happens. Only what a player has read (one row per item, by its stable key) and the kinds they
		// switched off are kept.
		up: async (db) => {
			await create(db, 'octane_cms_notification_reads', `user_id INT UNSIGNED NOT NULL, item_key VARCHAR(100) NOT NULL,
				read_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (user_id, item_key)`);
			await create(db, 'octane_cms_notification_settings', `user_id INT UNSIGNED NOT NULL PRIMARY KEY, muted VARCHAR(255) NOT NULL DEFAULT ''`);
		}
	},
	{
		id: 60,
		name: 'polls',
		// Polls (housekeeping: Polls; the site: Community → Polls): a draft is unseen, an open poll takes votes between
		// its optional dates, a closed one shows its results. Questions are one choice, several choices or free text,
		// the choices one per line. A player answers each question once (the unique key, not only the code).
		up: async (db) => {
			await create(db, 'octane_cms_polls', `id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, title VARCHAR(255) NOT NULL, description TEXT NULL,
				status VARCHAR(10) NOT NULL DEFAULT 'draft', show_results TINYINT(1) NOT NULL DEFAULT 1, starts_at DATETIME NULL, ends_at DATETIME NULL,
				created_by INT UNSIGNED NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP NULL DEFAULT NULL,
				INDEX octane_cms_polls_status (status, id)`);
			await create(db, 'octane_cms_poll_questions', `id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, poll_id INT UNSIGNED NOT NULL,
				question VARCHAR(500) NOT NULL, type VARCHAR(10) NOT NULL DEFAULT 'single', options TEXT NOT NULL, sort_order INT UNSIGNED NOT NULL DEFAULT 0,
				INDEX octane_cms_poll_questions_poll (poll_id, sort_order)`);
			await create(db, 'octane_cms_poll_votes', `id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, question_id INT UNSIGNED NOT NULL,
				user_id INT UNSIGNED NOT NULL, answer VARCHAR(500) NOT NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
				UNIQUE INDEX octane_cms_poll_votes_once (question_id, user_id), INDEX octane_cms_poll_votes_user (user_id)`);
			await sql`INSERT IGNORE INTO website_permissions (permission, min_rank, description, created_at, updated_at)
				VALUES ('housekeeping_polls', '6', 'Lowest rank that writes, opens and closes polls and reads their answers', NOW(), NOW())`.execute(db);
		}
	},
	{
		id: 61,
		name: 'rooms in the housekeeping',
		// Housekeeping → Rooms (housekeeping/rooms.ts): search every room and change one through the running emulator.
		up: async (db) => {
			await sql`INSERT IGNORE INTO website_permissions (permission, min_rank, description, created_at, updated_at)
				VALUES ('housekeeping_rooms', '5', 'Lowest rank that changes, empties and deletes rooms', NOW(), NOW())`.execute(db);
		}
	},
	{
		id: 62,
		name: 'navigator in the housekeeping',
		// Housekeeping → Navigator (housekeeping/navigator.ts): room categories and featured room lists.
		up: async (db) => {
			await sql`INSERT IGNORE INTO website_permissions (permission, min_rank, description, created_at, updated_at)
				VALUES ('housekeeping_navigator', '6', 'Lowest rank that edits the navigator categories and featured rooms', NOW(), NOW())`.execute(db);
		}
	},
	{
		id: 63,
		name: 'event prizes',
		// Housekeeping → Event prizes (housekeeping/eventPrizes.ts): what each finishing position wins, and the winners with
		// what reached them. A winner row is written before anything is handed over (one per position and one per player),
		// so a second click cannot pay twice; what the emulator refused stays in `missed` to be handed over again.
		up: async (db) => {
			await create(db, 'octane_cms_event_prizes', `id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, event_id BIGINT UNSIGNED NOT NULL, position TINYINT UNSIGNED NOT NULL,
				currency_type SMALLINT NULL, amount INT UNSIGNED NOT NULL DEFAULT 0, badge_code VARCHAR(32) NULL, INDEX octane_cms_event_prizes_event (event_id, position)`);
			await create(db, 'octane_cms_event_winners', `id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, event_id BIGINT UNSIGNED NOT NULL, position TINYINT UNSIGNED NOT NULL,
				user_id INT UNSIGNED NOT NULL, prize VARCHAR(1000) NOT NULL, missed VARCHAR(1000) NOT NULL DEFAULT '[]', awarded_by INT UNSIGNED NOT NULL,
				created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE KEY octane_cms_event_winners_position (event_id, position),
				UNIQUE KEY octane_cms_event_winners_user (event_id, user_id), INDEX octane_cms_event_winners_player (user_id)`);
			await sql`INSERT IGNORE INTO website_permissions (permission, min_rank, description, created_at, updated_at)
				VALUES ('housekeeping_event_prizes', '6', 'Lowest rank that sets event prizes and hands them to winners', NOW(), NOW())`.execute(db);
		}
	},
	{
		id: 64,
		name: 'groups in the housekeeping',
		// Housekeeping → Groups (groups.ts): every group, its members and its whole forum, hidden posts included.
		up: async (db) => {
			await sql`INSERT IGNORE INTO website_permissions (permission, min_rank, description, created_at, updated_at)
				VALUES ('housekeeping_groups', '5', 'Lowest rank that reads every group, its members and its forum (hidden posts too)', NOW(), NOW())`.execute(db);
		}
	},
	{
		id: 65,
		name: 'economy overview',
		// Housekeeping → Economy (housekeeping/economy.ts): each currency's supply at the start of every UTC day, written by
		// the online sampler, since the emulator keeps no history. Type -1 is credits (on users).
		up: async (db) => {
			await create(db, 'octane_cms_economy_days', `day DATE NOT NULL, type SMALLINT NOT NULL, holders INT UNSIGNED NOT NULL DEFAULT 0,
				total BIGINT NOT NULL DEFAULT 0, staff BIGINT NOT NULL DEFAULT 0, PRIMARY KEY (day, type)`);
			await sql`INSERT IGNORE INTO website_permissions (permission, min_rank, description, created_at, updated_at)
				VALUES ('housekeeping_economy', '6', 'Lowest rank that reads how much of each currency exists and who holds it', NOW(), NOW())`.execute(db);
		}
	},
	{
		id: 66,
		name: 'mail verification links',
		// A player checks their mail address from their account settings (auth/mailVerification.ts): one link per player,
		// only its hash stored, for the address it was sent to.
		up: async (db) => {
			await create(db, 'octane_cms_mail_verifications', `user_id INT NOT NULL PRIMARY KEY, mail VARCHAR(255) NOT NULL, token CHAR(64) NOT NULL,
				created_at INT UNSIGNED NOT NULL, UNIQUE KEY octane_cms_mail_verifications_token (token)`);
		}
	},
	{
		id: 67,
		name: 'stripe and top-up packages',
		// Stripe top-ups (stripe.ts) next to PayPal's, and top-up packages (topup.ts): fixed prices with a bonus on top, paid
		// with either. A payment copies its package's price and bonus, so a package can change without changing payments.
		up: async (db) => {
			await create(db, 'octane_cms_topup_packages', `id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, price INT UNSIGNED NOT NULL, bonus INT UNSIGNED NOT NULL DEFAULT 0,
				position INT UNSIGNED NOT NULL DEFAULT 0, active TINYINT(1) NOT NULL DEFAULT 1, ${stamps}`);
			await create(db, 'octane_cms_stripe_payments', `id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id INT UNSIGNED NOT NULL, reference CHAR(36) NOT NULL,
				session_id VARCHAR(255) NULL, payment_intent VARCHAR(255) NULL, package_id INT UNSIGNED NULL, amount INT UNSIGNED NOT NULL,
				bonus INT UNSIGNED NOT NULL DEFAULT 0, currency CHAR(3) NOT NULL, status VARCHAR(16) NOT NULL, description VARCHAR(500) NULL,
				credited_at DATETIME NULL, ${stamps}, UNIQUE KEY octane_cms_stripe_payments_reference (reference),
				UNIQUE KEY octane_cms_stripe_payments_session (session_id), UNIQUE KEY octane_cms_stripe_payments_intent (payment_intent),
				KEY octane_cms_stripe_payments_user (user_id), KEY octane_cms_stripe_payments_status (status)`);
			// A PayPal top-up from a package carries the package's bonus too.
			await addColumn(db, 'website_paypal_transactions', 'bonus', 'INT UNSIGNED NOT NULL DEFAULT 0');
			await addColumn(db, 'website_paypal_transactions', 'package_id', 'INT UNSIGNED NULL');
		}
	},
	{
		id: 68,
		name: 'points and diamonds exchange',
		// The exchange (exchange.ts, exchangeMarket.ts): one pool of points and diamonds whose ratio is the rate, every trade,
		// and the rate each hour for the charts. It starts closed; staff open it in Housekeeping → Shop → Exchange.
		up: async (db) => {
			await create(db, 'octane_cms_exchange', `id TINYINT UNSIGNED PRIMARY KEY, enabled TINYINT(1) NOT NULL DEFAULT 0, reserve_points DOUBLE NOT NULL,
				reserve_diamonds DOUBLE NOT NULL, fee_bps SMALLINT UNSIGNED NOT NULL, target_rate DOUBLE NOT NULL, floor_rate DOUBLE NOT NULL,
				ceiling_rate DOUBLE NOT NULL, drift_bps SMALLINT UNSIGNED NOT NULL, daily_limit INT UNSIGNED NOT NULL, drifted_at DATETIME(3) NOT NULL`);
			await create(db, 'octane_cms_exchange_trades', `id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id INT UNSIGNED NOT NULL, side ENUM('buy', 'sell') NOT NULL,
				amount_in INT UNSIGNED NOT NULL, amount_out INT UNSIGNED NOT NULL, fee INT UNSIGNED NOT NULL, rate_after DOUBLE NOT NULL,
				created_at DATETIME(3) NOT NULL, KEY octane_cms_exchange_trades_user (user_id, created_at), KEY octane_cms_exchange_trades_time (created_at)`);
			await create(db, 'octane_cms_exchange_rates', 'hour DATETIME NOT NULL PRIMARY KEY, rate DOUBLE NOT NULL');
			// 100 points a diamond, 1% fee, between 50 and 200, a tenth of the way back each day, 1 000 diamonds a player a day.
			await sql`INSERT IGNORE INTO octane_cms_exchange (id, enabled, reserve_points, reserve_diamonds, fee_bps, target_rate, floor_rate, ceiling_rate, drift_bps, daily_limit, drifted_at)
				VALUES (1, 0, 1000000, 10000, 100, 100, 50, 200, 1000, 1000, UTC_TIMESTAMP(3))`.execute(db);
		}
	},
	{
		id: 69,
		name: 'rank history',
		// Every rank change made in the housekeeping (housekeeping/rankHistory.ts), for the player page's Ranks tab. The
		// changes the audit log already holds are copied in, without a reason (they were made before it was asked).
		up: async (db) => {
			await create(db, 'octane_cms_rank_changes', `id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id INT UNSIGNED NOT NULL,
				from_rank INT NOT NULL, to_rank INT NOT NULL, actor_id INT UNSIGNED NULL, reason VARCHAR(255) NULL,
				created_at DATETIME(3) NOT NULL, KEY octane_cms_rank_changes_user (user_id, id)`);

			const copied = await db.selectFrom('octane_cms_rank_changes').select((eb) => eb.fn.countAll<number>().as('n')).executeTakeFirst();
			if (Number(copied?.n) > 0) return;

			const rows = await db.selectFrom('octane_cms_audit').select(['user_id', 'target', 'details', 'created_at']).where('action', '=', 'user.update').orderBy('id').execute();
			for (const row of rows) {
				const change = rankChangeFromAudit(row);
				if (change) await db.insertInto('octane_cms_rank_changes').values({ user_id: change.userId, from_rank: change.from, to_rank: change.to, actor_id: change.actorId, reason: null, created_at: row.created_at }).execute();
			}
		}
	},
	{
		id: 70,
		name: 'timed ranks',
		// A rank given for a time (housekeeping/rankChanges.ts) and the rank to go back to; the server's minute timer
		// puts the player back when it ends. The rank history notes until when a timed rank was given.
		up: async (db) => {
			await create(db, 'octane_cms_timed_ranks', `id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id INT UNSIGNED NOT NULL,
				rank_id INT NOT NULL, return_rank INT NOT NULL, expires_at DATETIME(3) NOT NULL, actor_id INT UNSIGNED NULL,
				created_at DATETIME(3) NOT NULL, ended_at DATETIME(3) NULL, ended_how VARCHAR(20) NULL,
				KEY octane_cms_timed_ranks_due (ended_at, expires_at), KEY octane_cms_timed_ranks_user (user_id, ended_at)`);
			await addColumn(db, 'octane_cms_rank_changes', 'until_at', 'DATETIME(3) NULL');
		}
	},
	{
		id: 71,
		name: 'staff ticket replies',
		// Whether a reply's writer managed tickets when they wrote it (tickets.ts isStaffReply): a staff member's reply on
		// a ticket of their own is marked as staff. NULL for older replies, which keep the old rule.
		up: async (db) => {
			await addColumn(db, 'website_help_center_ticket_replies', 'staff', 'TINYINT(1) NULL');
		}
	},
	{
		id: 72,
		name: 'website roles',
		// Website roles (housekeeping/roles.ts): named sets of website permissions given to players apart from their
		// rank. housekeeping_roles opens Housekeeping → Website roles, from the owner's rank like the permissions grid.
		up: async (db) => {
			await create(db, 'octane_cms_roles', `id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, name VARCHAR(50) NOT NULL, description VARCHAR(255) NULL,
				color VARCHAR(7) NULL, created_at DATETIME(3) NOT NULL, UNIQUE KEY octane_cms_roles_name (name)`);
			await create(db, 'octane_cms_role_permissions', `role_id INT UNSIGNED NOT NULL, permission VARCHAR(100) NOT NULL, PRIMARY KEY (role_id, permission)`);
			await create(db, 'octane_cms_user_roles', `user_id INT UNSIGNED NOT NULL, role_id INT UNSIGNED NOT NULL, granted_by INT UNSIGNED NULL,
				created_at DATETIME(3) NOT NULL, PRIMARY KEY (user_id, role_id), KEY octane_cms_user_roles_role (role_id)`);
			await sql`INSERT IGNORE INTO website_permissions (permission, min_rank, description, created_at, updated_at)
				VALUES ('housekeeping_roles', '7', 'Lowest rank that makes website roles and gives them to players', NOW(), NOW())`.execute(db);
		}
	},
	{
		id: 73,
		name: 'ban appeals',
		// A banned player's appeal against one ban (banAppeals.ts), read and decided in the housekeeping. retry_after:
		// when a rejected player may appeal that ban again (NULL: not again).
		up: async (db) => {
			await create(db, 'octane_cms_ban_appeals', `id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, ban_id INT UNSIGNED NOT NULL, user_id INT UNSIGNED NOT NULL,
				message TEXT NOT NULL, status VARCHAR(10) NOT NULL DEFAULT 'pending', reply TEXT NULL, retry_after INT UNSIGNED NULL,
				staff_id INT UNSIGNED NULL, created_at INT UNSIGNED NOT NULL, decided_at INT UNSIGNED NULL,
				KEY octane_cms_ban_appeals_ban (ban_id, user_id), KEY octane_cms_ban_appeals_status (status, id)`);
		}
	},
	{
		id: 74,
		name: 'staff notes',
		// Staff members' notes on a player (housekeeping/staffNotes.ts), shown on the player's page in the housekeeping
		// and never to the player. A pinned note stays at the top.
		up: async (db) => {
			await create(db, 'octane_cms_staff_notes', `id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id INT UNSIGNED NOT NULL, author_id INT UNSIGNED NOT NULL,
				body TEXT NOT NULL, pinned TINYINT(1) NOT NULL DEFAULT 0, created_at INT UNSIGNED NOT NULL,
				KEY octane_cms_staff_notes_user (user_id, pinned, id)`);
		}
	},
	{
		id: 75,
		name: 'duckets and diamonds of new players',
		// Beside start_credits. 0, so nothing changes for a hotel until its owner sets them.
		up: async (db) => {
			await sql`INSERT IGNORE INTO website_settings (\`key\`, \`value\`, \`comment\`) VALUES
				('start_duckets', '0', 'Duckets a new player starts with (0 = none)'),
				('start_diamonds', '0', 'Diamonds a new player starts with (0 = none)')`.execute(db);
		}
	},
	{
		id: 76,
		name: 'games a day that count',
		// How many games of a player counted in the scores on a day (games/index.ts, DAILY_SCORED): kept here, so a
		// restart of the website does not give everybody a new day. Only the last days are kept.
		up: async (db) => {
			await create(db, 'octane_cms_game_days', `user_id INT NOT NULL, game VARCHAR(32) NOT NULL, day INT UNSIGNED NOT NULL,
				played INT UNSIGNED NOT NULL DEFAULT 0, PRIMARY KEY (user_id, game, day), KEY octane_cms_game_days_day (day)`);
		}
	},
	{
		id: 77,
		name: 'hotel radio',
		// The radio over the game client (radio.ts): its stations (Housekeeping → Community → Radio stations), as the
		// client's radio-stations.jsonc had them. No station switched on: no radio.
		up: async (db) => {
			await create(db, 'octane_cms_radio_stations', `id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, name VARCHAR(60) NOT NULL, genre VARCHAR(60) NULL,
				url VARCHAR(500) NOT NULL, logo VARCHAR(255) NULL, sort_order INT NOT NULL DEFAULT 0, enabled TINYINT(1) NOT NULL DEFAULT 1`);
			await sql`INSERT IGNORE INTO website_settings (\`key\`, \`value\`, \`comment\`) VALUES
				('radio_autostart', '1', 'The radio in the hotel starts by itself, quietly (a player who stops it keeps it off): 1 on, 0 off')`.execute(db);
		}
	},
	{
		id: 78,
		name: 'radio shows and live broadcasts',
		// The DJs' schedule (Housekeeping → Community → Radio shows), who is or was on the air (occurrence: a show of the
		// schedule that went live by itself, once per time it runs), and the listeners' requests and hearts (radio.ts).
		up: async (db) => {
			await create(db, 'octane_cms_radio_shows', `id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, title VARCHAR(80) NOT NULL, description VARCHAR(500) NULL, dj VARCHAR(50) NULL,
				station_id INT UNSIGNED NOT NULL, image VARCHAR(255) NULL, starts_at DATETIME NOT NULL, minutes INT UNSIGNED NOT NULL DEFAULT 60, repeats VARCHAR(10) NOT NULL DEFAULT 'weekly',
				automatic TINYINT(1) NOT NULL DEFAULT 0, enabled TINYINT(1) NOT NULL DEFAULT 1`);
			await create(db, 'octane_cms_radio_broadcasts', `id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, occurrence VARCHAR(40) NULL, user_id INT NULL, dj VARCHAR(50) NULL, title VARCHAR(80) NOT NULL,
				image VARCHAR(255) NULL, station_id INT UNSIGNED NOT NULL, started_at DATETIME NOT NULL, ends_at DATETIME NOT NULL, ended_at DATETIME NULL, announced_at DATETIME NULL,
				UNIQUE KEY octane_cms_radio_occurrence (occurrence), KEY octane_cms_radio_running (ends_at)`);
			await create(db, 'octane_cms_radio_requests', `id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, broadcast_id INT UNSIGNED NOT NULL, user_id INT NOT NULL, kind VARCHAR(10) NOT NULL,
				message VARCHAR(160) NOT NULL, status VARCHAR(10) NOT NULL DEFAULT 'new', created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, KEY octane_cms_radio_open (broadcast_id, status, user_id)`);
			await create(db, 'octane_cms_radio_likes', `broadcast_id INT UNSIGNED NOT NULL, user_id INT NOT NULL, PRIMARY KEY (broadcast_id, user_id)`);
			await sql`INSERT IGNORE INTO website_permissions (permission, min_rank, description, created_at, updated_at)
				VALUES ('radio_dj', '6', 'Lowest rank that is a radio DJ: the DJ desk, going live. Give a player this through a website role to make them a DJ', NOW(), NOW())`.execute(db);
			await sql`INSERT IGNORE INTO website_settings (\`key\`, \`value\`, \`comment\`) VALUES
				('radio_dj_info', '', 'Shown to the DJs on their desk: how to connect their program to the stream (server, port, who to ask for the password)'),
				('discord_radio_on_live', '1', '1 = tell it on Discord when a DJ goes live on the radio (the events webhook)')`.execute(db);
		}
	},
	{
		id: 79,
		name: 'radio stations for live shows',
		// always: a normal station, 24 hours a day. live: a DJ's stream, in the players only while a show on it runs (radio.ts).
		up: async (db) => {
			await addColumn(db, 'octane_cms_radio_stations', 'kind', "VARCHAR(10) NOT NULL DEFAULT 'always'");
		}
	},
	{
		id: 80,
		name: 'best scores',
		// The best a player did in a game (Lido Diving): of a day (counted from 1970), and as day 0 of all time.
		up: async (db) => {
			await create(db, 'octane_cms_game_bests', `game VARCHAR(32) NOT NULL, day INT UNSIGNED NOT NULL, user_id INT NOT NULL,
				score INT UNSIGNED NOT NULL, PRIMARY KEY (game, day, user_id), KEY octane_cms_game_bests_top (game, day, score)`);
		}
	},
	{
		id: 81,
		name: 'ads.txt',
		// Google AdSense asks for /ads.txt with the hotel's publisher ID in it.
		up: async (db) => {
			await sql`INSERT IGNORE INTO website_settings (\`key\`, \`value\`, \`comment\`) VALUES
				('google_adsense_publisher_id', '', 'Google AdSense publisher ID (pub-1234567890123456): makes /ads.txt on this site. Empty: no ads.txt')`.execute(db);
		}
	},
	{
		id: 82,
		name: 'google ads',
		up: async (db) => {
			await sql`INSERT IGNORE INTO website_settings (\`key\`, \`value\`, \`comment\`) VALUES
				('google_adsense_enabled', '0', 'Google ads on the public pages (news, events, leaderboard, values, ...), for visitors who allow targeting cookies. Needs the publisher ID and at least one ad unit'),
				('google_adsense_unit_top', '', 'The ad over a page: the number of an ad unit (data-ad-slot in the code AdSense gives). Empty: none'),
				('google_adsense_unit_bottom', '', 'The ad under a page: the number of an ad unit (data-ad-slot in the code AdSense gives). Empty: none'),
				('google_adsense_personalized', '0', '1 = Google may choose ads by what a visitor is interested in; 0 = only by the page'),
				('google_adsense_age', '2', 'Who visits your hotel: Google keeps the ads fit for children or teenagers')`.execute(db);
		}
	},
	{
		id: 83,
		name: 'furni icons',
		up: async (db) => {
			await sql`INSERT IGNORE INTO website_settings (\`key\`, \`value\`, \`comment\`) VALUES
				('furniture_icons_path', '', 'Where furni icons are, for the shop, the battle pass and the games: a URL or path with %name% for the furni, or furni.asset.icon.url from the client (%libname%%param%)')`.execute(db);
		}
	},
	{
		id: 84,
		name: 'ranks from permission_ranks',
		// The ranks are read from the hotel's own permission_ranks, no longer from the old, wide `permissions`. The
		// emulator drops that table once this has run (it looks for number 84 in octane_cms_migrations).
		up: (db) => carryOverRankLooks(db)
	},
	{
		id: 85,
		name: 'group badge address',
		up: async (db) => {
			// The group pages read this, but nobody could see or fill it in: every badge came from Habbo's imager.
			await sql`INSERT IGNORE INTO website_settings (\`key\`, \`value\`, \`comment\`) VALUES
				('group_badge_url', '', 'Where group badges are: a URL or path with {code} for the badge code, such as /badges/{code}.png for what the emulator draws (imager.location.output.badges); empty = group_badges_path, or else Habbo')`.execute(db);
		}
	}
];

/** What only the website shows of a rank, and what it is unless somebody changed it. */
const RANK_LOOKS: [column: string, usual: string][] = [
	['hidden_rank', '0'],
	['job_description', 'Here to help'],
	['staff_color', '#327fa8'],
	['staff_background', 'staff-bg.png']
];

/**
 * Until migration 84 the housekeeping wrote a rank's look into the old `permissions` table: what the staff page shows
 * of it is copied to permission_ranks. Name, badge and prefix are not: the hotel shows those of permission_ranks, and
 * the log says where the website had something else.
 */
const carryOverRankLooks = async (db: Db): Promise<void> => {
	if (!(await tableExists(db, 'permission_ranks'))) throw new Error('This database has no permission_ranks table yet: start the emulator once, it makes it.');
	for (const [column, usual] of RANK_LOOKS) {
		const definition = column === 'hidden_rank' ? 'TINYINT(1) NOT NULL DEFAULT 0' : `VARCHAR(255) NOT NULL DEFAULT '${usual}'`;
		await addColumn(db, 'permission_ranks', column, definition);
		if (!(await columnExists(db, 'permissions', 'rank_name')) || !(await columnExists(db, 'permissions', column))) continue;
		await sql`UPDATE permission_ranks r JOIN permissions p ON p.id = r.id SET r.${sql.ref(column)} = p.${sql.ref(column)} WHERE p.${sql.ref(column)} <> ${usual}`.execute(db);
	}

	if (!(await columnExists(db, 'permissions', 'rank_name'))) return;
	type Named = { id: number; rank_name: string; badge: string; prefix: string; prefix_color: string };
	const read = async (table: string) => (await sql<Named>`SELECT id, rank_name, badge, prefix, prefix_color FROM ${sql.table(table)}`.execute(db)).rows;
	const hotel = new Map((await read('permission_ranks')).map((rank) => [rank.id, rank]));
	for (const old of await read('permissions')) {
		const now = hotel.get(old.id);
		if (!now) continue;
		for (const column of ['rank_name', 'badge', 'prefix', 'prefix_color'] as const) {
			if (old[column] !== now[column]) console.warn(`[octane-cms] rank ${old.id}: the website had ${column} "${old[column]}", the hotel has "${now[column]}", which is used from now on (Housekeeping → Ranks changes it)`);
		}
	}
};

const indexExists = async (db: Db, table: string, index: string): Promise<boolean> => {
	const found = await sql<{ n: number }>`SELECT COUNT(*) AS n FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = ${table} AND index_name = ${index}`.execute(db);
	return Number(found.rows[0]?.n) > 0;
};

/** Whether a column must have a value (NOT NULL without a default): an insert that leaves it out then fails. */
const columnRequired = async (db: Db, table: string, column: string): Promise<boolean> => {
	const found = await sql<{ n: number }>`SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ${table}
		AND column_name = ${column} AND is_nullable = 'NO' AND column_default IS NULL`.execute(db);
	return Number(found.rows[0]?.n) > 0;
};

/** Every column and index the PayPal top-ups use (paypal.ts) on website_paypal_transactions, whoever made it (migration 53). */
export const paypalColumns = async (db: Db): Promise<void> => {
	const table = 'website_paypal_transactions';
	if (!(await tableExists(db, table))) return;

	await addColumn(db, table, 'status', 'VARCHAR(255) NULL');
	await addColumn(db, table, 'description', 'VARCHAR(512) NULL');
	await addColumn(db, table, 'currency', "VARCHAR(255) NOT NULL DEFAULT 'EUR'");
	await addColumn(db, table, 'capture_id', 'VARCHAR(255) NULL');
	await addColumn(db, table, 'credited_at', 'TIMESTAMP NULL');
	await addColumn(db, table, 'created_at', 'TIMESTAMP NULL');
	await addColumn(db, table, 'updated_at', 'TIMESTAMP NULL');

	// A new order has no description yet, and a held one is written without a status change of AtomCMS' kind.
	for (const [column, definition] of [
		['description', 'VARCHAR(512) NULL'],
		['status', 'VARCHAR(255) NULL']
	]) {
		if (await columnRequired(db, table, column)) await run(db, `ALTER TABLE \`${table}\` MODIFY \`${column}\` ${definition}`);
	}

	// One capture credits one order: capture_id is new, so every row is NULL and the unique key always fits.
	if (!(await indexExists(db, table, 'website_paypal_transactions_capture_id_unique'))) {
		await run(db, `CREATE UNIQUE INDEX website_paypal_transactions_capture_id_unique ON \`${table}\` (capture_id)`);
	}
	// Orders are looked up by PayPal's order id: unique when the old rows allow it, else an index all the same.
	if (!(await indexExists(db, table, 'website_paypal_transactions_transaction_id_unique')) && !(await indexExists(db, table, 'website_paypal_transactions_transaction_id'))) {
		const twice = await sql<{ n: number }>`SELECT COUNT(*) AS n FROM (SELECT transaction_id FROM website_paypal_transactions GROUP BY transaction_id HAVING COUNT(*) > 1) AS twice`.execute(db);
		const unique = Number(twice.rows[0]?.n) === 0;
		await run(db, `CREATE ${unique ? 'UNIQUE ' : ''}INDEX website_paypal_transactions_transaction_id${unique ? '_unique' : ''} ON \`${table}\` (transaction_id)`);
	}
	if (!(await indexExists(db, table, 'website_paypal_transactions_user'))) await run(db, `CREATE INDEX website_paypal_transactions_user ON \`${table}\` (user_id)`);
};

/** Common reasons to contact the staff: a name and the short text of its help center box. */
const TICKET_CATEGORIES: [string, string][] = [
	['Account and login', '<p>Trouble logging in, your email address, password or two-factor authentication.</p>'],
	['Payments and shop', '<p>Purchases, vouchers, credits, diamonds or Habbo Club that did not arrive.</p>'],
	['Report a player', '<p>Scamming, bullying, harassment or other rule breaking by another player.</p>'],
	['Bans and appeals', '<p>Questions about a ban, a mute or another sanction on your account.</p>'],
	['Furni, rooms and trading', '<p>Missing furni, problems with a room or a trade that went wrong.</p>'],
	['Bugs and technical problems', '<p>The hotel will not load, something does not work or looks wrong.</p>'],
	['Other questions', '<p>Anything else you would like to ask the staff.</p>']
];

/** Indexes on the emulator's tables that the website's lists and counts need (migration 48). */
const PAGE_INDEXES: [table: string, name: string, columns: string[]][] = [
	['users', 'octane_users_rank', ['rank']],
	['users', 'octane_users_online', ['online']],
	['users', 'octane_users_credits', ['credits']],
	['users_currency', 'octane_users_currency_type_amount', ['type', 'amount']],
	['users_settings', 'octane_users_settings_respects', ['respects_received']],
	['users_settings', 'octane_users_settings_online_time', ['online_time']],
	['users_settings', 'octane_users_settings_achievement_score', ['achievement_score']],
	['rooms', 'octane_rooms_users_score', ['users', 'score']],
	['camera_web', 'octane_camera_web_visible', ['visible', 'id']]
];

/** Adds an index unless the table or a column is missing, or an index already starts with the same columns. */
async function addIndex(db: Db, table: string, name: string, columns: string[]): Promise<void> {
	const found = await sql<{ n: number }>`SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ${table} AND column_name IN (${sql.join(columns)})`.execute(db);
	if (Number(found.rows[0]?.n) !== columns.length) return;

	const indexes = await sql<{ index_name: string; cols: string }>`
		SELECT index_name, GROUP_CONCAT(column_name ORDER BY seq_in_index) AS cols FROM information_schema.statistics
		WHERE table_schema = DATABASE() AND table_name = ${table} GROUP BY index_name`.execute(db);
	const wanted = columns.join(',');
	if (indexes.rows.some((index) => index.index_name === name || `${index.cols},`.startsWith(`${wanted},`))) return;

	// InnoDB builds it while the hotel keeps running (no lock on the table).
	await run(db, `CREATE INDEX \`${name}\` ON \`${table}\` (${columns.map((column) => `\`${column}\``).join(', ')})`);
}

/** The stickers, backgrounds, notes and widgets a new hotel starts with (AtomCMS' home seeders); only into an empty home shop. */
async function seedHomeItems(db: Db): Promise<void> {
	const found = await sql<{ n: number }>`SELECT COUNT(*) AS n FROM home_items`.execute(db);

	if (Number(found.rows[0]?.n) > 0) return;

	const categoryIds = new Map<string, number>();

	for (const [index, category] of defaultHomeItems.categories.entries()) {
		const existing = await sql<{ id: number }>`SELECT id FROM home_categories WHERE name = ${category.name}`.execute(db);
		const id = existing.rows[0]?.id ?? (await sql`INSERT INTO home_categories (\`order\`, name, icon, created_at, updated_at) VALUES (${index + 1}, ${category.name}, ${category.icon}, NOW(), NOW())`.execute(db)).insertId;
		categoryIds.set(category.name, Number(id));
	}

	const positions = new Map<string, number>();

	for (const item of defaultHomeItems.items) {
		const group = item.category ?? `type:${item.type}`;
		const position = (positions.get(group) ?? 0) + 1;
		positions.set(group, position);

		await sql`INSERT INTO home_items (home_category_id, type, \`order\`, name, image, price, currency_type, enabled, created_at, updated_at)
			VALUES (${item.category ? (categoryIds.get(item.category) ?? null) : null}, ${item.type}, ${position}, ${item.name}, ${item.image}, ${item.price}, -1, 1, NOW(), NOW())`.execute(db);
	}
}

/**
 * The starter designs (seasons, events) each theme brings in its theme.json, seeded once per theme and switched off.
 * Only for the themes this copy of the CMS has; a theme that already has designs (or had them seeded before, even
 * if the hotel removed them since) gets none.
 */
async function seedThemeDesigns(db: Db, log: (message: string) => void): Promise<void> {
	for (const [theme, seeds] of Object.entries(themeDesignSeeds())) {
		const flag = `theme_designs_seeded:${theme}`;
		const done = await sql<{ n: number }>`SELECT COUNT(*) AS n FROM website_settings WHERE \`key\` = ${flag}`.execute(db);
		if (Number(done.rows[0]?.n) > 0) continue;

		const existing = await sql<{ n: number }>`SELECT COUNT(*) AS n FROM octane_cms_theme_designs WHERE theme = ${theme}`.execute(db);
		if (Number(existing.rows[0]?.n) === 0) {
			for (const seed of seeds) {
				// INSERT IGNORE: a key another theme already uses is skipped.
				await sql`INSERT IGNORE INTO octane_cms_theme_designs (theme, name, slug, description, accent, secondary, surface, surface_raised, surface_deep, background, logo,
						schedule, starts_on, ends_on, priority, enabled, offer_key, created_at, updated_at)
					VALUES (${theme}, ${seed.name}, ${seed.slug}, ${seed.description || null}, ${seed.accent}, ${seed.secondary}, ${seed.surface}, ${seed.surface_raised}, ${seed.surface_deep},
						${seed.background}, ${seed.logo}, ${seed.schedule}, ${seed.starts_on}, ${seed.ends_on}, ${seed.priority}, 0, UUID(), NOW(), NOW())`.execute(db);
			}
			log(`[octane-cms] database: ${seeds.length} starter designs for ${theme}`);
		}
		await sql`INSERT IGNORE INTO website_settings (\`key\`, \`value\`, \`comment\`) VALUES (${flag}, '1', 'The starter designs of this theme were added once')`.execute(db);
	}
}

/** Runs the migrations this database has not had yet; returns the names it ran. */
export const migrate = async (db: Db, log: (message: string) => void = console.log): Promise<string[]> =>
	db.connection().execute(async (connection) => {
		const locked = await sql<{ locked: number | null }>`SELECT GET_LOCK('octane_cms_migrate', 60) AS locked`.execute(connection);

		if (Number(locked.rows[0]?.locked) !== 1) throw new Error('Another Octane CMS process is setting up the database; try again.');

		try {
			await run(connection, `CREATE TABLE IF NOT EXISTS octane_cms_migrations (id INT UNSIGNED NOT NULL PRIMARY KEY, name VARCHAR(255) NOT NULL, ran_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP) ${TABLE}`);

			const done = new Set((await sql<{ id: number }>`SELECT id FROM octane_cms_migrations`.execute(connection)).rows.map((row) => Number(row.id)));
			const ran: string[] = [];

			for (const migration of [...MIGRATIONS].sort((a, b) => a.id - b.id)) {
				if (done.has(migration.id)) continue;

				log(`[octane-cms] database: ${migration.id} ${migration.name}`);
				await migration.up(connection);
				await sql`INSERT INTO octane_cms_migrations (id, name) VALUES (${migration.id}, ${migration.name})`.execute(connection);
				ran.push(migration.name);
			}

			await seedThemeDesigns(connection, log);
			return ran;
		} finally {
			await sql`SELECT RELEASE_LOCK('octane_cms_migrate')`.execute(connection);
		}
	});
