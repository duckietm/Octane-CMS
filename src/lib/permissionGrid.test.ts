import { describe, expect, it } from 'vitest';
import { allowedRanks, changedPermissions, holds, sectionsOpen, startRank } from './permissionGrid';

const SECTIONS = [
	{ section: 'dashboard', permission: null },
	{ section: 'bans', permission: 'housekeeping_bans' },
	{ section: 'settings', permission: 'housekeeping_settings' }
];

describe('permissions grid', () => {
	it('reads a threshold, nobody holding one without a rank number', () => {
		expect(startRank('5')).toBe(5);
		expect(startRank(' 7 ')).toBe(7);
		expect(startRank('')).toBeNull();
		expect(startRank(null)).toBeNull();
		expect(startRank('x')).toBeNull();
		expect(holds('5', 5)).toBe(true);
		expect(holds('5', 4)).toBe(false);
		expect(holds('', 99)).toBe(false);
	});

	it('opens sections only with housekeeping_access, by each section permission', () => {
		const thresholds = { housekeeping_access: '4', housekeeping_bans: '5', housekeeping_settings: '7' };
		expect(sectionsOpen(thresholds, SECTIONS, 3)).toEqual([]);
		expect(sectionsOpen(thresholds, SECTIONS, 4)).toEqual(['dashboard']);
		expect(sectionsOpen(thresholds, SECTIONS, 6)).toEqual(['dashboard', 'bans']);
		expect(sectionsOpen(thresholds, SECTIONS, 7)).toEqual(['dashboard', 'bans', 'settings']);
		expect(sectionsOpen({ ...thresholds, housekeeping_access: null }, SECTIONS, 7)).toEqual([]);
	});

	it('lists what changed', () => {
		expect(changedPermissions({ a: '5', b: '6', c: null }, { a: '5', b: '7', c: '' })).toEqual(['b']);
		expect(changedPermissions({ a: '5' }, { a: '4', z: '3' })).toEqual(['a', 'z']);
	});

	it('offers only the ranks the save accepts', () => {
		const ranks = [1, 2, 3, 4, 5, 6, 7];
		const manager = { rank: 6, owner: false, minStaff: 4 };
		expect(allowedRanks('housekeeping_bans', '5', ranks, manager)).toEqual([4, 5, 6]);
		expect(allowedRanks('housekeeping_bans', '3', ranks, manager)).toEqual([3, 4, 5, 6]);
		expect(allowedRanks('generate_logo', '5', ranks, manager)).toEqual([1, 2, 3, 4, 5, 6]);
		expect(allowedRanks('housekeeping_settings', '7', ranks, manager)).toEqual([]);
		expect(allowedRanks('housekeeping_x', '', ranks, manager)).toEqual([]);
		expect(allowedRanks('housekeeping_bans', '5', ranks, { rank: 7, owner: true, minStaff: 4 })).toEqual(ranks);
	});
});
