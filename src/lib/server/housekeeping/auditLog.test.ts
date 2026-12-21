import { describe, expect, it } from 'vitest';
import { targetLink } from '#lib/housekeeping/auditLinks.ts';
import { readFilter } from './auditLog';

describe('the housekeeping log filter', () => {
	it('reads what looks right and leaves out the rest', () => {
		const filter = readFilter(new URLSearchParams('who= Simo &action=ban.*&target=5&from=2026-12-01&to=yesterday'));
		expect(filter).toEqual({ who: 'Simo', action: 'ban.*', target: '5', from: '2026-12-01', to: '' });
		expect(readFilter(new URLSearchParams("action=ban' OR 1=1")).action).toBe('');
		expect(Object.values(readFilter(new URLSearchParams('page=2'))).every((value) => value === '')).toBe(true);
	});
});

describe('the log entry links', () => {
	it('lead to the page of what changed', () => {
		expect(targetLink('user.ban', '5')).toBe('/housekeeping/users/5');
		expect(targetLink('ticket.reply', '12')).toBe('/housekeeping/tickets/12');
		expect(targetLink('room.settings', '3')).toBe('/housekeeping/rooms/3');
	});

	it('are left out when the target is not an id or is gone', () => {
		expect(targetLink('ticket.canned.add', 'a1b2c3')).toBeNull();
		expect(targetLink('room.delete', '3')).toBeNull();
		expect(targetLink('setting.update', null)).toBeNull();
		expect(targetLink('ticket.canned.remove', '123')).toBeNull();
	});
});
