import { describe, expect, it } from 'vitest';
import { occurrences } from './radioSchedule';

const at = (text: string) => new Date(text);
const starts = (runs: { start: Date }[]) => runs.map((run) => `${run.start.getMonth() + 1}/${run.start.getDate()} ${run.start.getHours()}:${String(run.start.getMinutes()).padStart(2, '0')}`);

describe('when a radio show is on', () => {
	const show = { startsAt: at('2026-03-06T20:00'), minutes: 120 };

	it('once: only then, also while it runs', () => {
		expect(starts(occurrences({ ...show, repeats: 'once' }, at('2026-03-06T21:59'), at('2026-03-20T00:00')))).toEqual(['3/6 20:00']);
		expect(occurrences({ ...show, repeats: 'once' }, at('2026-03-06T22:00'), at('2026-03-20T00:00'))).toEqual([]);
	});

	it('every week and every day, never before the first time, at the same hour in summer and winter', () => {
		expect(starts(occurrences({ ...show, repeats: 'weekly' }, at('2026-01-01T00:00'), at('2026-04-05T00:00')))).toEqual(['3/6 20:00', '3/13 20:00', '3/20 20:00', '3/27 20:00', '4/3 20:00']);
		expect(starts(occurrences({ ...show, repeats: 'daily' }, at('2027-10-30T21:00'), at('2027-11-01T21:00')))).toEqual(['10/30 20:00', '10/31 20:00', '11/1 20:00']);
	});

	it('past midnight it is still on, and a moment finds only what is on then', () => {
		const late = { startsAt: at('2026-03-06T23:00'), minutes: 180, repeats: 'daily' as const };
		const now = at('2026-05-10T01:30');
		expect(starts(occurrences(late, now, new Date(now.getTime() + 1)))).toEqual(['5/9 23:00']);
		expect(occurrences(late, at('2026-05-10T02:00'), at('2026-05-10T02:01'))).toEqual([]);
	});
});
