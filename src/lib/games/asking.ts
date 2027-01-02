/**
 * How a game's screen asks the server how things stand, again and again: one question at a time, `wait()` ms after the
 * answer. `now()` asks at once (the games window opened again), and so does coming back to the page: the wait of a page
 * nobody looks at is long. However often that happens, there is never more than one chain of questions.
 */
export const keepAsking = (ask: () => Promise<unknown>, wait: () => number): { now: () => void; stop: () => void } => {
	let timer: ReturnType<typeof setTimeout> | undefined;
	let asking = false;
	let again = false;
	let stopped = false;

	const run = async () => {
		if (stopped) return;
		clearTimeout(timer);
		// The answer under way may be from before: once more right after it.
		if (asking) {
			again = true;
			return;
		}
		asking = true;
		try {
			await ask();
		} catch {
			// Asked again in a moment.
		} finally {
			asking = false;
		}
		if (stopped) return;
		timer = setTimeout(run, again ? 0 : wait());
		again = false;
	};
	const back = () => {
		if (!document.hidden) void run();
	};

	document.addEventListener('visibilitychange', back);
	void run();
	return {
		now: () => void run(),
		stop: () => {
			stopped = true;
			clearTimeout(timer);
			document.removeEventListener('visibilitychange', back);
		}
	};
};

/** What happened longer ago than this makes no sound any more: after a while away it would all sound at once. */
const HEARD_MS = 1500;

/** The events of a game's log that are new to this page and only just happened. */
export const justHappened = <T extends { seq: number; ago: number }>(log: T[], lastSeq: number): T[] => log.filter((event) => event.seq > lastSeq && event.ago <= HEARD_MS);

/** Tries something up to `times` times, a little later each time, for a connection that is gone for a moment. */
export const persist = async <T>(attempt: () => Promise<T>, times: number, pauseMs = 1500): Promise<T> => {
	for (let tried = 1; ; tried++) {
		try {
			return await attempt();
		} catch (cause) {
			if (tried >= times) throw cause;
			await new Promise((resolve) => setTimeout(resolve, pauseMs * tried));
		}
	}
};
