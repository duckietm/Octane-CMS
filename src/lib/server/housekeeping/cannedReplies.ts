import { sql } from 'kysely';
import { randomBytes } from 'node:crypto';
import type { CannedReply } from '#lib/housekeeping/cannedReplies.ts';
import { REPLY_MAX as APPEAL_REPLY_MAX } from '../banAppeals';
import { db } from '../database';

/**
 * Staff's canned replies, one list for help tickets and one for ban appeals (the answers differ). Each list is JSON in
 * one website_settings row: no table of its own, the row is made the first time staff save a reply, and the settings
 * page leaves it out (each list has a page of its own).
 */
export const CANNED_LISTS = {
	tickets: { key: 'staff_ticket_replies', textMax: 2000, audit: 'ticket.canned', comment: 'Canned replies for help tickets (edited in Help tickets > Canned replies)' },
	appeals: { key: 'staff_appeal_replies', textMax: APPEAL_REPLY_MAX, audit: 'ban.appeal.canned', comment: 'Canned replies for ban appeals (edited in Bans > Appeals > Canned replies)' }
} as const;

export type CannedList = keyof typeof CANNED_LISTS;

export const CANNED_REPLY_KEYS: readonly string[] = Object.values(CANNED_LISTS).map((list) => list.key);
export const REPLIES_MAX = 50;
export const TITLE_MAX = 60;

export class CannedReplyError extends Error {}

/** The stored list, without what is not a valid reply (a row edited by hand stays readable). */
export const readReplies = (raw: string | null | undefined): CannedReply[] => {
	let value: unknown;

	try {
		value = JSON.parse(raw ?? '[]');
	} catch {
		return [];
	}

	if (!Array.isArray(value)) return [];

	return value
		.filter((entry): entry is CannedReply => !!entry && typeof entry === 'object' && typeof entry.id === 'string' && typeof entry.title === 'string' && typeof entry.text === 'string')
		.map(({ id, title, text }) => ({ id, title, text }))
		.slice(0, REPLIES_MAX);
};

export const checkReply = (list: CannedList, input: { title: string; text: string }): { title: string; text: string } => {
	const title = input.title.trim();
	const text = input.text.trim();
	const textMax = CANNED_LISTS[list].textMax;

	if (title.length < 2 || title.length > TITLE_MAX) throw new CannedReplyError(`The title must be between 2 and ${TITLE_MAX} characters.`);
	if (text.length < 10 || text.length > textMax) throw new CannedReplyError(`The text must be between 10 and ${textMax} characters.`);

	return { title, text };
};

export const cannedReplies = async (list: CannedList): Promise<CannedReply[]> =>
	readReplies((await db().selectFrom('website_settings').select('value').where('key', '=', CANNED_LISTS[list].key).executeTakeFirst().catch(() => undefined))?.value);

const save = async (list: CannedList, replies: CannedReply[]): Promise<void> => {
	const { key, comment } = CANNED_LISTS[list];
	const value = JSON.stringify(replies);
	await sql`INSERT INTO website_settings (\`key\`, \`value\`, \`comment\`) VALUES (${key}, ${value}, ${comment})
		ON DUPLICATE KEY UPDATE \`value\` = VALUES(\`value\`)`.execute(db());
};

export const addReply = async (list: CannedList, input: { title: string; text: string }): Promise<CannedReply> => {
	const replies = await cannedReplies(list);

	if (replies.length >= REPLIES_MAX) throw new CannedReplyError(`At most ${REPLIES_MAX} canned replies.`);

	const reply = { id: randomBytes(6).toString('hex'), ...checkReply(list, input) };
	await save(list, [...replies, reply]);

	return reply;
};

export const updateReply = async (list: CannedList, id: string, input: { title: string; text: string }): Promise<void> => {
	const replies = await cannedReplies(list);

	if (!replies.some((reply) => reply.id === id)) throw new CannedReplyError('This canned reply no longer exists.');

	const checked = checkReply(list, input);
	await save(list, replies.map((reply) => (reply.id === id ? { id, ...checked } : reply)));
};

export const removeReply = async (list: CannedList, id: string): Promise<boolean> => {
	const replies = await cannedReplies(list);
	const kept = replies.filter((reply) => reply.id !== id);

	if (kept.length === replies.length) return false;

	await save(list, kept);
	return true;
};

/** Move a reply one place up or down, so the most used ones come first. */
export const moveReply = async (list: CannedList, id: string, direction: -1 | 1): Promise<void> => {
	const replies = await cannedReplies(list);
	const from = replies.findIndex((reply) => reply.id === id);
	const to = from + direction;

	if (from < 0 || to < 0 || to >= replies.length) return;

	[replies[from], replies[to]] = [replies[to], replies[from]];
	await save(list, replies);
};
