import type { SessionUser } from '../auth/types';
import { hasPermission } from '../permissions';

/**
 * The housekeeping's sections and the website permission each needs (on top of housekeeping_access, which opens the
 * housekeeping at all). Ranks come from website_permissions, so the hotel decides who may do what; a website role
 * (housekeeping/roles.ts) can open a section to a player apart from their rank.
 */
export const SECTIONS = {
	dashboard: null,
	settings: 'housekeeping_settings',
	themes: 'housekeeping_settings',
	languages: 'housekeeping_settings',
	permissions: 'housekeeping_settings',
	articles: 'housekeeping_articles',
	users: 'housekeeping_users',
	addresses: 'housekeeping_users',
	online: 'housekeeping_users',
	bans: 'housekeeping_bans',
	community: 'housekeeping_community',
	applications: 'housekeeping_applications',
	security: 'housekeeping_security',
	payments: 'housekeeping_payments',
	economy: 'housekeeping_economy',
	shop: 'housekeeping_shop',
	homes: 'housekeeping_homes',
	battlepass: 'housekeeping_battlepass',
	badges: 'housekeeping_badges',
	logo: 'generate_logo',
	tickets: 'manage_website_tickets',
	chatlogs: 'housekeeping_chatlogs',
	// A report is judged on the chat around it: who may not read chat logs may not read reports either.
	reports: 'housekeeping_chatlogs',
	commands: 'housekeeping_commandlogs',
	photos: 'housekeeping_photos',
	ranks: 'housekeeping_ranks',
	emulator: 'housekeeping_emulator',
	achievements: 'housekeeping_achievements',
	wordfilter: 'housekeeping_wordfilter',
	ads: 'housekeeping_ads',
	audit: 'housekeeping_audit',
	polls: 'housekeeping_polls',
	rooms: 'housekeeping_rooms',
	navigator: 'housekeeping_navigator',
	prizes: 'housekeeping_event_prizes',
	groups: 'housekeeping_groups',
	system: 'housekeeping_system',
	roles: 'housekeeping_roles'
} as const;

export type Section = keyof typeof SECTIONS;

export const canEnterHousekeeping = async (user: SessionUser | null): Promise<boolean> =>
	user !== null && (await hasPermission(user, 'housekeeping_access'));

export const canUse = async (user: SessionUser | null, section: Section): Promise<boolean> => {
	if (!(await canEnterHousekeeping(user))) return false;

	const permission = SECTIONS[section];

	return permission === null || (await hasPermission(user!, permission));
};

export const allowedSections = async (user: SessionUser | null): Promise<Section[]> => {
	const sections: Section[] = [];

	for (const section of Object.keys(SECTIONS) as Section[]) {
		if (await canUse(user, section)) sections.push(section);
	}

	return sections;
};

/** Which section a housekeeping path belongs to (/housekeeping/articles/5 -> articles). */
export const sectionOf = (pathname: string): Section | null => {
	const part = pathname.replace(/^\/housekeeping\/?/, '').split('/')[0] || 'dashboard';

	return part in SECTIONS ? (part as Section) : null;
};
