import { describe, expect, it } from 'vitest';
import { DEFAULT_PERMISSIONS, DEFAULT_SETTINGS, MIGRATIONS } from './migrations';

describe('migrations', () => {
	it('are numbered 1, 2, 3, ... without gaps or repeats', () => {
		expect(MIGRATIONS.map((migration) => migration.id)).toEqual(MIGRATIONS.map((_, index) => index + 1));
	});

	it('have number 84 for the ranks, after which the emulator drops the old permissions table', () => {
		// polaris-rs/crates/server/src/upgrade/old_ranks.rs looks for this number.
		expect(MIGRATIONS.find((migration) => migration.id === 84)?.name).toBe('ranks from permission_ranks');
	});

	it('seed each setting and permission once', () => {
		const keys = DEFAULT_SETTINGS.map(([key]) => key);
		expect(new Set(keys).size).toBe(keys.length);
		expect(keys).toEqual(expect.arrayContaining(['hotel_name', 'rcon_ip', 'rcon_port', 'nitro_path', 'min_staff_rank']));
		expect(DEFAULT_PERMISSIONS.every(([, rank]) => /^\d+$/.test(rank))).toBe(true);
	});
});
