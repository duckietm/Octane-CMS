import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { snowAchievements } from './snowAchievements';

describe('the achievements of a SnowStorm match', () => {
	it('count the win, the hits and the hits of a won match', () => {
		expect(snowAchievements(true, 7)).toEqual({ SnowStormWin_: 1, SnowStormHit_: 7, SnowStormThrow_: 7 });
		expect(snowAchievements(false, 4)).toEqual({ SnowStormWin_: 0, SnowStormHit_: 4, SnowStormThrow_: 0 });
	});

	it('have ten levels each in the SQL and a badge for every level', () => {
		const docs = new URL('../../../../docs/snowstorm-achievements/', import.meta.url);
		const rows = readFileSync(new URL('achievements.sql', docs), 'utf8');
		for (const name of Object.keys(snowAchievements(true, 1))) {
			expect(rows.split(`SELECT '${name}'`)).toHaveLength(11);
			for (let level = 1; level <= 10; level++) expect(readFileSync(new URL(`badges/ACH_${name}${level}.gif`, docs)).subarray(0, 3).toString()).toBe('GIF');
		}
	});
});
