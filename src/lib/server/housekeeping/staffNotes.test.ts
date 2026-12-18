import { describe, expect, it } from 'vitest';
import { mayRemoveNote, mayUseNotes } from './staffNotes';

const moderator = { id: 10, rank: 5 };

describe('staff notes', () => {
	it('are for players below one\'s own rank, never one\'s own page or a peer\'s', () => {
		expect(mayUseNotes(moderator, { id: 2, rank: 1 })).toBe(true);
		expect(mayUseNotes(moderator, { id: 11, rank: 5 })).toBe(false);
		expect(mayUseNotes(moderator, { id: 12, rank: 6 })).toBe(false);
		expect(mayUseNotes(moderator, moderator)).toBe(false);
	});

	it('are removed by their author or by a rank above the author', () => {
		expect(mayRemoveNote(moderator, { authorId: 10, authorRank: 5 })).toBe(true);
		expect(mayRemoveNote(moderator, { authorId: 3, authorRank: 4 })).toBe(true);
		expect(mayRemoveNote(moderator, { authorId: 11, authorRank: 5 })).toBe(false);
		expect(mayRemoveNote(moderator, { authorId: 12, authorRank: 7 })).toBe(false);
	});

	it('of a deleted author can be removed by anyone who reads them', () => {
		expect(mayRemoveNote(moderator, { authorId: 99, authorRank: null })).toBe(true);
	});
});
