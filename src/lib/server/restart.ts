/**
 * A restart of the website that staff announced (housekeeping: System): the games run in this process, so a restart
 * stops them. Players on the games pages see a countdown (RestartNotice.svelte) and nobody starts a new game. Kept in
 * memory on purpose: after the restart it is gone by itself. The restart itself is up to the staff.
 */
export const RESTART_MINUTES = [2, 5, 10, 15] as const;
/** A restart that never came: the games open again this long after its time. */
const FORGOTTEN_MS = 10 * 60_000;
/** What starts a game, in any of the games; moves, leaving and the games that are going on stay open. */
const STARTS = new Set(['create', 'robot', 'join', 'start', 'play']);

let planned: number | null = null;

/** When the website restarts (ms), or null when nothing is announced. */
export const restartAt = (now = Date.now()): number | null => {
	if (planned !== null && now > planned + FORGOTTEN_MS) planned = null;
	return planned;
};

export const planRestart = (minutes: number, now = Date.now()): number | null => ((RESTART_MINUTES as readonly number[]).includes(minutes) ? (planned = now + minutes * 60_000) : null);

export const cancelRestart = (): void => {
	planned = null;
};

/** Whether this action of a game is refused because the website restarts. */
export const closedForRestart = (action: string, now = Date.now()): boolean => STARTS.has(action) && restartAt(now) !== null;
