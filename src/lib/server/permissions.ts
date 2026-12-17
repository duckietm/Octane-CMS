import { db } from './database';

const TTL_MS = 30_000;
let cache: { at: number; values: Map<string, number | null> } | null = null;
const roleCache = new Map<number, { at: number; keys: Set<string> }>();

/** Who a permission is checked for: a rank alone, or a player (their rank, and the website roles they were given). */
export type Holder = number | undefined | null | { id: number; rank: number };

/**
 * The permissions a player has through website roles (housekeeping/roles.ts), apart from their rank; kept for a few
 * seconds like the rank permissions.
 */
export const roleGrants = async (userId: number): Promise<Set<string>> => {
	const cached = roleCache.get(userId);
	if (cached && Date.now() - cached.at <= TTL_MS) return cached.keys;

	const rows = await db()
		.selectFrom('octane_cms_user_roles as ur')
		.innerJoin('octane_cms_role_permissions as rp', 'rp.role_id', 'ur.role_id')
		.select('rp.permission')
		.where('ur.user_id', '=', userId)
		.execute()
		.catch(() => []);
	const keys = new Set(rows.map((row) => row.permission));

	if (roleCache.size > 5000) roleCache.clear();
	roleCache.set(userId, { at: Date.now(), keys });
	return keys;
};

/** After a role or its members change: the next check reads the roles again (in this process at once, others in seconds). */
export const forgetRoleGrants = (userId?: number): void => {
	if (userId === undefined) roleCache.clear();
	else roleCache.delete(userId);
};

/**
 * AtomCMS' website_permissions: a permission and the lowest rank that has it (min_rank). A missing key, or one without a
 * number, gives the default. Checked for a player, a website role that holds the permission grants it too.
 */
export const hasPermission = async (holder: Holder, key: string, fallback = false): Promise<boolean> => {
	if (!cache || Date.now() - cache.at > TTL_MS) {
		const rows = await db().selectFrom('website_permissions').select(['permission', 'min_rank']).execute().catch(() => []);
		cache = { at: Date.now(), values: new Map(rows.map((row) => [row.permission, row.min_rank === null || row.min_rank === '' || Number.isNaN(Number(row.min_rank)) ? null : Number(row.min_rank)])) };
	}

	const rank = typeof holder === 'object' && holder !== null ? holder.rank : (holder ?? undefined);
	const minRank = cache.values.get(key);
	const byRank = minRank === undefined || minRank === null ? fallback : rank !== undefined && rank >= minRank;

	if (byRank || typeof holder !== 'object' || holder === null) return byRank;

	return (await roleGrants(holder.id)).has(key);
};
