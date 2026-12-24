import { json } from '@sveltejs/kit';
import { restartAt } from '#lib/server/restart.ts';
import type { RequestHandler } from './$types';

/** Whether a restart of the website is announced: { at, now } in ms by the server's clock (at null: no). For the games pages. */
export const GET: RequestHandler = () => {
	const now = Date.now();
	return json({ at: restartAt(now), now }, { headers: { 'cache-control': 'no-store' } });
};
