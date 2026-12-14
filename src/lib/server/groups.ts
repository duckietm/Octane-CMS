import { sql } from 'kysely';
import { canReadForum, isVisible, joinRule, roleOf, type GroupRole } from '#lib/groupForum.ts';
import { db } from './database';
import { setting } from './settings';

/**
 * The game's groups on the website (Community → Groups): a searchable list, each group's page with its members and
 * forum, and a forum thread. Read-only: groups are made and joined in the game. The forum follows the group's own
 * setting, as the game does, and leaves out threads and posts staff or the group's admins hid.
 */

const GROUPS_PER_PAGE = 24;
const POSTS_PER_PAGE = 20;
const MAX_PAGE = 10_000;

const iso = (unix: number | null | undefined): string | null => (unix ? new Date(Number(unix) * 1000).toISOString() : null);
const clampPage = (page: number) => Math.min(MAX_PAGE, Math.max(1, Math.trunc(page) || 1));

/** Where group badge images are (group_badges_path; the code and .gif are appended), or null when not set. */
const badgeBase = async (): Promise<string | null> => (await setting('group_badges_path')).trim() || null;
const badgeOf = (base: string | null, code: string | null) => (base && code ? `${base}${code}.gif` : null);

export const groupList = async (query: string, page: number) => {
	const q = query.trim().slice(0, 50);
	const safe = clampPage(page);
	const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
	const where = q ? sql`WHERE g.name LIKE ${like}` : sql``;
	const [rows, total, base] = await Promise.all([
		sql<{ id: number; name: string; description: string; badge: string | null; members: number; owner: string | null }>`
			SELECT g.id, g.name, g.description, g.badge, u.username AS owner,
				(SELECT COUNT(*) FROM guilds_members m WHERE m.guild_id = g.id AND m.level_id IN (0, 1, 2)) AS members
			FROM guilds g LEFT JOIN users u ON u.id = g.user_id ${where}
			ORDER BY members DESC, g.id DESC LIMIT ${GROUPS_PER_PAGE} OFFSET ${(safe - 1) * GROUPS_PER_PAGE}`.execute(db()),
		sql<{ n: number }>`SELECT COUNT(*) AS n FROM guilds g ${where}`.execute(db()),
		badgeBase()
	]);
	const count = Number(total.rows[0]?.n ?? 0);
	return {
		groups: rows.rows.map((row) => ({ id: row.id, name: row.name, description: row.description, badge: badgeOf(base, row.badge), members: Number(row.members), owner: row.owner })),
		query: q,
		page: safe,
		pages: Math.max(1, Math.ceil(count / GROUPS_PER_PAGE)),
		total: count
	};
};

const viewerRole = async (groupId: number, viewerId: number | null): Promise<GroupRole | null> => {
	if (!viewerId) return null;
	const row = await sql<{ level: number }>`SELECT level_id AS level FROM guilds_members WHERE guild_id = ${groupId} AND user_id = ${viewerId} LIMIT 1`.execute(db());
	return roleOf(row.rows[0] ? Number(row.rows[0].level) : null);
};

const groupRow = async (id: number) =>
	(
		await sql<{ id: number; name: string; description: string; badge: string | null; state: number; created: number; forum: string; read_forum: string; owner: string | null; owner_look: string | null; room_id: number; room: string | null; room_state: string | null }>`
			SELECT g.id, g.name, g.description, g.badge, g.state, g.date_created AS created, g.forum, g.read_forum, u.username AS owner, u.look AS owner_look,
				g.room_id, r.name AS room, r.state AS room_state
			FROM guilds g LEFT JOIN users u ON u.id = g.user_id LEFT JOIN rooms r ON r.id = g.room_id WHERE g.id = ${id}`.execute(db())
	).rows[0];

/** A group's page: who leads it, its members (leaders first), and its forum's latest threads if the viewer may read it (posts counted without the hidden ones). */
export const groupPage = async (id: number, viewerId: number | null) => {
	const group = await groupRow(id);
	if (!group) return null;
	const [role, members, count, base] = await Promise.all([
		viewerRole(id, viewerId),
		sql<{ username: string; look: string; level: number; since: number }>`
			SELECT u.username, u.look, m.level_id AS level, m.member_since AS since FROM guilds_members m JOIN users u ON u.id = m.user_id
			WHERE m.guild_id = ${id} AND m.level_id IN (0, 1, 2) ORDER BY m.level_id, m.member_since LIMIT 24`.execute(db()),
		sql<{ n: number }>`SELECT COUNT(*) AS n FROM guilds_members WHERE guild_id = ${id} AND level_id IN (0, 1, 2)`.execute(db()),
		badgeBase()
	]);
	const forumOn = group.forum === '1';
	const readable = forumOn && canReadForum(group.read_forum, role);
	const threads = readable
		? (
				await sql<{ id: number; subject: string; posts: number; updated: number; pinned: number; locked: number; state: number; author: string | null }>`
					SELECT t.id, t.subject, (SELECT COUNT(*) FROM guilds_forums_comments c WHERE c.thread_id = t.id AND c.state < 10) AS posts, t.updated_at AS updated, t.pinned, t.locked, t.state, u.username AS author
					FROM guilds_forums_threads t LEFT JOIN users u ON u.id = t.opener_id
					WHERE t.guild_id = ${id} AND t.state < 10 ORDER BY t.pinned DESC, t.updated_at DESC LIMIT 30`.execute(db())
			).rows.map((t) => ({ id: t.id, subject: t.subject, posts: Number(t.posts), updated: iso(t.updated), pinned: Number(t.pinned) === 1, locked: Number(t.locked) === 1, author: t.author }))
		: [];
	return {
		group: {
			id: group.id,
			name: group.name,
			description: group.description,
			badge: badgeOf(base, group.badge),
			created: iso(group.created),
			join: joinRule(Number(group.state)),
			owner: group.owner ? { username: group.owner, look: group.owner_look ?? '' } : null,
			// The group's room, unless nobody may see it.
			room: group.room && group.room_state !== 'invisible' ? { id: group.room_id, name: group.room } : null
		},
		role,
		members: members.rows.map((m) => ({ username: m.username, look: m.look, role: roleOf(Number(m.level))!, since: iso(m.since) })),
		memberCount: Number(count.rows[0]?.n ?? 0),
		forum: { enabled: forumOn, readable, access: group.read_forum, threads }
	};
};

/** A forum thread, POSTS_PER_PAGE posts a page, oldest first; null when the group, its forum or the thread is not there. */
export const threadPage = async (groupId: number, threadId: number, viewerId: number | null, page: number) => {
	const group = await groupRow(groupId);
	if (!group || group.forum !== '1') return null;
	const role = await viewerRole(groupId, viewerId);
	const head = { id: group.id, name: group.name, badge: badgeOf(await badgeBase(), group.badge) };
	if (!canReadForum(group.read_forum, role)) return { group: head, readable: false as const, access: group.read_forum };

	const thread = (
		await sql<{ id: number; subject: string; locked: number; state: number; created: number; author: string | null }>`
			SELECT t.id, t.subject, t.locked, t.state, t.created_at AS created, u.username AS author FROM guilds_forums_threads t
			LEFT JOIN users u ON u.id = t.opener_id WHERE t.id = ${threadId} AND t.guild_id = ${groupId}`.execute(db())
	).rows[0];
	if (!thread || !isVisible(Number(thread.state))) return null;

	const total = Number((await sql<{ n: number }>`SELECT COUNT(*) AS n FROM guilds_forums_comments WHERE thread_id = ${threadId} AND state < 10`.execute(db())).rows[0]?.n ?? 0);
	const pages = Math.max(1, Math.ceil(total / POSTS_PER_PAGE));
	const safe = Math.min(clampPage(page), pages);
	const posts = await sql<{ id: number; message: string; created: number; username: string | null; look: string | null }>`
		SELECT c.id, c.message, c.created_at AS created, u.username, u.look FROM guilds_forums_comments c LEFT JOIN users u ON u.id = c.user_id
		WHERE c.thread_id = ${threadId} AND c.state < 10 ORDER BY c.id LIMIT ${POSTS_PER_PAGE} OFFSET ${(safe - 1) * POSTS_PER_PAGE}`.execute(db());
	return {
		group: head,
		readable: true as const,
		thread: { id: thread.id, subject: thread.subject, locked: Number(thread.locked) === 1, created: iso(thread.created), author: thread.author },
		posts: posts.rows.map((p) => ({ id: p.id, message: p.message, created: iso(p.created), author: p.username ? { username: p.username, look: p.look ?? '' } : null })),
		page: safe,
		pages
	};
};
