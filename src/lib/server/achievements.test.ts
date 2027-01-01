import { describe as group, expect, it, vi } from 'vitest';
import { askedDatabase } from './askedDatabase';

const rows = [
	{ name: 'WF_Race', category: 'wired_games', level: 1, points: 5, progress_needed: 1 },
	{ name: 'WF_Tag', category: 'wired_games', level: 1, points: 5, progress_needed: 1 },
	{ name: 'Login', category: 'identity', level: 1, points: 5, progress_needed: 1 }
];
const hotel = askedDatabase(({ sql }) => {
	if (sql.includes('DISTINCT name')) return sql.includes("category = 'wired_games'") ? [{ name: 'WF_Race' }, { name: 'WF_Tag' }] : [];
	return sql.includes('`users_achievements`') ? [{ achievement_name: 'WF_Tag', progress: 2 }] : rows;
});
vi.mock('./database', () => ({ db: () => hotel.database, now: () => 1000 }));
vi.mock('./settings', () => ({ settings: async () => new Map(), isTruthy: () => false }));
vi.mock('./drawnBadges', () => ({ readExternalTexts: async () => ({}) }));

const { describe, isShown, levelFor, playerAchievements, spacedName } = await import('./achievements');

const login = {
	name: 'Login',
	category: 'identity' as const,
	levels: [
		{ level: 1, needed: 1, points: 5 },
		{ level: 2, needed: 3, points: 10 },
		{ level: 3, needed: 10, points: 20 }
	]
};
const texts = new Map([
	['badge_name_ACH_Login2', 'Regular II'],
	['badge_name_ACH_Login1', 'Regular I'],
	['badge_desc_ACH_Login3', 'Log in %limit% days in a row.']
]);

group('achievements on the website', () => {
	it('finds the level as the emulator does: the highest one reached', () => {
		expect(levelFor(login.levels, 0)).toBe(0);
		expect(levelFor(login.levels, 1)).toBe(1);
		expect(levelFor(login.levels, 9)).toBe(2);
		expect(levelFor(login.levels, 500)).toBe(3);
	});

	it('shows the badge and name of the level reached, and the next level to go', () => {
		const entry = describe(login, 5, texts, '/badges/');
		expect(entry).toMatchObject({ title: 'Regular II', level: 2, maxLevel: 3, from: 3, next: 10, badge: '/badges/ACH_Login2.gif', points: 15, nextPoints: 20 });
		expect(entry.description).toBe('Log in 10 days in a row.');
	});

	it('shows level one (greyed out) before it is started, and no next level at the end', () => {
		expect(describe(login, 0, texts, '/b/')).toMatchObject({ level: 0, title: 'Regular I', badge: '/b/ACH_Login1.gif', from: 0, next: 1, points: 0 });
		expect(describe(login, 99, new Map(), '/b/')).toMatchObject({ level: 3, title: 'Login', next: null, points: 35, nextPoints: 0 });
	});

	it('leaves out an archived one, but for who reached a level of it', () => {
		const retired = new Set(['Login']);
		expect(isShown({ name: 'Login', level: 0 }, retired)).toBe(false);
		expect(isShown({ name: 'Login', level: 2 }, retired)).toBe(true);
		expect(isShown({ name: 'RoomEntry', level: 0 }, retired)).toBe(true);
	});

	it('lists one of a wired game only for who reached a level of it, with the games', async () => {
		expect((await playerAchievements(1)).map(({ name, category }) => [name, category])).toEqual([['Login', 'identity'], ['WF_Tag', 'games']]);
	});

	it('spaces a name the client has no text for', () => {
		expect(spacedName('FriendListSize')).toBe('Friend List Size');
		expect(spacedName('RoomEntry')).toBe('Room Entry');
		expect(spacedName('GuideAdvertisementReader')).toBe('Guide Advertisement Reader');
	});
});
