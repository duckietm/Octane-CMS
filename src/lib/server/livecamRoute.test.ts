import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = { on: '1', answer: { status: 0, message: '' }, sent: [] as unknown[] };
vi.mock('./settings', () => ({ settings: async () => new Map([['nitro_path', '/client/nitro']]) }));
vi.mock('./rcon', async (original) => ({
	...(await original<typeof import('./rcon')>()),
	sendCommand: async (...command: unknown[]) => {
		state.sent.push(command);
		return state.answer;
	}
}));
vi.mock('./themeSettings', () => ({ themeValues: async () => new Proxy({}, { get: () => ({ livecam: state.on }) }) }));

const { load } = await import('../../routes/(bare)/game/livecam/+page.server');
const visit = async (id: number | null) => (await load({ locals: { user: id && { id } }, setHeaders: () => undefined } as never)) as { livecamUrl: string | null; busy: boolean };

describe('/game/livecam', () => {
	const ticket = `livecam.${'b'.repeat(43)}`;
	beforeEach(() => {
		Object.assign(state, { on: '1', answer: { status: 0, message: JSON.stringify({ ticket }) }, sent: [] });
	});

	it('opens the client with the ticket of the player who is signed in', async () => {
		expect(await visit(1)).toEqual({ livecamUrl: `/client/nitro/index.html?livecam=${ticket}`, busy: false });
		expect(state.sent).toEqual([['livecamticket', { user_id: 1 }]]);
	});

	it('asks no ticket for visitors, or while the livecam is off on the website', async () => {
		await expect(visit(null)).rejects.toMatchObject({ status: 303 });
		state.on = '0';
		await expect(visit(1)).rejects.toMatchObject({ status: 404 });
		expect(state.sent).toEqual([]);
	});

	it('says it is off when the emulator refuses', async () => {
		state.answer = { status: 1, message: 'The livecam is off' };
		expect(await visit(2)).toEqual({ livecamUrl: null, busy: false });
	});

	it('hands one player at most ten tickets a minute', async () => {
		for (let time = 0; time < 10; time++) expect((await visit(3)).livecamUrl).not.toBeNull();
		expect(await visit(3)).toEqual({ livecamUrl: null, busy: true });
		expect(state.sent).toHaveLength(10);
		expect((await visit(4)).livecamUrl).not.toBeNull();
	});
});
