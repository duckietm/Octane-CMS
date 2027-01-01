import { forgetEmulatorShared, SHARED_WITH_EMULATOR } from '../sharedSettings';
import { sql } from 'kysely';
import { db } from '../database';
import { rconReachable, sendCommand } from '../rcon';

/**
 * Housekeeping hotel tools: how ranks look (name, badge, staff colours, chat prefix; never their rights, which
 * Polaris keeps and audits itself), and the emulator settings and texts. After a change the emulator is asked to
 * reload that part (RCON reloadcontent), so it takes effect without a restart.
 */
export type ReloadResult = 'reloaded' | 'offline' | 'refused';

export const reloadEmulator = async (target: 'config' | 'texts' | 'permissions' | 'achievements' | 'wordfilter' | 'calendar' | 'navigator'): Promise<ReloadResult> => {
	if (!(await rconReachable())) return 'offline';

	try {
		const response = await sendCommand('reloadcontent', { target });
		return response.status === 0 ? 'reloaded' : 'refused';
	} catch {
		return 'offline';
	}
};

// ---------------------------------------------------------------- ranks

export interface RankLook {
	rank_name: string;
	badge: string;
	hidden_rank: number;
	job_description: string;
	staff_color: string;
	staff_background: string;
	prefix: string;
	prefix_color: string;
}

export const rankList = async () =>
	(
		await sql<RankLook & { id: number; players: number }>`
			SELECT p.id, p.rank_name, p.badge, p.hidden_rank, p.job_description, p.staff_color, p.staff_background, p.prefix, p.prefix_color,
				(SELECT COUNT(*) FROM users u WHERE u.rank = p.id) AS players
			FROM permission_ranks p ORDER BY p.id`.execute(db())
	).rows.map((row) => ({ ...row, players: Number(row.players) }));

export class RankError extends Error {}

const COLOR = /^#[0-9a-fA-F]{6}$/;

/** Checks a rank's look; returns the values to write or the field errors. */
export const readRankLook = (form: FormData): { values: RankLook } | { errors: Record<string, string> } => {
	const text = (name: string) => String(form.get(name) ?? '').trim();
	const values: RankLook = {
		rank_name: text('rank_name'),
		badge: text('badge'),
		hidden_rank: form.has('hidden_rank') ? 1 : 0,
		job_description: text('job_description'),
		staff_color: text('staff_color') || '#327fa8',
		staff_background: text('staff_background') || 'staff-bg.png',
		prefix: text('prefix'),
		prefix_color: text('prefix_color')
	};
	const errors: Record<string, string> = {};

	if (values.rank_name.length < 1 || values.rank_name.length > 25) errors.rank_name = 'The name must be between 1 and 25 characters.';
	if (!/^[A-Za-z0-9_-]{0,12}$/.test(values.badge)) errors.badge = 'A badge code of up to 12 letters, digits, - or _.';
	if (values.job_description.length > 255) errors.job_description = 'At most 255 characters.';
	if (!COLOR.test(values.staff_color)) errors.staff_color = 'A colour like #327fa8.';
	if (!/^(?!.*\.\.)[A-Za-z0-9_-][A-Za-z0-9_./-]{0,254}$/.test(values.staff_background)) errors.staff_background = 'A file name under /assets/images, like staff-bg.png.';
	if (values.prefix.length > 5 || /[<>]/.test(values.prefix)) errors.prefix = 'Up to 5 characters, no < or >.';
	if (values.prefix_color && !COLOR.test(values.prefix_color)) errors.prefix_color = 'A colour like #327fa8, or empty.';

	return Object.keys(errors).length > 0 ? { errors } : { values };
};

/** Staff edit ranks up to their own (a moderator cannot rename the owner's rank). */
export const updateRankLook = async (actorRank: number, id: number, values: RankLook): Promise<void> => {
	if (id > actorRank) throw new RankError('You can only change ranks up to your own.');

	const result = await db().updateTable('permission_ranks').set(values).where('id', '=', id).executeTakeFirst();

	if (Number(result.numUpdatedRows) === 0) throw new RankError('This rank does not exist.');
};

// ---------------------------------------------------------------- emulator settings and texts

const escapeLike = (value: string) => value.replace(/[\\%_]/g, (char) => `\\${char}`);

/**
 * Emulator settings that hold a secret or guard the login (the Turnstile keys the website shares with the emulator,
 * and anything named like a secret, password or token): only the highest rank sees or changes them, and their
 * values never reach the log.
 */
const GUARDED_EMULATOR_KEYS = new Set(Object.values(SHARED_WITH_EMULATOR));
export const isGuardedEmulatorKey = (key: string): boolean => GUARDED_EMULATOR_KEYS.has(key) || /secret|passw|token|api[._-]?key|private/i.test(key);

/** Whole groups of emulator keys that steer the server itself (by the key's first part). */
const OWNER_GROUPS = /^(rcon|io|network|net|ws|websockets?|db|database|mysql|runtime|threads?|debug|logging|encryption|crypto|ssl|tls|proxy|nitro|camera|imager|youtube)(\.|$)/i;
/** Parts of a key that point at the outside world: addresses, ports, folders, allow-lists. */
const OWNER_PARTS = /^(host|hostname|ip|ips|port|url|urls|uri|endpoint|domain|location|path|paths|dir|directory|folder|file|whitelist|allowlist|allowed|header|origin|origins)$/i;
/** Currency the emulator hands out by itself (every few minutes, on sign-up, as a reward). */
const OWNER_ECONOMY = /^hotel\.(auto|users?\.(start|default)|start(ing)?|new\.?users?)\.|(credits|pixels|duckets|points|diamonds|seasonal)[._-]?(amount|reward|start|starting|bonus|max|per)|^(hotel\.)?(credits|pixels|points|diamonds)\.(start|starting|default|amount)/i;

/**
 * Emulator settings only the highest rank changes (other staff see them, read-only): where RCON listens and who may
 * use it, ports, folders and addresses the emulator reads from or writes to, and the currency it hands out by itself.
 * Anyone with the emulator section could otherwise open RCON to an address of their own, point an output folder at
 * the website's files, or have the hotel pay every player (and their own accounts) without end.
 */
export const isOwnerOnlyEmulatorKey = (key: string): boolean =>
	isGuardedEmulatorKey(key) || OWNER_GROUPS.test(key) || key.split(/[._-]/).some((part) => OWNER_PARTS.test(part)) || OWNER_ECONOMY.test(key);

export const emulatorSettings = async (search: string, owner = false) => {
	let query = db().selectFrom('emulator_settings').select(['key', 'value', 'comment']);

	if (search) query = query.where((eb) => eb.or([eb('key', 'like', `%${escapeLike(search)}%`), eb('value', 'like', `%${escapeLike(search)}%`), eb('comment', 'like', `%${escapeLike(search)}%`)]));

	const rows = await query.orderBy('key').limit(2000).execute();

	// A secret's value is never sent to the page, not even to the highest rank: an empty field keeps it, a typed
	// value replaces it. A search must not find one by its value either.
	const needle = search.toLowerCase();
	return rows.flatMap((row) => {
		if (!isGuardedEmulatorKey(row.key)) return [{ ...row, locked: !owner && isOwnerOnlyEmulatorKey(row.key) }];
		if (!owner || (needle && !row.key.toLowerCase().includes(needle))) return [];
		return [{ key: row.key, value: '', comment: 'Secret: not shown. Leave empty to keep it, or type a new value to replace it.', locked: false }];
	});
};

export const emulatorTexts = async (search: string, page: number, perPage = 50) => {
	let query = db().selectFrom('emulator_texts').select(['key', 'value']);

	if (search) query = query.where((eb) => eb.or([eb('key', 'like', `%${escapeLike(search)}%`), eb('value', 'like', `%${escapeLike(search)}%`)]));

	const rows = await query.orderBy('key').limit(perPage + 1).offset((page - 1) * perPage).execute();

	return { rows: rows.slice(0, perPage), more: rows.length > perPage };
};

/** Changes existing keys only (a typo can never add a setting the emulator does not know); returns the keys changed. */
export const saveEmulatorValues = async (table: 'emulator_settings' | 'emulator_texts', changes: Map<string, string>, maxLength: number, owner = false): Promise<{ key: string; from: string; to: string }[]> => {
	// Secrets and the settings that steer the server are left alone unless the highest rank saves them.
	if (table === 'emulator_settings' && !owner) for (const key of [...changes.keys()]) if (isOwnerOnlyEmulatorKey(key)) changes.delete(key);

	const keys = [...changes.keys()].slice(0, 500);

	if (keys.length === 0) return [];

	const current = new Map((await db().selectFrom(table).select(['key', 'value']).where('key', 'in', keys).execute()).map((row) => [row.key, row.value]));
	const changed: { key: string; from: string; to: string }[] = [];

	for (const [key, value] of changes) {
		const before = current.get(key);
		const after = value.slice(0, maxLength);

		if (before === undefined || before === after) continue;
		// A secret's field arrives empty when it was not touched (its value is never shown).
		if (table === 'emulator_settings' && isGuardedEmulatorKey(key) && after === '') continue;

		await db().updateTable(table).set({ value: after }).where('key', '=', key).execute();
		const guarded = table === 'emulator_settings' && isGuardedEmulatorKey(key);
		if (guarded) forgetEmulatorShared();
		changed.push(guarded ? { key, from: before ? '(secret)' : '', to: after ? '(secret)' : '' } : { key, from: before, to: after });
	}

	return changed;
};
