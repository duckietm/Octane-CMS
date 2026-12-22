import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('#lib/server/env.ts', () => ({ env: { origin: 'https://hotel.test' } }));
vi.mock('#lib/server/database.ts', () => ({ db: () => ({ selectFrom: () => ({ select: () => ({ where: () => ({ executeTakeFirst: async () => ({ look: 'hd-1' }) }) }) }) }) }));
vi.mock('#lib/server/games/index.ts', async () => {
	const { SplatArenaTables } = await import('./splatArena');
	return { gamesOn: async () => true, splatArenaTables: new SplatArenaTables() };
});

const { GET, POST } = await import('../../../routes/api/games/splatarena/+server.ts');
const { resetLimits } = await import('#lib/server/ratelimit.ts');

const ANN = { id: 1, username: 'Ann' };

/** Sends an action as the browser does; `headers` and `user` change what a cheater would. */
const post = async (body: unknown, headers: Record<string, string> = {}, user: typeof ANN | null = ANN): Promise<{ status: number; body?: any }> => {
	const text = JSON.stringify(body);
	const request = new Request('https://hotel.test/api/games/splatarena', { method: 'POST', body: text, headers: { origin: 'https://hotel.test', 'content-type': 'application/json', 'content-length': String(text.length), ...headers } });
	try {
		const answer = await POST({ request, locals: { user } } as any);
		return { status: answer.status, body: await answer.json() };
	} catch (refused) {
		return { status: (refused as { status: number }).status };
	}
};

describe('the Splat Arena address against cheaters', () => {
	beforeEach(resetLimits);

	it('is for who is logged in, from the site itself', async () => {
		expect((await post({ action: 'create' }, {}, null)).status).toBe(401);
		expect((await post({ action: 'create' }, { origin: 'https://evil.test' })).status).toBe(403);
		expect((await post({ action: 'create' }, { 'content-type': 'text/plain' })).status).toBe(403);
		expect((await post({ action: 'create' })).status).toBe(200);
	});

	it('takes the player from the session, never from what is sent, and no made-up scores', async () => {
		const { body } = await post({ action: 'robot', id: 99, userId: 99, name: 'Admin', username: 'Admin', look: 'x', points: 9999, power: 'bomb', winners: [0] });
		expect(body.userId).toBe(ANN.id);
		const own = body.game.players.find((player: { you: boolean }) => player.you);
		expect(own).toMatchObject({ userId: ANN.id, name: 'Ann', look: 'hd-1', points: 0, power: null });
		expect((await post({ action: 'win' })).status).toBe(400);
		expect((await post(null)).status).toBe(400);
		// Another player can not act in her match.
		expect((await post({ action: 'move', dx: 1, dy: 0, gameId: body.game.id }, {}, { id: 2, username: 'Bob' })).body.refused).toBe('no_table');
	});

	it('stops what is too large and too much', async () => {
		expect((await post({ action: 'create', rules: 'x'.repeat(5000) })).status).toBe(413);
		const opened: number[] = [];
		for (let count = 0; count < 25; count++) opened.push((await post({ action: 'create' })).status);
		expect(opened.filter((status) => status === 200)).toHaveLength(20);
		expect(opened.at(-1)).toBe(429);

		let last = 200;
		for (let count = 0; count < 1300 && last !== 429; count++) last = (await post({ action: 'team', team: 0 })).status;
		expect(last).toBe(429);
		await expect(GET({ locals: { user: ANN } } as any)).rejects.toMatchObject({ status: 429 });
	});
});
