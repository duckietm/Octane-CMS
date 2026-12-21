import { describe, expect, it } from 'vitest';
import { missionCountsSomethingElse, readForm, resource, RESOURCES } from './resources';

const form = (values: Record<string, string>) => {
	const data = new FormData();
	for (const [key, value] of Object.entries(values)) data.append(key, value);
	return data;
};

describe('housekeeping resources', () => {
	it('have unique keys and only known field types', () => {
		const keys = RESOURCES.map((item) => `${item.section}/${item.key}`);
		expect(new Set(keys).size).toBe(keys.length);
		expect(resource('teams', 'security')).toBeNull();
		expect(resource('teams', 'community')?.table).toBe('website_teams');
	});

	it('starts a mission over for the players when it is changed to count something else', () => {
		const mission = { metric: 'site_visit', period: 'daily', target: 1, title: 'Open the battle pass' };
		expect(missionCountsSomethingElse(mission, { ...mission, metric: 'friends', target: 3 })).toBe(true);
		expect(missionCountsSomethingElse(mission, { ...mission, period: 'weekly' })).toBe(true);
		expect(missionCountsSomethingElse(mission, { ...mission, title: 'Log in', target: 1 })).toBe(false);
		expect(missionCountsSomethingElse(null, mission)).toBe(false);
		expect(resource('missions', 'battlepass')?.onUpdate).toBeTypeOf('function');
	});

	it('checks and converts the fields', async () => {
		const teams = resource('teams', 'community')!;
		const ok = await readForm(teams, form({ rank_name: 'Builders', staff_color: '#327fa8', badge: 'ADM', hidden_rank: 'on', staff_background: 'staff-bg.png' }));
		expect(ok).toEqual({ values: expect.objectContaining({ rank_name: 'Builders', hidden_rank: 1, badge: 'ADM' }) });

		const bad = await readForm(teams, form({ rank_name: '', staff_color: 'red', badge: '<script>', staff_background: '../../x' }));
		expect(Object.keys('errors' in bad ? bad.errors : {}).sort()).toEqual(['badge', 'rank_name', 'staff_background', 'staff_color']);
	});

	it('keeps a field the form does not know out of the values', async () => {
		const words = resource('wordfilter', 'security')!;
		const result = await readForm(words, form({ word: 'scam', id: '99', created_at: 'x' }));
		expect(result).toEqual({ values: { word: 'scam' } });
	});
});
