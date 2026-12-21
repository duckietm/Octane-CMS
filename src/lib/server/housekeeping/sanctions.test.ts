import { describe, expect, it } from 'vitest';
import { timeline, type Sanction } from './sanctions';

const kick = (at: number): Sanction => ({ kind: 'kick', at, by: 'staff' });

describe('the sanction timeline', () => {
	it('merges the parts newest first', () => {
		expect(timeline([[kick(10), kick(30)], [kick(20)]]).map((entry) => entry.at)).toEqual([30, 20, 10]);
	});

	it('shows a lift above the ban it ended when both have the same time', () => {
		const ban: Sanction = { kind: 'ban', at: 50, by: 'staff', type: 'account', reason: 'spam', until: 60, running: false };
		const lift: Sanction = { kind: 'lift', at: 50, by: 'staff' };
		expect(timeline([[ban], [lift]]).map((entry) => entry.kind)).toEqual(['lift', 'ban']);
	});

	it('keeps at most the limit', () => {
		expect(timeline([[kick(1), kick(2), kick(3)]], 2)).toHaveLength(2);
	});
});
