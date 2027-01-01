import { db } from '../database';
import { forgetRoleGrants, hasPermission } from '../permissions';
import { isTopRank, StaffActionError } from './users';
import { storedUserName } from '../userNames';

/**
 * Website roles: a named set of website permissions given to players apart from their rank ("News writer" opens
 * the articles without a staff rank in the hotel). They only add to what the rank gives, and only on the website:
 * the hotel never sees them. What staff may do with them follows the permissions grid's rules:
 * - a role holds only permissions the staff member who changes it holds;
 * - a role is given or taken only by someone who holds all its permissions, to a player below their own rank;
 * - a role with a housekeeping permission goes to a player below the staff ranks only from the owner.
 * Rules about acting on other players (ban, edit, rank) still compare ranks.
 */

export const NAME_MAX = 50;
export const DESCRIPTION_MAX = 255;

export interface Actor {
	id: number;
	rank: number;
}

/** What a staff member may change about a role's permissions, or why not. */
export const checkRolePermissions = (before: ReadonlySet<string>, after: ReadonlySet<string>, actorHolds: ReadonlySet<string>, known: ReadonlySet<string>): string | null => {
	for (const key of after) if (!known.has(key)) return 'This permission does not exist.';
	for (const key of new Set([...before, ...after])) {
		if (before.has(key) !== after.has(key) && !actorHolds.has(key)) return 'You can only add or remove permissions you have yourself.';
	}
	return null;
};

/** Whether a staff member may give a role to (or take it from) a player, or why not. */
export const checkRoleGrant = (input: { actorRank: number; owner: boolean; actorHolds: ReadonlySet<string>; targetRank: number; self: boolean; rolePermissions: ReadonlySet<string>; minStaff: number }): string | null => {
	if (input.self) return 'You cannot change your own roles.';
	if (input.targetRank >= input.actorRank) return 'You can only change players of a lower rank than your own.';
	for (const key of input.rolePermissions) if (!input.actorHolds.has(key)) return 'You can only give or take roles whose permissions you all have yourself.';
	if (!input.owner && input.targetRank < input.minStaff && [...input.rolePermissions].some((key) => key.startsWith('housekeeping'))) {
		return 'Only the owner can give a housekeeping permission to ranks below the staff ranks.';
	}
	return null;
};

const knownPermissions = async () => (await db().selectFrom('website_permissions').select(['permission', 'description']).orderBy('permission').execute()).map((row) => ({ key: row.permission, description: row.description ?? '' }));

/** The permissions the staff member holds, by rank or role, out of the known ones. */
const holdsOf = async (actor: Actor, keys: string[]): Promise<Set<string>> => {
	const held = new Set<string>();
	for (const key of keys) if (await hasPermission(actor, key)) held.add(key);
	return held;
};

const minStaffRank = async () => Number((await db().selectFrom('website_settings').select('value').where('key', '=', 'min_staff_rank').executeTakeFirst())?.value) || 4;

const readDetails = (input: { name: string; description: string; color: string }) => {
	const name = input.name.trim();
	const description = input.description.trim();
	const color = input.color.trim().toLowerCase();

	if (name.length < 2 || name.length > NAME_MAX) throw new StaffActionError('The name must be between 2 and 50 characters.');
	if (description.length > DESCRIPTION_MAX) throw new StaffActionError('The description may be at most 255 characters.');
	if (color && !/^#[0-9a-f]{6}$/.test(color)) throw new StaffActionError('The colour must look like #1e8ad6.');

	return { name, description: description || null, color: color || null };
};

export const listRoles = async () => {
	const [roles, permissions, members] = await Promise.all([
		db().selectFrom('octane_cms_roles').selectAll().orderBy('name').execute(),
		db().selectFrom('octane_cms_role_permissions').select(['role_id', 'permission']).execute(),
		db().selectFrom('octane_cms_user_roles').select(['role_id', (eb) => eb.fn.countAll<number>().as('n')]).groupBy('role_id').execute()
	]);

	return roles.map((role) => ({
		id: role.id,
		name: role.name,
		description: role.description,
		color: role.color,
		permissions: permissions.filter((p) => p.role_id === role.id).map((p) => p.permission),
		members: Number(members.find((m) => m.role_id === role.id)?.n ?? 0)
	}));
};

export const roleDetail = async (actor: Actor, id: number) => {
	const role = await db().selectFrom('octane_cms_roles').selectAll().where('id', '=', id).executeTakeFirst();
	if (!role) return null;

	const [granted, members, known] = await Promise.all([
		db().selectFrom('octane_cms_role_permissions').select('permission').where('role_id', '=', id).execute(),
		db()
			.selectFrom('octane_cms_user_roles as ur')
			.innerJoin('users as u', 'u.id', 'ur.user_id')
			.leftJoin('users as g', 'g.id', 'ur.granted_by')
			.select(['u.id', 'u.username', 'u.rank', 'u.look', 'ur.created_at', 'g.username as grantedBy'])
			.where('ur.role_id', '=', id)
			.orderBy('u.username')
			.execute(),
		knownPermissions()
	]);
	const held = await holdsOf(actor, known.map((p) => p.key));

	return {
		role: { id: role.id, name: role.name, description: role.description, color: role.color },
		permissions: known.map((p) => ({ ...p, granted: granted.some((g) => g.permission === p.key), mayChange: held.has(p.key) })),
		members: members.map((m) => ({ id: m.id, username: m.username, rank: m.rank, look: m.look, since: m.created_at?.toISOString() ?? null, grantedBy: m.grantedBy ?? null }))
	};
};

export const createRole = async (input: { name: string; description: string; color: string }) => {
	const values = readDetails(input);
	if (await db().selectFrom('octane_cms_roles').select('id').where('name', '=', values.name).executeTakeFirst()) throw new StaffActionError('A role with this name already exists.');

	const result = await db().insertInto('octane_cms_roles').values({ ...values, created_at: new Date() }).executeTakeFirst();
	return Number(result.insertId);
};

export const updateRole = async (actor: Actor, id: number, input: { name: string; description: string; color: string; permissions: string[] }) => {
	const values = readDetails(input);
	const role = await db().selectFrom('octane_cms_roles').select('id').where('id', '=', id).executeTakeFirst();
	if (!role) throw new StaffActionError('This role does not exist.');
	if (await db().selectFrom('octane_cms_roles').select('id').where('name', '=', values.name).where('id', '<>', id).executeTakeFirst()) throw new StaffActionError('A role with this name already exists.');

	const known = (await knownPermissions()).map((p) => p.key);
	const before = new Set((await db().selectFrom('octane_cms_role_permissions').select('permission').where('role_id', '=', id).execute()).map((row) => row.permission));
	const after = new Set(input.permissions);
	const problem = checkRolePermissions(before, after, await holdsOf(actor, known), new Set(known));
	if (problem) throw new StaffActionError(problem);

	const added = [...after].filter((key) => !before.has(key));
	// The rule for giving a role to a player (checkRoleGrant) holds for a role they already have: an empty role given
	// first and filled afterwards would get round it.
	if (added.some((key) => key.startsWith('housekeeping')) && !(await isTopRank(actor.rank))) {
		const player = await db()
			.selectFrom('octane_cms_user_roles as r')
			.innerJoin('users as u', 'u.id', 'r.user_id')
			.select('u.id')
			.where('r.role_id', '=', id)
			.where('u.rank', '<', await minStaffRank())
			.limit(1)
			.executeTakeFirst();
		if (player) throw new StaffActionError('Only the owner can give a housekeeping permission to ranks below the staff ranks.');
	}

	await db().updateTable('octane_cms_roles').set(values).where('id', '=', id).execute();
	const removed = [...before].filter((key) => !after.has(key));
	if (removed.length) await db().deleteFrom('octane_cms_role_permissions').where('role_id', '=', id).where('permission', 'in', removed).execute();
	if (added.length) await db().insertInto('octane_cms_role_permissions').values(added.map((permission) => ({ role_id: id, permission }))).execute();
	forgetRoleGrants();

	return { ...values, added, removed };
};

/** Deleting a role takes it from every member: only for someone who holds all its permissions. */
export const deleteRole = async (actor: Actor, id: number) => {
	const permissions = (await db().selectFrom('octane_cms_role_permissions').select('permission').where('role_id', '=', id).execute()).map((row) => row.permission);
	const held = await holdsOf(actor, permissions);
	if (permissions.some((key) => !held.has(key))) throw new StaffActionError('You can only give or take roles whose permissions you all have yourself.');

	await db().deleteFrom('octane_cms_user_roles').where('role_id', '=', id).execute();
	await db().deleteFrom('octane_cms_role_permissions').where('role_id', '=', id).execute();
	await db().deleteFrom('octane_cms_roles').where('id', '=', id).execute();
	forgetRoleGrants();
};

export const rolesOf = async (userId: number) =>
	(
		await db()
			.selectFrom('octane_cms_user_roles as ur')
			.innerJoin('octane_cms_roles as r', 'r.id', 'ur.role_id')
			.select(['r.id', 'r.name', 'r.color'])
			.where('ur.user_id', '=', userId)
			.orderBy('r.name')
			.execute()
			.catch(() => [])
	).map((role) => ({ id: role.id, name: role.name, color: role.color }));

/** Gives (add) or takes (remove) a role, by the rules above. */
export const changeMember = async (actor: Actor, roleId: number, target: { id: number; rank: number } | undefined, add: boolean) => {
	if (!target) throw new StaffActionError('This player does not exist.');
	if (!(await db().selectFrom('octane_cms_roles').select('id').where('id', '=', roleId).executeTakeFirst())) throw new StaffActionError('This role does not exist.');

	const rolePermissions = new Set((await db().selectFrom('octane_cms_role_permissions').select('permission').where('role_id', '=', roleId).execute()).map((row) => row.permission));
	const problem = checkRoleGrant({
		actorRank: actor.rank,
		owner: await isTopRank(actor.rank),
		actorHolds: await holdsOf(actor, [...rolePermissions]),
		targetRank: target.rank,
		self: target.id === actor.id,
		rolePermissions,
		minStaff: await minStaffRank()
	});
	if (problem) throw new StaffActionError(problem);

	if (add) {
		await db().insertInto('octane_cms_user_roles').ignore().values({ user_id: target.id, role_id: roleId, granted_by: actor.id, created_at: new Date() }).execute();
	} else {
		await db().deleteFrom('octane_cms_user_roles').where('user_id', '=', target.id).where('role_id', '=', roleId).execute();
	}
	forgetRoleGrants(target.id);
};

export const playerByName = async (username: string) =>
	db().selectFrom('users').select(['id', 'rank']).where('username', '=', await storedUserName(username.trim())).executeTakeFirst();
export const playerById = (id: number) => db().selectFrom('users').select(['id', 'rank']).where('id', '=', id).executeTakeFirst();
