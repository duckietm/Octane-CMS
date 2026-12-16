import { beforeEach, describe, expect, it, vi } from 'vitest';

/** Reports and live actions go through the emulator; how its answers read decides what staff are told. */
const state = vi.hoisted(() => ({
	sent: [] as { command: string; data: unknown }[],
	answer: { status: 0, message: 'ok' } as { status: number; message: string } | Error
}));

vi.mock('../database', () => ({ db: () => ({}) }));
vi.mock('../rcon', async () => {
	class RconError extends Error {}
	class RconUnreachableError extends RconError {}
	class RconOutcomeUnknownError extends RconError {}
	return {
		RconError,
		RconUnreachableError,
		RconOutcomeUnknownError,
		sendCommand: async (command: string, data: unknown) => {
			state.sent.push({ command, data });
			if (state.answer instanceof Error) throw state.answer;
			return state.answer;
		}
	};
});

const rcon = await import('../rcon');
const { readReportState, reportAction, reportKind } = await import('./reports');
const { liveAction, liveCommand } = await import('./playerTools');

beforeEach(() => {
	state.sent = [];
	state.answer = { status: 0, message: 'ok' };
});

describe('reports', () => {
	it('reads the queue tab and tells report kinds apart', () => {
		expect(readReportState('picked')).toBe('picked');
		expect(readReportState('nonsense')).toBe('open');
		expect(reportKind(4)).toBe('im');
		expect(reportKind(8)).toBe('panic');
		expect(reportKind(99)).toBe('other');
	});

	it('takes, releases and closes through the emulator, never in the database', async () => {
		await reportAction({ kind: 'take', id: 7, moderatorId: 3 });
		await reportAction({ kind: 'release', id: 7 });
		await reportAction({ kind: 'close', id: 7, verdict: 'abusive' });
		expect(state.sent).toEqual([
			{
				command: 'housekeeping',
				data: { action: 'ticket.pick', ticket_id: 7, user_id: 3 }
			},
			{
				command: 'housekeeping',
				data: { action: 'ticket.release', ticket_id: 7 }
			},
			{
				command: 'housekeeping',
				data: { action: 'ticket.close', ticket_id: 7, resolution: 'abusive' }
			}
		]);
	});

	it('says whether the emulator refused, could not be reached, or may have done it', async () => {
		state.answer = { status: 1, message: 'no such ticket' };
		expect(await reportAction({ kind: 'release', id: 7 })).toBe('refused');
		state.answer = new rcon.RconUnreachableError('down');
		expect(await reportAction({ kind: 'release', id: 7 })).toBe('unreachable');
		state.answer = new rcon.RconOutcomeUnknownError('timed out');
		expect(await reportAction({ kind: 'release', id: 7 })).toBe('unknown');
	});
});

describe('live actions', () => {
	it('sends the emulator its own command for each, a mute in seconds', () => {
		expect(liveCommand(9, { kind: 'kick' })).toEqual(['disconnect', { user_id: 9 }]);
		expect(liveCommand(9, { kind: 'alert', message: 'Hi' })).toEqual(['alertuser', { user_id: 9, message: 'Hi' }]);
		expect(liveCommand(9, { kind: 'mute', minutes: 10 })).toEqual(['muteuser', { user_id: 9, duration: 600 }]);
	});

	it('reads "not online" apart from a failure', async () => {
		expect(await liveAction(9, { kind: 'kick' })).toBe('done');
		state.answer = { status: 2, message: 'user not online' };
		expect(await liveAction(9, { kind: 'kick' })).toBe('offline');
		state.answer = new rcon.RconUnreachableError('down');
		expect(await liveAction(9, { kind: 'kick' })).toBe('unreachable');
	});
});
