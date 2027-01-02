import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('#lib/server/env.ts', () => ({ env: { origin: 'https://hotel.test' } }));
vi.mock('#lib/server/settings.ts', () => ({ settings: async () => new Map() }));
vi.mock('#lib/server/site.ts', () => ({ site: async () => ({ badgesPath: '/badges/' }) }));
vi.mock('#lib/server/games/index.ts', async () => {
	const { LostMonkeyIslands } = await import('./lostMonkey');
	return { gamesOn: async () => true, lostMonkeyIslands: new LostMonkeyIslands({ load: async () => null, save: async () => undefined }) };
});

const { POST } = await import('../../../routes/api/games/lostmonkey/+server.ts');
const { LOSTMONKEY_REFUSALS } = await import('#lib/games/lostMonkey.ts');
const { cancelRestart, planRestart } = await import('../restart');

const post = async (body: unknown): Promise<{ status: number; body: any }> => {
	const request = new Request('https://hotel.test/api/games/lostmonkey', { method: 'POST', body: JSON.stringify(body), headers: { origin: 'https://hotel.test', 'content-type': 'application/json' } });
	const answer = await POST({ request, locals: { user: { id: 1, username: 'Ann' } } } as any);
	return { status: answer.status, body: await answer.json() };
};

describe('the Lost Monkey address when the website restarts soon', () => {
	beforeEach(cancelRestart);

	it('starts no game that would be lost, but the island stays open', async () => {
		expect((await post({ action: 'create', colour: 1, name: 'Bobo' })).status).toBe(200);
		planRestart(5);
		expect(await post({ action: 'play', game: 'junglejam' })).toEqual({ status: 409, body: { refused: 'restarting' } });
		expect(LOSTMONKEY_REFUSALS.restarting).toBeTruthy();
		expect((await post({ action: 'create', colour: 2, name: 'Bobo' })).status).toBe(200);
		expect((await post({ action: 'feed' })).status).toBe(200);
		cancelRestart();
		expect((await post({ action: 'play', game: 'junglejam' })).body.gameSeed).toBeTypeOf('number');
	});
});
