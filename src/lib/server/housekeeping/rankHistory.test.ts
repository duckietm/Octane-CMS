import { describe, expect, it } from 'vitest';
import { rankChangeFromAudit } from './rankHistory';

describe('rank changes from the audit log', () => {
	const row = (details: unknown, target: string | null = '12') => ({ user_id: 3, target, details: typeof details === 'string' ? details : JSON.stringify(details) });

	it('reads a rank change from a player update', () => {
		expect(rankChangeFromAudit(row({ from: { rank: 1, motto: 'a' }, to: { rank: 5, motto: 'a' } }))).toEqual({ userId: 12, from: 1, to: 5, actorId: 3, reason: null });
	});

	it('skips an update that kept the rank, and entries it cannot read', () => {
		expect(rankChangeFromAudit(row({ from: { rank: 4 }, to: { rank: 4 } }))).toBeNull();
		expect(rankChangeFromAudit(row('{"from":{"rank":1},"to":{"ra'))).toBeNull();
		expect(rankChangeFromAudit(row({ from: { rank: 1 }, to: { rank: 2 } }, null))).toBeNull();
		expect(rankChangeFromAudit(row({ motto: 'x' }))).toBeNull();
	});
});
