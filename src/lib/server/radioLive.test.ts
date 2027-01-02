import { beforeEach, describe, expect, it, vi } from 'vitest';
import { askedDatabase, type Answer } from './askedDatabase';
import type { SessionUser } from './auth/types';

/** Who is on the air, as the database has it. */
const state = vi.hoisted(() => ({ live: [] as object[], shows: [] as object[], liked: false, added: false }));

const database = askedDatabase((query): Answer | undefined => {
	if (query.sql.includes('GET_LOCK')) return [{ ok: 1 }];
	if (query.sql.includes('FROM octane_cms_radio_shows')) return state.shows as Record<string, unknown>[];
	if (query.sql.startsWith('SELECT id FROM octane_cms_radio_stations')) return [{ id: 2 }];
	if (query.sql.startsWith('SELECT b.id, b.title')) return state.live as Record<string, unknown>[];
	if (query.sql.startsWith('SELECT 1 FROM octane_cms_radio_likes')) return state.liked ? [{ 1: 1 }] : [];
	if (query.sql.startsWith('INSERT IGNORE INTO octane_cms_radio_broadcasts') && state.added) state.live = [broadcast];
	return [];
});

vi.mock('./database', () => ({ db: () => database.database }));
vi.mock('./settings', () => ({ settings: async () => new Map() }));

const { currentBroadcast, forgetRadio, forPlayer, goLive, pruneRadio } = await import('./radio');

const ann = { id: 7, username: 'Ann' } as SessionUser;
const broadcast = { id: 30, title: 'Party', dj: 'ann', user_id: 7, look: null, image: null, station_id: 2, started_at: new Date(), ends_at: new Date(Date.now() + 3_600_000), likes: 4 };
const asked = (start: string) => database.asked.filter(({ sql }) => sql.startsWith(start));

beforeEach(() => {
	database.asked.length = 0;
	Object.assign(state, { live: [], shows: [], liked: false, added: false });
	forgetRadio();
});

describe('going live', () => {
	it('again keeps what the listeners asked and is not answered', async () => {
		state.live = [broadcast];
		expect(await goLive(ann, { title: 'Longer', stationId: 2, minutes: 60 }, false)).toBe('live');
		const [moved] = asked('UPDATE octane_cms_radio_requests');
		expect(moved?.parameters).toEqual([30]);
		expect(moved.sql).toContain("status = 'new'");
	});

	it('leaves the requests of another DJ with their broadcast', async () => {
		state.live = [{ ...broadcast, user_id: 8, dj: 'bob' }];
		await goLive(ann, { title: 'Mine now', stationId: 2, minutes: 60 }, true);
		expect(asked('UPDATE octane_cms_radio_requests')).toEqual([]);
	});

	it('is not kept off by a broadcast on a station that is off', async () => {
		await goLive(ann, { title: 'Party', stationId: 2, minutes: 60 }, false);
		const others = database.asked.find(({ sql }) => sql.includes('<=>'));
		expect(others?.sql).toMatch(/INNER JOIN octane_cms_radio_stations st ON st\.id = b\.station_id AND st\.enabled = 1/);
	});
});

describe('a show that goes live by itself', () => {
	const show = { id: 5, title: 'Party', description: null, dj: null, look: null, station_id: 2, image: null, starts_at: new Date(Date.now() - 60_000), minutes: 60, repeats: 'once', automatic: 1 };

	it('goes on when staff made it longer, and stays off when it was ended', async () => {
		state.shows = [show];
		expect(await currentBroadcast()).toBeNull();
		expect(asked('INSERT IGNORE')[0].sql).toContain('ON DUPLICATE KEY UPDATE ends_at = IF(ended_at IS NULL, VALUES(ends_at), ends_at)');
		state.added = true;
		expect(await currentBroadcast()).toMatchObject({ id: 30 });
	});

	it('is still found after another one was ended early', async () => {
		state.shows = [show, { ...show, id: 6 }];
		await currentBroadcast();
		expect(asked('INSERT IGNORE')).toHaveLength(2);
	});
});

describe('the hearts', () => {
	const now = { live: { ...broadcast, stationId: 2, startedAt: '', endsAt: '' }, next: null, stations: [] };

	it('tell the player whether they gave one, and that their own show takes none', async () => {
		expect((await forPlayer(now, { ...ann, id: 9, username: 'Cas' })).live).toMatchObject({ liked: false, own: false });
		state.liked = true;
		expect((await forPlayer(now, { ...ann, id: 9, username: 'Cas' })).live).toMatchObject({ liked: true, own: false });
		expect((await forPlayer(now, ann)).live?.own).toBe(true);
		expect(now.live).not.toHaveProperty('liked');
	});

	it('of long ago are removed, as the requests are', async () => {
		await pruneRadio();
		expect(database.asked.map(({ sql }) => sql.match(/^DELETE \w FROM (\w+)/)?.[1])).toEqual(['octane_cms_radio_requests', 'octane_cms_radio_likes']);
	});
});
