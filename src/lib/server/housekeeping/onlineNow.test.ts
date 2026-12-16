import { describe, expect, it } from 'vitest';
import { peakOf, readOnlineView } from './onlineNow';

describe('online now', () => {
	it('reads the view from the address bar', () => {
		expect(readOnlineView(new URLSearchParams(''))).toEqual({ show: 'all', search: '', page: 1 });
		expect(readOnlineView(new URLSearchParams('show=staff&q= bob &page=2'))).toEqual({ show: 'staff', search: 'bob', page: 2 });
		expect(readOnlineView(new URLSearchParams('show=x&page=abc'))).toEqual({ show: 'all', search: '', page: 1 });
	});

	it('finds the busiest moment, the first one on a tie', () => {
		expect(peakOf([])).toBeNull();
		expect(peakOf([{ at: 'a', value: 3 }, { at: 'b', value: 9 }, { at: 'c', value: 9 }, { at: 'd', value: 1 }])).toEqual({ at: 'b', value: 9 });
	});
});
