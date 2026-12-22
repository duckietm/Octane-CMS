import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('#lib/server/env.ts', () => ({ env: { origin: 'https://hotel.test' } }));
vi.mock('#lib/server/database.ts', () => ({ db: () => ({ selectFrom: () => ({ select: () => ({ where: () => ({ executeTakeFirst: async () => ({ look: 'hd-1' }) }) }) }) }) }));
vi.mock('#lib/server/games/index.ts', async () => {
	const { SnowTables } = await import('./snowStorm');
	return { gamesOn: async () => true, snowTables: new SnowTables() };
});

const { GET, POST } = await import('../../../routes/api/games/snowstorm/+server.ts');
const { resetLimits } = await import('#lib/server/ratelimit.ts');

const ANN = { id: 1, username: 'Ann' };

/** Sends an action as the browser does; `headers` and `user` change what a cheater would. */
const post = async (body: unknown, headers: Record<string, string> = {}, user: typeof ANN | null = ANN): Promise<{ status: number; body?: any }> => {
	const text = JSON.stringify(body);
	const request = new Request('https://hotel.test/api/games/snowstorm', { method: 'POST', body: text, headers: { origin: 'https://hotel.test', 'content-type': 'application/json', 'content-length': String(text.length), ...headers } });
	try {
		const answer = await POST({ request, locals: { user } } as any);
		return { status: answer.status, body: await answer.json() };
	} catch (refused) {
		return { status: (refused as { status: number }).status };
	}
};

describe('the SnowStorm address against cheaters', () => {
	beforeEach(resetLimits);

	it('is for who is logged in, from the site itself', async () => {
		expect((await post({ action: 'create' }, {}, null)).status).toBe(401);
		expect((await post({ action: 'create' }, { origin: 'https://evil.test' })).status).toBe(403);
		expect((await post({ action: 'create' }, { 'content-type': 'text/plain' })).status).toBe(403);
		expect((await post({ action: 'create' })).status).toBe(200);
	});

	it('takes the player from the session, never from what is sent, and no made-up points, health or arenas', async () => {
		const { body } = await post({ action: 'robot', perTeam: 2, id: 99, userId: 99, name: 'Admin', look: 'x', points: 500, health: 99, balls: 99, x: 5, y: 5, rules: { minutes: 1, arena: 'mine', things: [] } });
		expect(body.userId).toBe(ANN.id);
		expect(body.game.rules).toEqual({ minutes: 3, arena: 'arctic' });
		expect(body.game.points).toEqual([0, 0]);
		expect(body.game.players).toHaveLength(4);
		expect(body.game.players[0]).toMatchObject({ id: ANN.id, name: 'Ann', look: 'hd-1', points: 0, health: 5, balls: 5 });
		for (const action of ['win', 'save', 'edit', 'constructor', 'takeResults']) expect((await post({ action })).status).toBe(400);
		expect((await post(null)).status).toBe(400);
		expect((await post([])).status).toBe(400);
		// Nobody plays before the start, nor in a match they are not in.
		expect((await post({ action: 'throw', x: 1, y: 1 })).body.refused).toBe('not_started');
		expect((await post({ action: 'walk', x: 1, y: 1 }, {}, { id: 2, username: 'Bob' })).body.refused).toBe('no_table');
	});

	it('stops what is too large and too much', async () => {
		expect((await post({ action: 'walk', x: 'x'.repeat(5000) })).status).toBe(413);
		expect((await post({ action: 'walk', x: 'x'.repeat(5000) }, { 'content-length': '10' })).status).toBe(413);
		const opened: number[] = [];
		for (let count = 0; count < 25; count++) opened.push((await post({ action: 'create' })).status);
		expect(opened.filter((status) => status === 200)).toHaveLength(20);
		expect(opened.at(-1)).toBe(429);

		let last = 200;
		for (let count = 0; count < 1300 && last !== 429; count++) last = (await post({ action: 'make' })).status;
		expect(last).toBe(429);
		await expect(GET({ locals: { user: ANN } } as any)).rejects.toMatchObject({ status: 429 });
	});
});
