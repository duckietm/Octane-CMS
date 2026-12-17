import { describe, expect, it } from 'vitest';
import { mayPromote } from './applications.ts';

const base = { actorId: 1, actorRank: 6, actorTop: false, userId: 2, userRank: 1, rankId: 4 };

describe('mayPromote', () => {
	it('lets a reviewer give a rank below their own to a player below them', () => {
		expect(mayPromote(base)).toBe(true);
	});

	it('refuses a rank equal to or above the reviewer, except the owner making a co-owner', () => {
		expect(mayPromote({ ...base, rankId: 6 })).toBe(false);
		expect(mayPromote({ ...base, rankId: 7 })).toBe(false);
		expect(mayPromote({ ...base, rankId: 6, actorTop: true })).toBe(true);
	});

	it('refuses a player at or above the reviewer, or oneself', () => {
		expect(mayPromote({ ...base, userRank: 6, rankId: 5 })).toBe(false);
		expect(mayPromote({ ...base, userId: 1 })).toBe(false);
	});

	it('refuses a rank the player already has or a lower one, and team applications', () => {
		expect(mayPromote({ ...base, userRank: 4 })).toBe(false);
		expect(mayPromote({ ...base, userRank: 5 })).toBe(false);
		expect(mayPromote({ ...base, rankId: null })).toBe(false);
		expect(mayPromote({ ...base, userRank: null })).toBe(false);
	});
});
