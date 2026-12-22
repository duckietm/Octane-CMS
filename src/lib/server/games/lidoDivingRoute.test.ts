import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('#lib/server/env.ts', () => ({ env: { origin: 'https://hotel.test' } }));
vi.mock('#lib/server/database.ts', () => ({ db: () => ({ selectFrom: () => ({ select: () => ({ where: () => ({ executeTakeFirst: async () => ({ look: 'hd-1' }) }) }) }) }) }));
vi.mock('#lib/server/games/index.ts', async () => {
	const { LidoPools } = await import('./lidoDiving');
	return { gamesOn: async () => true, lidoPools: new LidoPools() };
});

const { GET, POST } = await import('../../../routes/api/games/lidodiving/+server.ts');
const { resetLimits } = await import('#lib/server/ratelimit.ts');

const ANN = { id: 1, username: 'Ann' };

/** Sends an action as the browser does; `headers` and `user` change what a cheater would. */
const post = async (body: unknown, headers: Record<string, string> = {}, user: typeof ANN | null = ANN): Promise<{ status: number; body?: any }> => {
	const text = JSON.stringify(body);
	const request = new Request('https://hotel.test/api/games/lidodiving', { method: 'POST', body: text, headers: { origin: 'https://hotel.test', 'content-type': 'application/json', 'content-length': String(text.length), ...headers } });
	try {
		const answer = await POST({ request, locals: { user } } as any);
		return { status: answer.status, body: await answer.json() };
	} catch (refused) {
		return { status: (refused as { status: number }).status };
	}
};

describe('the Lido Diving address against cheaters', () => {
	beforeEach(resetLimits);

	it('is for who is logged in, from the site itself', async () => {
		expect((await post({ action: 'join' }, {}, null)).status).toBe(401);
		expect((await post({ action: 'join' }, { origin: 'https://evil.test' })).status).toBe(403);
		expect((await post({ action: 'join' }, { 'content-type': 'text/plain' })).status).toBe(403);
		expect((await post({ action: 'join' })).status).toBe(200);
	});

	it('takes the player from the session, never from what is sent, and no made-up scores', async () => {
		await post({ action: 'leave' });
		const { body } = await post({ action: 'join', id: 99, userId: 99, name: 'Admin', look: 'x', score: 10, x: 26, y: 4, area: 'diving', suit: '#de3d35' });
		expect(body.userId).toBe(ANN.id);
		expect(body.pool.players).toMatchObject([{ id: ANN.id, name: 'Ann', look: 'hd-1', area: 'pool', x: 2, y: 25, suit: null }]);
		expect((await post({ action: 'win' })).status).toBe(400);
		expect((await post(null)).status).toBe(400);
		expect((await post([])).status).toBe(400);
		// No points for a dive that never was, and nothing in a Lido one is not in.
		expect((await post({ action: 'vote', dive: 1, points: 10 })).body.refused).toBe('no_vote');
		expect((await post({ action: 'go', to: 'dive' }, {}, { id: 2, username: 'Bob' })).body.refused).toBe('not_in');
	});

	it('stops what is too large and too much', async () => {
		expect((await post({ action: 'move', x: 'x'.repeat(5000) })).status).toBe(413);
		expect((await post({ action: 'move', x: 'x'.repeat(5000) }, { 'content-length': '10' })).status).toBe(413);
		const joined: number[] = [];
		for (let count = 0; count < 25; count++) joined.push((await post({ action: 'join' })).status);
		expect(joined.filter((status) => status === 200)).toHaveLength(20);
		expect(joined.at(-1)).toBe(429);

		let last = 200;
		for (let count = 0; count < 1300 && last !== 429; count++) last = (await post({ action: 'stop' })).status;
		expect(last).toBe(429);
		await expect(GET({ locals: { user: ANN } } as any)).rejects.toMatchObject({ status: 429 });
	});
});
