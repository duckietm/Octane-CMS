import { describe, expect, it } from 'vitest';
import { canReadForum, isVisible, joinRule, roleOf } from './groupForum';

describe('group forums', () => {
	it('knows a member by their level, not someone who only asked or left', () => {
		expect([0, 1, 2, 3, 4, null].map(roleOf)).toEqual(['owner', 'admin', 'member', null, null, null]);
	});

	it('lets read by the group setting', () => {
		expect(canReadForum('EVERYONE', null)).toBe(true);
		expect(canReadForum('MEMBERS', null)).toBe(false);
		expect(canReadForum('MEMBERS', 'member')).toBe(true);
		expect(canReadForum('ADMINS', 'member')).toBe(false);
		expect(canReadForum('ADMINS', 'admin')).toBe(true);
		expect(canReadForum('ADMINS', 'owner')).toBe(true);
		expect(canReadForum('something else', 'member')).toBe(false);
	});

	it('hides what staff or group admins hid', () => {
		expect([0, 1, 10, 20].map(isVisible)).toEqual([true, true, false, false]);
	});

	it('reads how to join', () => {
		expect([0, 1, 2, 3, 4].map(joinRule)).toEqual(['open', 'request', 'closed', 'open', 'closed']);
	});
});
