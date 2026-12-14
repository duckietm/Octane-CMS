import { describe, expect, it, vi } from 'vitest';

vi.mock('./database', () => ({ db: () => ({}) }));
vi.mock('./settings', () => ({ settings: async () => new Map() }));

const { badgeUrl, canRead, isHidden, joinRule } = await import('./groups');

describe('groups', () => {
	it('lets a forum be read as the game does', () => {
		expect(canRead('EVERYONE', null)).toBe(true);
		expect(canRead('MEMBERS', null)).toBe(false);
		expect(canRead('MEMBERS', 'member')).toBe(true);
		expect(canRead('ADMINS', 'member')).toBe(false);
		expect(canRead('ADMINS', 'admin')).toBe(true);
		expect(canRead('ADMINS', 'owner')).toBe(true);
	});

	it('hides what staff or a group admin hid', () => {
		expect(isHidden(0)).toBe(false);
		expect(isHidden(1)).toBe(false);
		expect(isHidden(10)).toBe(true);
		expect(isHidden(20)).toBe(true);
	});

	it('reads who may join', () => {
		expect(joinRule(0)).toBe('open');
		expect(joinRule(1)).toBe('exclusive');
		expect(joinRule(2)).toBe('closed');
		expect(joinRule(3)).toBe('exclusive');
		expect(joinRule(4)).toBe('closed');
	});

	it('draws a badge only from a plain code and a safe address', () => {
		expect(badgeUrl('', 'b0503Xs09114s05013')).toBe('https://www.habbo.com/habbo-imaging/badge/b0503Xs09114s05013.gif');
		expect(badgeUrl('/imager/badge/{code}.png', 'b05')).toBe('/imager/badge/b05.png');
		expect(badgeUrl('javascript:alert(1)//{code}', 'b05')).toBe('https://www.habbo.com/habbo-imaging/badge/b05.gif');
		expect(badgeUrl('https://cdn.example/{code}.gif', 'b05"><script>')).toBeNull();
		expect(badgeUrl('', '')).toBeNull();
	});
});
