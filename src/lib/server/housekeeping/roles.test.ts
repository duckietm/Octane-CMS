import { describe, expect, it } from 'vitest';
import { checkRoleGrant, checkRolePermissions } from './roles';

const set = (...keys: string[]) => new Set(keys);

describe('website roles', () => {
	describe('changing a role\'s permissions', () => {
		const known = set('housekeeping_access', 'housekeeping_articles', 'housekeeping_bans', 'delete_article_comments');

		it('allows adding and removing permissions one has', () => {
			expect(checkRolePermissions(set('housekeeping_access'), set('housekeeping_articles'), set('housekeeping_access', 'housekeeping_articles'), known)).toBeNull();
		});

		it('refuses adding or removing a permission one lacks, and keeps the ones one does not touch', () => {
			expect(checkRolePermissions(set(), set('housekeeping_bans'), set('housekeeping_access'), known)).toBe('You can only add or remove permissions you have yourself.');
			expect(checkRolePermissions(set('housekeeping_bans'), set(), set('housekeeping_access'), known)).toBe('You can only add or remove permissions you have yourself.');
			expect(checkRolePermissions(set('housekeeping_bans'), set('housekeeping_bans', 'housekeeping_access'), set('housekeeping_access'), known)).toBeNull();
		});

		it('refuses unknown permissions', () => {
			expect(checkRolePermissions(set(), set('made_up'), set('made_up'), known)).toBe('This permission does not exist.');
		});
	});

	describe('giving a role to a player', () => {
		const base = { actorRank: 6, owner: false, actorHolds: set('housekeeping_access', 'housekeeping_articles', 'delete_article_comments'), targetRank: 4, self: false, rolePermissions: set('housekeeping_access', 'housekeeping_articles'), minStaff: 4 };

		it('allows a role whose permissions one has to a lower rank', () => {
			expect(checkRoleGrant(base)).toBeNull();
		});

		it('refuses oneself, an equal or higher rank, and a role with a permission one lacks', () => {
			expect(checkRoleGrant({ ...base, self: true })).toBe('You cannot change your own roles.');
			expect(checkRoleGrant({ ...base, targetRank: 6 })).toBe('You can only change players of a lower rank than your own.');
			expect(checkRoleGrant({ ...base, rolePermissions: set('housekeeping_bans') })).toBe('You can only give or take roles whose permissions you all have yourself.');
		});

		it('gives a housekeeping permission below the staff ranks only from the owner', () => {
			expect(checkRoleGrant({ ...base, targetRank: 1 })).toBe('Only the owner can give a housekeeping permission to ranks below the staff ranks.');
			expect(checkRoleGrant({ ...base, targetRank: 1, owner: true })).toBeNull();
			expect(checkRoleGrant({ ...base, targetRank: 1, rolePermissions: set('delete_article_comments') })).toBeNull();
		});
	});
});
