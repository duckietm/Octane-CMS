import { describe, expect, it } from 'vitest';
import { isStaffReply } from './tickets';

describe('ticket replies', () => {
	it('marks a reply as staff by what its writer was when they wrote it', () => {
		// A staff member answering a ticket of their own.
		expect(isStaffReply(1, 1, 1)).toBe(true);
		// A player answering their own ticket, even if promoted later.
		expect(isStaffReply(0, 1, 1)).toBe(false);
		// A staff member answering a player's ticket.
		expect(isStaffReply(1, 2, 1)).toBe(true);
	});

	it('keeps the old rule for replies from before it was stored', () => {
		expect(isStaffReply(null, 2, 1)).toBe(true);
		expect(isStaffReply(null, 1, 1)).toBe(false);
	});
});
