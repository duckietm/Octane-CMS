import { sql } from 'kysely';
import { db } from './database';
import { shownOnline } from './hiddenOnline';
import { settings } from './settings';

/**
 * The game's groups (guilds) and their forums, read-only: Polaris keeps a loaded group, its threads and their
 * comments in memory and writes them back, so the website never changes them (a change would be lost or undone).
 * The site shows what the game shows to the same player: the forum follows the group's own read setting, and
 * hidden threads and comments stay hidden. The housekeeping (staff) sees everything, hidden posts included.
 */

export const PER_PAGE = 24;
const MEMBERS = 30;
const THREADS = 30;
const COMMENTS = 200;

/** guilds_members.level_id: 3 is a request to join, not a member; 4 is never stored. */
export type Role = 'owner' | 'admin' | 'member';
const ROLE: Partial<Record<number, Role>> = { 0: 'owner', 1: 'admin', 2: 'member' };
export type Access = 'EVERYONE' | 'MEMBERS' | 'ADMINS';

/** Polaris' thread and comment states: 0 open, 1 closed, 10 and 20 hidden (by staff or by a group admin). */
export const isHidden = (state: number): boolean => state === 10 || state === 20;

/** guilds.state: who may join. */
export const joinRule = (state: number): 'open' | 'exclusive' | 'closed' => (state === 1 || state === 3 ? 'exclusive' : state === 2 || state === 4 ? 'closed' : 'open');

/** Whether a viewer with this role (null: not a member, or not signed in) may read a forum set to `access`. */
export const canRead = (access: Access, role: Role | null): boolean => (access === 'EVERYONE' ? true : access === 'MEMBERS' ? role !== null : role === 'owner' || role === 'admin');

/**
 * A group badge as an image. Group badges are composed codes (base and layers), drawn by an imager rather than kept
 * as files: the website setting group_badge_url ({code} is the badge code), the older group_badges_path (a folder of
 * GIFs) or, without either, Habbo's public imager.
 * Only http(s) and site paths are used, so the setting cannot put a script in an image address.
 */
export const badgeUrl = (template: string, code: string): string | null => {
	if (!code || !/^[a-zA-Z0-9]+$/.test(code)) return null;
	const pattern = /^(https?:\/\/|\/)[^\s"'<>]*\{code\}[^\s"'<>]*$/.test(template) ? template : 'https://www.habbo.com/habbo-imaging/badge/{code}.gif';
	return pattern.replace('{code}', code);
};

/** Where this hotel keeps its group badges, {code} being the badge code; empty when staff set neither address. */
export const badgeTemplate = async () => {
	const values = await settings();
	const template = (values.get('group_badge_url') ?? '').trim();
	const path = (values.get('group_badges_path') ?? '').trim();
	return template || (path ? `${path}{code}.gif` : '');
};

const searchText = (value: string | null) => (value ?? '').trim().slice(0, 50);
const like = (text: string) => `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** Groups by name (or by owner, for staff), most members first. */
export const groupList = async (query: string | null, page: number, byOwner = false) => {
	const q = searchText(query);
	const where = q ? (byOwner ? sql`WHERE (g.name LIKE ${like(q)} OR u.username = ${q})` : sql`WHERE g.name LIKE ${like(q)}`) : sql``;
	const safe = Math.min(Math.max(1, Math.trunc(page) || 1), 10_000);
	const [rows, total, template] = await Promise.all([
		sql<{ id: number; name: string; description: string; badge: string; state: number; room_id: number; owner: string | null; owner_id: number; members: number }>`
			SELECT g.id, g.name, g.description, g.badge, g.state, g.room_id, g.user_id AS owner_id, u.username AS owner,
				(SELECT COUNT(*) FROM guilds_members m WHERE m.guild_id = g.id AND m.level_id < 3) AS members
			FROM guilds g LEFT JOIN users u ON u.id = g.user_id ${where}
			ORDER BY members DESC, g.id DESC LIMIT ${PER_PAGE} OFFSET ${(safe - 1) * PER_PAGE}`.execute(db()),
		sql<{ n: number }>`SELECT COUNT(*) AS n FROM guilds g LEFT JOIN users u ON u.id = g.user_id ${where}`.execute(db()),
		badgeTemplate()
	]);
	const count = Number(total.rows[0]?.n ?? 0);
	return {
		groups: rows.rows.map((g) => ({
			id: Number(g.id),
			name: g.name,
			description: g.description,
			badge: badgeUrl(template, g.badge),
			join: joinRule(Number(g.state)),
			roomId: Number(g.room_id) || null,
			owner: g.owner === null ? null : { id: Number(g.owner_id), username: g.owner },
			members: Number(g.members)
		})),
		query: q,
		page: safe,
		pages: Math.max(1, Math.ceil(count / PER_PAGE)),
		total: count
	};
};

type GroupRow = {
	id: number;
	name: string;
	description: string;
	badge: string;
	state: number;
	room_id: number;
	date_created: number;
	forum: string;
	read_forum: Access;
	user_id: number;
	owner: string | null;
	owner_look: string | null;
	room: string | null;
};

const groupRow = async (id: number) => {
	if (!Number.isSafeInteger(id) || id < 1) return null;
	const { rows } = await sql<GroupRow>`
		SELECT g.id, g.name, g.description, g.badge, g.state, g.room_id, g.date_created, g.forum, g.read_forum, g.user_id,
			u.username AS owner, u.look AS owner_look, r.name AS room
		FROM guilds g LEFT JOIN users u ON u.id = g.user_id LEFT JOIN rooms r ON r.id = g.room_id WHERE g.id = ${id}`.execute(db());
	return rows[0] ?? null;
};

/** A player's role in a group, or null (not a member, only asked to join, or not signed in). */
export const roleIn = async (groupId: number, userId: number | null): Promise<Role | null> => {
	if (!userId) return null;
	const { rows } = await sql<{ level_id: number; owner: number }>`
		SELECT m.level_id, g.user_id = ${userId} AS owner FROM guilds g LEFT JOIN guilds_members m ON m.guild_id = g.id AND m.user_id = ${userId} WHERE g.id = ${groupId}`.execute(db());
	const row = rows[0];
	if (!row) return null;
	if (Number(row.owner) === 1) return 'owner';
	return row.level_id === null ? null : (ROLE[Number(row.level_id)] ?? null);
};

const members = async (groupId: number, limit: number, withRequests: boolean) =>
	(
		await sql<{ user_id: number; level_id: number; member_since: number; username: string | null; look: string | null; online: string | number | null }>`
			SELECT m.user_id, m.level_id, m.member_since, u.username, u.look, u.online FROM guilds_members m LEFT JOIN users u ON u.id = m.user_id
			WHERE m.guild_id = ${groupId} ${withRequests ? sql`` : sql`AND m.level_id < 3`} ORDER BY m.level_id ASC, m.member_since ASC LIMIT ${limit}`.execute(db())
	).rows.map((m) => ({
		id: Number(m.user_id),
		username: m.username ?? '?',
		look: m.look ?? '',
		// Staff (who see the requests too) see who is in the hotel; the public page leaves out who hides it.
		online: withRequests ? String(m.online) === '1' : shownOnline(Number(m.user_id), m.online === null ? null : String(m.online)),
		role: (ROLE[Number(m.level_id)] ?? 'request') as Role | 'request',
		since: Number(m.member_since)
	}));

const memberCount = async (groupId: number) => Number((await sql<{ n: number }>`SELECT COUNT(*) AS n FROM guilds_members WHERE guild_id = ${groupId} AND level_id < 3`.execute(db())).rows[0]?.n ?? 0);

const threads = async (groupId: number, withHidden: boolean, limit = THREADS) =>
	(
		await sql<{ id: number; subject: string; posts_count: number; created_at: number; updated_at: number; state: number; pinned: number; locked: number; opener: string | null; opener_id: number; admin: string | null }>`
			SELECT t.id, t.subject, t.posts_count, t.created_at, t.updated_at, t.state, t.pinned, t.locked, t.opener_id, u.username AS opener, a.username AS admin
			FROM guilds_forums_threads t LEFT JOIN users u ON u.id = t.opener_id LEFT JOIN users a ON a.id = t.admin_id
			WHERE t.guild_id = ${groupId} ${withHidden ? sql`` : sql`AND t.state NOT IN (10, 20)`}
			ORDER BY t.pinned DESC, t.updated_at DESC LIMIT ${limit}`.execute(db())
	).rows.map((t) => ({
		id: Number(t.id),
		subject: t.subject,
		posts: Number(t.posts_count),
		created: Number(t.created_at),
		updated: Number(t.updated_at),
		pinned: Number(t.pinned) === 1,
		locked: Number(t.locked) === 1,
		hidden: isHidden(Number(t.state)),
		hiddenBy: withHidden && isHidden(Number(t.state)) ? t.admin : null,
		opener: { id: Number(t.opener_id), username: t.opener ?? '?' }
	}));

const shapeGroup = (g: GroupRow, template: string) => ({
	id: Number(g.id),
	name: g.name,
	description: g.description,
	badge: badgeUrl(template, g.badge),
	join: joinRule(Number(g.state)),
	created: Number(g.date_created),
	room: Number(g.room_id) > 0 ? { id: Number(g.room_id), name: g.room ?? '?' } : null,
	owner: g.owner === null ? null : { id: Number(g.user_id), username: g.owner, look: g.owner_look ?? '' }
});

/** A group's site page: what anyone sees, and the forum's threads when this viewer may read it. */
export const groupPage = async (id: number, viewerId: number | null) => {
	const g = await groupRow(id);
	if (!g) return null;
	const role = await roleIn(g.id, viewerId);
	const forumOn = g.forum === '1';
	const readable = forumOn && canRead(g.read_forum, role);
	const [list, count, template, topics] = await Promise.all([members(g.id, MEMBERS, false), memberCount(g.id), badgeTemplate(), readable ? threads(g.id, false) : []]);
	return {
		group: shapeGroup(g, template),
		members: list,
		memberCount: count,
		role,
		forum: { enabled: forumOn, readable, access: g.read_forum, threads: topics }
	};
};

const comments = async (threadId: number, withHidden: boolean) =>
	(
		await sql<{ id: number; user_id: number; message: string; created_at: number; state: number; username: string | null; look: string | null; admin: string | null }>`
			SELECT c.id, c.user_id, c.message, c.created_at, c.state, u.username, u.look, a.username AS admin
			FROM guilds_forums_comments c LEFT JOIN users u ON u.id = c.user_id LEFT JOIN users a ON a.id = c.admin_id
			WHERE c.thread_id = ${threadId} ORDER BY c.id ASC LIMIT ${COMMENTS}`.execute(db())
	).rows.map((c) => {
		const hidden = isHidden(Number(c.state));
		return {
			id: Number(c.id),
			author: { id: Number(c.user_id), username: c.username ?? '?', look: c.look ?? '' },
			// A hidden comment keeps its place in the thread, without its words, as in the game; staff read it.
			message: hidden && !withHidden ? null : c.message,
			at: Number(c.created_at),
			hidden,
			hiddenBy: withHidden && hidden ? c.admin : null
		};
	});

const threadRow = async (groupId: number, threadId: number) => {
	if (!Number.isSafeInteger(threadId) || threadId < 1) return null;
	const { rows } = await sql<{ id: number; subject: string; state: number; locked: number; pinned: number; created_at: number }>`
		SELECT id, subject, state, locked, pinned, created_at FROM guilds_forums_threads WHERE id = ${threadId} AND guild_id = ${groupId}`.execute(db());
	return rows[0] ?? null;
};

/** One forum thread on the site: null when it does not exist or is hidden; `readable: false` when this viewer may not read the forum. */
export const threadPage = async (groupId: number, threadId: number, viewerId: number | null) => {
	const g = await groupRow(groupId);
	if (!g || g.forum !== '1') return null;
	const t = await threadRow(g.id, threadId);
	if (!t || isHidden(Number(t.state))) return null;
	const template = await badgeTemplate();
	const group = shapeGroup(g, template);
	if (!canRead(g.read_forum, await roleIn(g.id, viewerId))) return { group, readable: false as const };
	return {
		group,
		readable: true as const,
		thread: { id: Number(t.id), subject: t.subject, locked: Number(t.locked) === 1, pinned: Number(t.pinned) === 1, created: Number(t.created_at) },
		comments: await comments(Number(t.id), false)
	};
};

/** A group for staff: every member and request, every thread (hidden ones too), and one thread's comments when asked. */
export const groupForStaff = async (id: number, threadId: number | null) => {
	const g = await groupRow(id);
	if (!g) return null;
	const [list, count, template, topics] = await Promise.all([members(g.id, 500, true), memberCount(g.id), badgeTemplate(), threads(g.id, true, 200)]);
	const open = threadId ? await threadRow(g.id, threadId) : null;
	return {
		group: { ...shapeGroup(g, template), forum: g.forum === '1', readForum: g.read_forum },
		members: list,
		memberCount: count,
		threads: topics,
		thread: open ? { id: Number(open.id), subject: open.subject, hidden: isHidden(Number(open.state)), comments: await comments(Number(open.id), true) } : null
	};
};
