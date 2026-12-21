import { db, now } from '../database';

export const NOTE_MAX = 1000;

export class StaffNoteError extends Error {}

/**
 * Notes are about players one moderates: a player below one's own rank. Nobody reads the notes on their own page or
 * on a peer's or a higher rank's page, so staff cannot read what was written about them.
 */
export const mayUseNotes = (actor: { id: number; rank: number }, target: { id: number; rank: number }) => target.id !== actor.id && target.rank < actor.rank;

/** Its author removes a note, or anyone above the author's rank (a lower rank cannot wipe what a higher one wrote); a deleted author's note, anyone who reads it. */
export const mayRemoveNote = (actor: { id: number; rank: number }, note: { authorId: number; authorRank: number | null }) =>
	note.authorId === actor.id || (note.authorRank ?? 0) < actor.rank;

/** The notes on a player: pinned first, then newest first. */
export const notesOf = async (userId: number) =>
	(
		await db()
			.selectFrom('octane_cms_staff_notes as n')
			.leftJoin('users as a', 'a.id', 'n.author_id')
			.select(['n.id', 'n.body', 'n.pinned', 'n.created_at', 'n.author_id', 'a.username as author', 'a.rank as author_rank'])
			.where('n.user_id', '=', userId)
			.orderBy('n.pinned', 'desc')
			.orderBy('n.id', 'desc')
			.limit(100)
			.execute()
	).map((row) => ({ id: row.id, body: row.body, pinned: Number(row.pinned) === 1, createdAt: row.created_at, authorId: row.author_id, author: row.author, authorRank: row.author_rank }));

export const addNote = async (actor: { id: number }, userId: number, text: string) => {
	const body = text.trim();

	if (body.length === 0 || body.length > NOTE_MAX) throw new StaffNoteError('Write a note of up to 1000 characters.');

	const result = await db().insertInto('octane_cms_staff_notes').values({ user_id: userId, author_id: actor.id, body, created_at: now() }).executeTakeFirst();

	return Number(result.insertId);
};

const noteOn = (userId: number, noteId: number) =>
	db()
		.selectFrom('octane_cms_staff_notes as n')
		.leftJoin('users as a', 'a.id', 'n.author_id')
		.select(['n.id', 'n.author_id', 'n.pinned', 'n.body', 'a.rank as author_rank'])
		.where('n.id', '=', noteId)
		.where('n.user_id', '=', userId)
		.executeTakeFirst();

export const removeNote = async (actor: { id: number; rank: number }, userId: number, noteId: number) => {
	const note = await noteOn(userId, noteId);

	if (!note) throw new StaffNoteError('This note does not exist.');
	if (!mayRemoveNote(actor, { authorId: note.author_id, authorRank: note.author_rank })) throw new StaffNoteError('Only its author or a higher rank can remove this note.');

	await db().deleteFrom('octane_cms_staff_notes').where('id', '=', noteId).execute();

	return { author_id: note.author_id, body: note.body };
};

export const pinNote = async (userId: number, noteId: number, pinned: boolean) => {
	const note = await noteOn(userId, noteId);

	if (!note) throw new StaffNoteError('This note does not exist.');

	await db().updateTable('octane_cms_staff_notes').set({ pinned: pinned ? 1 : 0 }).where('id', '=', noteId).execute();
};
