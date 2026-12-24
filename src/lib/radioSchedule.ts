/** The radio's schedule: when a show is on the air. Times are the server's own, so a weekly show keeps its hour in summer and winter. */
export type Repeat = 'once' | 'daily' | 'weekly';

export interface Timetable {
	startsAt: Date;
	minutes: number;
	repeats: Repeat;
}

const DAY_MS = 86_400_000;

/** The times a show runs (partly) between two moments, in order. */
export const occurrences = (show: Timetable, from: Date, until: Date): { start: Date; end: Date }[] => {
	const step = show.repeats === 'daily' ? 1 : show.repeats === 'weekly' ? 7 : 0;
	const length = show.minutes * 60_000;
	const at = (n: number) => {
		const start = new Date(show.startsAt);
		start.setDate(start.getDate() + n * step);
		return { start, end: new Date(start.getTime() + length) };
	};
	if (step === 0) {
		const only = at(0);
		return only.end > from && only.start < until ? [only] : [];
	}

	const found: { start: Date; end: Date }[] = [];
	// One earlier than counted: the day the clocks change is not 24 hours long.
	for (let n = Math.max(0, Math.floor((from.getTime() - length - show.startsAt.getTime()) / (step * DAY_MS)) - 1); found.length < 100; n++) {
		const run = at(n);
		if (run.start >= until) break;
		if (run.end > from) found.push(run);
	}
	return found;
};
