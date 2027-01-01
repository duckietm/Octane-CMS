import { expect, it, vi } from 'vitest';
import { askedDatabase, type Answer } from './askedDatabase';
import type * as Settings from './settings';

const row = (name: string, state: number) => ({ name, state, category: 'games', level: 1, points: 5, progress_needed: 1 });
const all = [row('Open', 1), row('Off', 0), row('Archived', 2), row('OffSeason', 3), row('ByWired', 4), row('ArchivedButReached', 2)];

const hotel = askedDatabase((query): Answer | undefined => {
	if (query.sql.includes('users_achievements')) return [{ achievement_name: 'ArchivedButReached', progress: 1 }];
	const where = / state (=|<>) (\d)/.exec(query.sql);
	return where ? all.filter((one) => (one.state === Number(where[2])) === (where[1] === '=')) : all;
});

vi.mock('./database', () => ({ db: () => hotel.database, now: () => 1000 }));
vi.mock('./drawnBadges', () => ({ readExternalTexts: async () => null }));
vi.mock('./settings', async (original) => ({ ...(await original<typeof Settings>()), settings: async () => new Map<string, string>() }));

const { playerAchievements } = await import('./achievements');

it('shows a player only what they can get further with, and what they have reached', async () => {
	const shown = await playerAchievements(7);
	expect(shown.map((one) => one.name)).toEqual(['ArchivedButReached', 'Open']);
});
