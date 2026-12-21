import { describe, expect, it } from 'vitest';
import { fillIn, insertReply } from '#lib/housekeeping/cannedReplies.ts';
import { CANNED_LISTS, checkReply, readReplies, REPLIES_MAX } from './cannedReplies';

describe('canned replies', () => {
	it('read only valid entries from the stored JSON', () => {
		expect(readReplies('not json')).toEqual([]);
		expect(readReplies('{"a":1}')).toEqual([]);
		expect(readReplies(JSON.stringify([{ id: 'a', title: 'Hi', text: 'Hello there', extra: 1 }, { id: 2 }, null]))).toEqual([{ id: 'a', title: 'Hi', text: 'Hello there' }]);
	});

	it('keep at most the limit', () => {
		const many = Array.from({ length: REPLIES_MAX + 5 }, (_, index) => ({ id: String(index), title: 'Title', text: 'Some text here' }));
		expect(readReplies(JSON.stringify(many))).toHaveLength(REPLIES_MAX);
	});

	it('refuse a title or text of the wrong length', () => {
		expect(() => checkReply('tickets', { title: 'x', text: 'long enough text' })).toThrow();
		expect(() => checkReply('tickets', { title: 'Title', text: 'short' })).toThrow();
		expect(checkReply('tickets', { title: '  Solved ', text: '  The problem is solved.  ' })).toEqual({ title: 'Solved', text: 'The problem is solved.' });
	});

	it('keep an appeal reply within what an appeal answer may hold', () => {
		const text = 'x'.repeat(CANNED_LISTS.appeals.textMax + 1);
		expect(() => checkReply('appeals', { title: 'Title', text })).toThrow();
		expect(checkReply('tickets', { title: 'Title', text }).text).toHaveLength(text.length);
	});

	it('put the player name in and add below what is written', () => {
		expect(fillIn('Hi {player}, done.', 'ecocarla')).toBe('Hi ecocarla, done.');
		expect(insertReply('  ', 'Reply')).toBe('Reply');
		expect(insertReply('Thanks.\n', 'Reply')).toBe('Thanks.\n\nReply');
	});
});
