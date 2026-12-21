import { describe, expect, it } from 'vitest';
import { visibleCounts } from './navCounts';

describe('the housekeeping menu counts', () => {
	it('only show sections the staff member may open', () => {
		expect(visibleCounts({ tickets: 3, reports: 2 }, ['tickets'])).toEqual({ tickets: 3 });
	});

	it('only show sections with something waiting', () => {
		expect(visibleCounts({ tickets: 0, applications: 4 }, ['tickets', 'applications'])).toEqual({ applications: 4 });
	});
});
