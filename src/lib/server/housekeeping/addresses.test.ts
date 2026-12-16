import { describe, expect, it } from 'vitest';
import { readAddressView, visibleBelow } from './addresses';

describe('multi-accounts', () => {
	it('reads the view from the address bar', () => {
		expect(readAddressView(new URLSearchParams(''))).toEqual({ kind: 'ip', search: '', at: null, page: 1 });
		expect(readAddressView(new URLSearchParams('kind=machine&q= 10.0. &at=abc&page=3'))).toEqual({ kind: 'machine', search: '10.0.', at: 'abc', page: 3 });
		expect(readAddressView(new URLSearchParams('kind=other&page=-4&at=%20')).kind).toBe('ip');
		expect(readAddressView(new URLSearchParams('page=-4')).page).toBe(1);
		expect(readAddressView(new URLSearchParams(`q=${'x'.repeat(100)}`)).search).toHaveLength(64);
	});

	it('shows only accounts below the staff member, everyone to the owner', () => {
		expect(visibleBelow(6, false)).toBe(6);
		expect(visibleBelow(7, true)).toBe(Number.MAX_SAFE_INTEGER);
	});
});
