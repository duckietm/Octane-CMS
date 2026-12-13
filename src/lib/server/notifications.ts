import { sql } from 'kysely';
import { db } from './database';
import { forget, memo } from './memo';

/**
 * A player's notifications (the bell in the top bar, and /user/notifications).
 *
 * Nothing is written when something happens: a notification is a thing that already exists, seen from the player's
 * side. Staff answers on their help tickets, messages others left on their home page, friend requests waiting for
 * them and currency other players sent them. Only what they have read (by each item's stable key) and the kinds they
 * switched off are kept. Each source is capped: this is a live inbox, not an archive, and a source that fails is left
 * out instead of emptying the inbox.
 */

export const NOTIFICATION_KINDS = ['support', 'home', 'friends', 'gifts'] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export interface NotificationItem {
	/** Stable and unique: what "read" is kept against. */
	key: string;
	kind: NotificationKind;
	/** Who did it. */
	actor: string | null;
	/** The ticket it is about. */
	subject: string | null;
	/** A short quote (a home page message). */
	excerpt: string | null;
	/** Currency sent (gifts). */
	amount: number | null;
	currency: string | null;
	href: string;
	/** ISO time; friend requests have none. */
	at: string | null;
}

export const PAGE_SIZE = 20;
const PER_SOURCE = 50;

/** Newest first; undated items (friend requests) after the dated ones. */
const byRecency = (a: NotificationItem, b: NotificationItem) => (b.at ?? '').localeCompare(a.at ?? '') || a.key.localeCompare(b.key);

/** The kinds a player wants, newest first, marked read or not, one page of them. */
export const buildFeed = (items: NotificationItem[], read: ReadonlySet<string>, muted: ReadonlySet<NotificationKind>, requestedPage: number) => {
	const wanted = items
		.filter((item) => !muted.has(item.kind))
		.sort(byRecency)
		.map((item) => ({ ...item, read: read.has(item.key) }));
	const pages = Math.max(1, Math.ceil(wanted.length / PAGE_SIZE));
	const page = Number.isSafeInteger(requestedPage) ? Math.max(1, Math.min(pages, requestedPage)) : 1;
	return { items: wanted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), page, pages, unread: wanted.filter((item) => !item.read).length };
};

/** The muted kinds as stored ("home,gifts"), unknown names dropped. */
export const parseMuted = (stored: string | null | undefined): Set<NotificationKind> =>
	new Set((stored ?? '').split(',').filter((kind): kind is NotificationKind => (NOTIFICATION_KINDS as readonly string[]).includes(kind)));

/** A home page message as a short line of text: tags dropped, long ones cut. */
export const excerptOf = (content: string): string => {
	const text = content
		.replace(/<[^>]*>/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	return text.length > 80 ? `${text.slice(0, 79)}…` : text;
};

const iso = (at: Date | null) => (at ? at.toISOString() : null);
const home = (username: string) => `/home/${encodeURIComponent(username)}`;

const supportAnswers = async (userId: number): Promise<NotificationItem[]> => {
	const rows = await db()
		.selectFrom('website_help_center_ticket_replies as r')
		.innerJoin('website_help_center_tickets as t', 't.id', 'r.ticket_id')
		.leftJoin('users as u', 'u.id', 'r.user_id')
		.select(['r.id', 'r.ticket_id', 't.title', 'u.username', 'r.created_at'])
		.where('t.user_id', '=', userId)
		.where('r.user_id', '<>', userId)
		.orderBy('r.id', 'desc')
		.limit(PER_SOURCE)
		.execute();
	return rows.map((row) => ({
		key: `support:${row.id}`,
		kind: 'support',
		actor: row.username ?? null,
		subject: row.title,
		excerpt: null,
		amount: null,
		currency: null,
		href: `/help-center/tickets/${row.ticket_id}`,
		at: iso(row.created_at)
	}));
};

const homeMessages = async (member: Member): Promise<NotificationItem[]> => {
	const rows = await db()
		.selectFrom('user_home_messages as m')
		.leftJoin('users as u', 'u.id', 'm.user_id')
		.select(['m.id', 'm.content', 'u.username', 'm.created_at'])
		.where('m.recipient_user_id', '=', member.id)
		.where('m.user_id', '<>', member.id)
		.orderBy('m.id', 'desc')
		.limit(PER_SOURCE)
		.execute();
	return rows.map((row) => ({
		key: `home:${row.id}`,
		kind: 'home',
		actor: row.username ?? null,
		subject: null,
		excerpt: excerptOf(row.content),
		amount: null,
		currency: null,
		href: home(member.username),
		at: iso(row.created_at)
	}));
};

const friendRequests = async (userId: number): Promise<NotificationItem[]> => {
	const rows = await db()
		.selectFrom('messenger_friendrequests as f')
		.innerJoin('users as u', 'u.id', 'f.user_from_id')
		.select(['f.id', 'u.username'])
		.where('f.user_to_id', '=', userId)
		.orderBy('f.id', 'desc')
		.limit(PER_SOURCE)
		.execute();
	// An answered request is deleted by the emulator, so it leaves the inbox by itself.
	return rows.map((row) => ({ key: `friends:${row.id}`, kind: 'friends', actor: row.username, subject: null, excerpt: null, amount: null, currency: null, href: home(row.username), at: null }));
};

const gifts = async (userId: number): Promise<NotificationItem[]> => {
	const rows = await db()
		.selectFrom('website_player_payments')
		.select(['id', 'sender_username', 'amount', 'currency', 'created_at'])
		.where('recipient_id', '=', userId)
		.where('status', '=', 'completed')
		.orderBy('id', 'desc')
		.limit(PER_SOURCE)
		.execute();
	return rows.map((row) => ({
		key: `gifts:${row.id}`,
		kind: 'gifts',
		actor: row.sender_username,
		subject: null,
		excerpt: null,
		amount: Number(row.amount),
		currency: row.currency,
		href: home(row.sender_username),
		at: iso(row.created_at)
	}));
};

interface Member {
	id: number;
	username: string;
}

/** Everything for one player, from every source that answered. */
export const notificationItems = async (member: Member): Promise<NotificationItem[]> => {
	const results = await Promise.allSettled([supportAnswers(member.id), homeMessages(member), friendRequests(member.id), gifts(member.id)]);
	return results.flatMap((result) => (result.status === 'fulfilled' ? result.value : []));
};

const readKeys = async (userId: number, keys: string[]): Promise<Set<string>> => {
	if (keys.length === 0) return new Set();
	const rows = await db().selectFrom('octane_cms_notification_reads').select('item_key').where('user_id', '=', userId).where('item_key', 'in', keys).execute();
	return new Set(rows.map((row) => row.item_key));
};

export const mutedKinds = async (userId: number): Promise<Set<NotificationKind>> =>
	parseMuted((await db().selectFrom('octane_cms_notification_settings').select('muted').where('user_id', '=', userId).executeTakeFirst())?.muted);

export const notificationFeed = async (member: Member, page: number) => {
	const [items, muted] = await Promise.all([notificationItems(member), mutedKinds(member.id)]);
	const read = await readKeys(
		member.id,
		items.map((item) => item.key)
	);
	return { ...buildFeed(items, read, muted, page), muted: [...muted] };
};

const unreadKey = (userId: number) => `notifications-unread:${userId}:`;

/** For the bell on every page: kept half a minute per player, and dropped as soon as they read or change something. */
export const unreadCount = (member: Member): Promise<number> => memo(unreadKey(member.id), 30_000, async () => (await notificationFeed(member, 1)).unread);

const markRead = async (userId: number, keys: string[]) => {
	if (keys.length === 0) return;
	await db()
		.insertInto('octane_cms_notification_reads')
		.values(keys.map((item_key) => ({ user_id: userId, item_key })))
		.onDuplicateKeyUpdate({ read_at: sql`read_at` })
		.execute();
};

/**
 * Marks one notification read and says where it leads, or null when it is not one of this player's: the key is
 * checked against their own sources, never trusted from the form.
 */
export const openNotification = async (member: Member, key: string): Promise<string | null> => {
	const item = (await notificationItems(member)).find((candidate) => candidate.key === key);
	if (!item) return null;
	await markRead(member.id, [item.key]);
	forget(unreadKey(member.id));
	return item.href;
};

/** Marks everything in the inbox read, and forgets reads of items that have left it (the table does not grow forever). */
export const readAllNotifications = async (member: Member): Promise<void> => {
	const keys = (await notificationItems(member)).map((item) => item.key);
	await markRead(member.id, keys);
	let stale = db().deleteFrom('octane_cms_notification_reads').where('user_id', '=', member.id);
	if (keys.length > 0) stale = stale.where('item_key', 'not in', keys);
	await stale.execute();
	forget(unreadKey(member.id));
};

export const saveMutedKinds = async (userId: number, muted: Iterable<NotificationKind>): Promise<void> => {
	const value = NOTIFICATION_KINDS.filter((kind) => new Set(muted).has(kind)).join(',');
	await db().insertInto('octane_cms_notification_settings').values({ user_id: userId, muted: value }).onDuplicateKeyUpdate({ muted: value }).execute();
	forget(unreadKey(userId));
};
