import { describe, expect, it, vi } from 'vitest';

vi.mock('../database', () => ({ db: () => ({}) }));
const { captionKey, readCategory, readList } = await import('./navigator');

const form = (fields: Record<string, string>) => {
	const data = new FormData();
	for (const [key, value] of Object.entries(fields)) data.set(key, value);
	return data;
};

describe('navigator forms', () => {
	it('makes a client key from a caption', () => {
		expect(captionKey('Chat & Discussion')).toBe('chat_discussion');
		expect(captionKey('Café Società')).toBe('cafe_societa');
		expect(captionKey('★★★')).toBe('category');
		expect(captionKey('x'.repeat(80))).toHaveLength(32);
	});

	it('reads a category, with its checkboxes', () => {
		expect(readCategory(form({ caption: ' Games ', min_rank: '1', max_users: '50', order: '3', can_trade: 'on' }))).toEqual({
			caption: 'Games',
			minRank: 1,
			maxUsers: 50,
			order: 3,
			canTrade: true,
			official: false,
			thumbnails: false
		});
	});

	it('refuses a category the emulator could not use', () => {
		expect(readCategory(form({ caption: '', min_rank: '1', max_users: '50', order: '1' }))).toMatch(/caption/);
		expect(readCategory(form({ caption: 'A', min_rank: '-1', max_users: '50', order: '1' }))).toMatch(/rank/);
		expect(readCategory(form({ caption: 'A', min_rank: '1', max_users: '0', order: '1' }))).toMatch(/players/);
		expect(readCategory(form({ caption: 'A', min_rank: '1', max_users: '50', order: '1.5' }))).toMatch(/order/);
	});

	it('reads a featured list', () => {
		expect(readList(form({ name: 'Staff picks', order: '2', visible: '1' }))).toEqual({ name: 'Staff picks', visible: true, order: 2 });
		expect(readList(form({ name: 'x'.repeat(33), order: '2' }))).toMatch(/32/);
	});
});
