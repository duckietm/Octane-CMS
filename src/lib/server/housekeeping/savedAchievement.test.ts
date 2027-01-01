import { beforeEach, describe, expect, it, vi } from 'vitest';
import { askedDatabase, type Answer } from '../askedDatabase';

/** What the editor writes of an achievement, whose state the emulator takes from its last level. */
const table = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[], removed: 0 }));

const hotel = askedDatabase((query): Answer | undefined => {
	if (query.sql.includes('for update')) return table.rows;
	if (query.sql.startsWith('delete')) return table.removed;
	return undefined;
});

vi.mock('../database', () => ({ db: () => hotel.database, now: () => 1000 }));

const { ACHIEVEMENT_CATEGORIES, categoriesFor, saveAchievement } = await import('./hotelContent');

const worth = { category: 'games', reward_amount: 10, reward_type: 0, points: 5 };
const level = (number: number, state: number) => ({ id: number, name: 'Snow', level: number, ...worth, progress_needed: number, state, display_method: 2, subcategory: 'winter' });
const wanted = (number: number) => ({ level: number, reward_amount: 10, reward_type: 0, points: 5, progress_needed: number });
const written = (verb: string) => hotel.asked.filter((query) => query.sql.startsWith(verb));

beforeEach(() => {
	hotel.asked.length = 0;
	Object.assign(table, { rows: [], removed: 0 });
});

describe('an achievement that is saved', () => {
	it('stays archived when it gets another level', async () => {
		table.rows = [level(1, 1), level(2, 2)];
		expect(await saveAchievement('snow', 'games', [wanted(1), wanted(2), wanted(3)])).toEqual({ added: 1, removed: 0, changed: 0 });
		const [added] = written('insert');
		expect(added.sql).toContain('`state`, `display_method`, `subcategory`');
		expect(added.parameters).toEqual(['Snow', 3, 'games', 10, 0, 5, 3, 2, 2, 'winter']);
		expect(written('update')).toEqual([]);
	});

	it('stays archived when it loses its last level', async () => {
		table.rows = [level(1, 1), level(2, 2)];
		table.removed = 1;
		await saveAchievement('Snow', 'games', [wanted(1)]);
		expect(written('update').map((query) => query.parameters)).toEqual([[2, 2, 'winter', 'Snow']]);
	});

	it('is written without what an older emulator has no columns for', async () => {
		table.rows = [{ id: 1, name: 'Snow', level: 1, ...worth, progress_needed: 1 }];
		table.removed = 1;
		await saveAchievement('Snow', 'games', [wanted(1), wanted(2)]);
		expect(written('insert')[0].sql).not.toContain('state');
		expect(written('update')).toEqual([]);
	});

	it('may stay in a category the editor does not offer otherwise', () => {
		expect(categoriesFor('invisible')).toEqual([...ACHIEVEMENT_CATEGORIES, 'invisible']);
		expect(ACHIEVEMENT_CATEGORIES).toContain('wired_games');
		expect(categoriesFor('games')).toEqual([...ACHIEVEMENT_CATEGORIES]);
		expect(categoriesFor(undefined)).not.toContain(undefined);
	});
});
