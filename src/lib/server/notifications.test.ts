import { describe, expect, it, vi } from 'vitest';

vi.mock('./database', () => ({ db: () => ({}) }));

const { buildFeed, excerptOf, PAGE_SIZE, parseMuted } = await import('./notifications');
type Item = Parameters<typeof buildFeed>[0][number];

const item = (key: string, kind: Item['kind'], at: string | null): Item => ({ key, kind, actor: 'someone', subject: null, excerpt: null, amount: null, currency: null, href: '/', at });

describe('the notification feed', () => {
	it('puts the newest first and friend requests (no date) last', () => {
		const feed = buildFeed([item('friends:1', 'friends', null), item('home:1', 'home', '2026-01-01T10:00:00.000Z'), item('support:1', 'support', '2026-02-01T10:00:00.000Z')], new Set(), new Set(), 1);
		expect(feed.items.map((i) => i.key)).toEqual(['support:1', 'home:1', 'friends:1']);
	});

	it('leaves out muted kinds, from the list and from the unread count', () => {
		const feed = buildFeed([item('home:1', 'home', '2026-01-01T10:00:00.000Z'), item('gifts:1', 'gifts', '2026-01-02T10:00:00.000Z')], new Set(), new Set(['gifts'] as const), 1);
		expect(feed.items.map((i) => i.key)).toEqual(['home:1']);
		expect(feed.unread).toBe(1);
	});

	it('marks what was read and counts the rest', () => {
		const feed = buildFeed([item('home:1', 'home', '2026-01-01T10:00:00.000Z'), item('home:2', 'home', '2026-01-02T10:00:00.000Z')], new Set(['home:1']), new Set(), 1);
		expect(feed.items.find((i) => i.key === 'home:1')?.read).toBe(true);
		expect(feed.unread).toBe(1);
	});

	it('pages, keeping an asked page inside the range', () => {
		const many = Array.from({ length: PAGE_SIZE + 5 }, (_, n) => item(`home:${n}`, 'home', new Date(Date.UTC(2026, 0, 1, 0, n)).toISOString()));
		expect(buildFeed(many, new Set(), new Set(), 2)).toMatchObject({ page: 2, pages: 2 });
		expect(buildFeed(many, new Set(), new Set(), 99).items).toHaveLength(5);
		expect(buildFeed(many, new Set(), new Set(), Number.NaN).page).toBe(1);
	});
});

describe('stored choices and quotes', () => {
	it('reads the muted kinds and drops unknown names', () => {
		expect([...parseMuted('home,nonsense,gifts')]).toEqual(['home', 'gifts']);
		expect(parseMuted('').size).toBe(0);
		expect(parseMuted(null).size).toBe(0);
	});

	it('quotes a home page message as short plain text', () => {
		expect(excerptOf('<b>Hi</b>   there')).toBe('Hi there');
		expect(excerptOf('x'.repeat(120))).toHaveLength(80);
	});
});
