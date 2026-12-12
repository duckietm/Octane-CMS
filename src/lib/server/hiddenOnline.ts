import { sql } from 'kysely';
import { db } from './database';

/**
 * Players in the hotel who chose "hide online" (users_settings.hide_online): the website shows them offline, as
 * /api/online-users leaves them out. The list is read at most every 15 seconds (the request hook keeps it fresh).
 */
let hidden = new Set<number | string>();
let readAt = 0;
let reading: Promise<void> | null = null;

const FRESH_MS = 15_000;

export const loadHiddenOnline = (now = Date.now()): Promise<void> => {
	if (now - readAt < FRESH_MS) return Promise.resolve();
	reading ??= db()
		.selectFrom('users as u')
		.innerJoin('users_settings as s', 's.user_id', 'u.id')
		.select(['u.id', 'u.username'])
		.where('u.online', '=', '1')
		.where(sql<boolean>`s.hide_online = '1'`)
		.limit(5000)
		.execute()
		.then((rows) => {
			hidden = new Set(rows.flatMap((row) => [row.id, row.username.toLowerCase()]));
		})
		// An emulator without the hide_online column: nobody is hidden.
		.catch(() => {
			hidden = new Set();
		})
		.finally(() => {
			readAt = Date.now();
			reading = null;
		});
	return reading;
};

/** Whether a player is shown online: in the hotel and not hiding it. */
export const shownOnline = (player: string | number | null | undefined, online: string | null | undefined): boolean =>
	online === '1' && !(player !== null && player !== undefined && hidden.has(typeof player === 'string' ? player.toLowerCase() : player));

/** For tests. */
export const setHiddenOnline = (players: (number | string)[]): void => {
	hidden = new Set(players.map((player) => (typeof player === 'string' ? player.toLowerCase() : player)));
	readAt = Date.now();
};
