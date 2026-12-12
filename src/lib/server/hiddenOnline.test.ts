import { describe, expect, it } from 'vitest';
import { setHiddenOnline, shownOnline } from '#lib/server/hiddenOnline.ts';

describe('shownOnline', () => {
	it('shows players in the hotel as online unless they hide it', () => {
		setHiddenOnline([7, 'Shy']);
		expect(shownOnline('Frank', '1')).toBe(true);
		expect(shownOnline('Frank', '0')).toBe(false);
		expect(shownOnline('shy', '1')).toBe(false);
		expect(shownOnline('SHY', '1')).toBe(false);
		expect(shownOnline(7, '1')).toBe(false);
		expect(shownOnline(8, '1')).toBe(true);
		expect(shownOnline(null, '1')).toBe(true);
	});
});
