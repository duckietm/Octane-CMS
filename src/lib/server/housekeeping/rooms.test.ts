import { beforeEach, describe, expect, it, vi } from 'vitest';

/** Rooms change only through the emulator; what it is sent and how its answers read decide what staff see. */
const state = vi.hoisted(() => ({ sent: [] as unknown[], answer: { status: 0, message: '' } as { status: number; message: string } | Error, top: 7 }));

vi.mock('../database', () => ({ db: () => ({}) }));
vi.mock('./users', () => ({ isTopRank: async (rank: number) => rank >= state.top }));
vi.mock('../rcon', async () => {
	class RconError extends Error {}
	class RconUnreachableError extends RconError {}
	class RconOutcomeUnknownError extends RconError {}
	return {
		RconError,
		RconUnreachableError,
		RconOutcomeUnknownError,
		sendCommand: async (_command: string, data: unknown) => {
			state.sent.push(data);
			if (state.answer instanceof Error) throw state.answer;
			return state.answer;
		}
	};
});

const rcon = await import('../rcon');
const { mayChangeRoom, parseTags, readRoomSearch, readRoomSettings, refusalText, roomAction, roomCommand } = await import('./rooms');

const form = (fields: Record<string, string>) => {
	const data = new FormData();
	for (const [key, value] of Object.entries(fields)) data.set(key, value);
	return data;
};
const good = { name: ' Cafe ', description: 'Come in', users_max: '25', category: '3', trade_mode: '2', tags: 'chat, cafe, chat' };

beforeEach(() => {
	state.sent = [];
	state.answer = { status: 0, message: '' };
});

describe('room settings', () => {
	it('reads a good form, trimming and dropping repeated tags', () => {
		expect(readRoomSettings(form(good), [1, 3])).toEqual({ name: 'Cafe', description: 'Come in', usersMax: 25, category: 3, tradeMode: 2, tags: ['chat', 'cafe'] });
	});

	it("refuses what the emulator would refuse, before asking it", () => {
		expect(readRoomSettings(form({ ...good, name: ' ' }), [3])).toMatch(/name/);
		expect(readRoomSettings(form({ ...good, name: 'x'.repeat(51) }), [3])).toMatch(/name/);
		expect(readRoomSettings(form({ ...good, users_max: '201' }), [3])).toMatch(/200/);
		expect(readRoomSettings(form({ ...good, category: '9' }), [3])).toMatch(/category/);
		expect(readRoomSettings(form({ ...good, trade_mode: '5' }), [3])).toMatch(/trade/);
		expect(readRoomSettings(form({ ...good, tags: 'a, b, c' }), [3])).toMatch(/tags/);
	});

	it('reads stored tags and the search', () => {
		expect(parseTags('a; b;;')).toEqual(['a', 'b']);
		expect(readRoomSearch(new URLSearchParams('q=%20cafe%20&occupied=1&page=x'))).toEqual({ query: 'cafe', occupied: true, page: 1 });
	});
});

describe('room actions', () => {
	it("sends each action as the emulator's housekeeping command", () => {
		expect(roomCommand(5, { kind: 'mute', on: true })).toEqual({ action: 'room.mute', room_id: 5, minutes: 1 });
		expect(roomCommand(5, { kind: 'mute', on: false })).toEqual({ action: 'room.mute', room_id: 5, minutes: 0 });
		expect(roomCommand(5, { kind: 'kickAll' })).toEqual({ action: 'room.kick_all', room_id: 5 });
		expect(roomCommand(5, { kind: 'transfer', ownerId: 9 })).toEqual({ action: 'room.transfer', room_id: 5, owner_id: 9 });
		expect(roomCommand(5, { kind: 'settings', settings: { name: 'A', description: '', usersMax: 10, category: 1, tradeMode: 0, tags: [] } })).toEqual({
			action: 'room.settings',
			room_id: 5,
			name: 'A',
			description: '',
			users_max: 10,
			category_id: 1,
			trade_mode: 0,
			tags: []
		});
	});

	it('tells a refusal, an emulator that is away and a lost answer apart', async () => {
		expect(await roomAction(5, { kind: 'open' })).toEqual({ result: 'done' });
		state.answer = { status: 3, message: 'housekeeping.error.room_not_found' };
		const refused = await roomAction(5, { kind: 'open' });
		expect(refused).toEqual({ result: 'refused', reason: 'housekeeping.error.room_not_found' });
		expect(refusalText('housekeeping.error.room_not_found')).toMatch(/does not know this room/);
		state.answer = new rcon.RconUnreachableError('down');
		expect(await roomAction(5, { kind: 'open' })).toEqual({ result: 'unreachable' });
		state.answer = new rcon.RconOutcomeUnknownError('timeout');
		expect(await roomAction(5, { kind: 'open' })).toEqual({ result: 'unknown' });
	});

	it("keeps the game's rank guard that RCON skips", async () => {
		expect(await mayChangeRoom(5, 4)).toBe(true);
		expect(await mayChangeRoom(5, 5)).toBe(false);
		expect(await mayChangeRoom(7, 7)).toBe(true);
		expect(await mayChangeRoom(5, null)).toBe(true);
	});
});
