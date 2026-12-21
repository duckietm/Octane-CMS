import { sql } from 'kysely';
import { randomBytes } from 'node:crypto';
import type { CannedReply } from '#lib/housekeeping/cannedReplies.ts';
import { db } from '../database';

/**
 * Staff's canned replies for help tickets, kept as JSON in one website_settings row: they need no table of their own,
 * the row is made the first time staff save one, and the settings page leaves it out (it has a page of its own).
 */
export const CANNED_REPLIES_KEY = 'staff_ticket_replies';
export const REPLIES_MAX = 50;
export const TITLE_MAX = 60;
export const TEXT_MAX = 2000;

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

export const checkReply = (input: { title: string; text: string }): { title: string; text: string } => {
	const title = input.title.trim();
	const text = input.text.trim();

	if (title.length < 2 || title.length > TITLE_MAX) throw new CannedReplyError(`The title must be between 2 and ${TITLE_MAX} characters.`);
	if (text.length < 10 || text.length > TEXT_MAX) throw new CannedReplyError(`The text must be between 10 and ${TEXT_MAX} characters.`);

	return { title, text };
};

export const cannedReplies = async (): Promise<CannedReply[]> =>
	readReplies((await db().selectFrom('website_settings').select('value').where('key', '=', CANNED_REPLIES_KEY).executeTakeFirst().catch(() => undefined))?.value);

const save = async (replies: CannedReply[]): Promise<void> => {
	const value = JSON.stringify(replies);
	await sql`INSERT INTO website_settings (\`key\`, \`value\`, \`comment\`) VALUES (${CANNED_REPLIES_KEY}, ${value}, 'Canned replies for help tickets (edited in Help tickets > Canned replies)')
		ON DUPLICATE KEY UPDATE \`value\` = VALUES(\`value\`)`.execute(db());
};

export const addReply = async (input: { title: string; text: string }): Promise<CannedReply> => {
	const replies = await cannedReplies();

	if (replies.length >= REPLIES_MAX) throw new CannedReplyError(`At most ${REPLIES_MAX} canned replies.`);

	const reply = { id: randomBytes(6).toString('hex'), ...checkReply(input) };
	await save([...replies, reply]);

	return reply;
};

export const updateReply = async (id: string, input: { title: string; text: string }): Promise<void> => {
	const replies = await cannedReplies();

	if (!replies.some((reply) => reply.id === id)) throw new CannedReplyError('This canned reply no longer exists.');

	const checked = checkReply(input);
	await save(replies.map((reply) => (reply.id === id ? { id, ...checked } : reply)));
};

export const removeReply = async (id: string): Promise<boolean> => {
	const replies = await cannedReplies();
	const kept = replies.filter((reply) => reply.id !== id);

	if (kept.length === replies.length) return false;

	await save(kept);
	return true;
};

/** Move a reply one place up or down, so the most used ones come first. */
export const moveReply = async (id: string, direction: -1 | 1): Promise<void> => {
	const replies = await cannedReplies();
	const from = replies.findIndex((reply) => reply.id === id);
	const to = from + direction;

	if (from < 0 || to < 0 || to >= replies.length) return;

	[replies[from], replies[to]] = [replies[to], replies[from]];
	await save(replies);
};
