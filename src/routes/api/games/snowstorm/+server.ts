import { error, json } from '@sveltejs/kit';
import { SNOW_ACTIONS } from '#lib/games/snowStorm.ts';
import { env } from '#lib/server/env.ts';
import { db } from '#lib/server/database.ts';
import { SnowRefusal } from '#lib/server/games/snowStorm.ts';
import { gamesOn, snowTables } from '#lib/server/games/index.ts';
import { hit } from '#lib/server/ratelimit.ts';
import { closedForRestart } from '#lib/server/restart.ts';
import type { RequestEvent, RequestHandler } from './$types';

/**
 * SnowStorm for the browser: GET answers how the player's match stands (asked about eight times a second while
 * playing), POST { action, gameId?, rules?, perTeam?, team?, x?, y?, target?, how? } acts and answers the same.
 * A refused action answers 409 { refused: code }. Everything is decided on the server.
 */
const NO_STORE = { 'cache-control': 'no-store' };

const player = async (event: RequestEvent) => {
	if (!(await gamesOn())) error(404);
	const user = event.locals.user;
	if (!user) error(401);
	// Far above what the game itself asks (about 8 a second, and the clicks), far below what a script would send.
	if (!hit(`snowstorm:${user.id}`, 1200, 60_000)) error(429);
	return user;
};

/** The look is read when a player steps into the snow, not on every question. */
const looks = new Map<number, { look: string; at: number }>();
const lookOf = async (userId: number): Promise<string> => {
	const known = looks.get(userId);
	if (known && Date.now() - known.at < 60_000) return known.look;
	const look = (await db().selectFrom('users').select('look').where('id', '=', userId).executeTakeFirst())?.look ?? '';
	if (looks.size > 5000) looks.clear();
	looks.set(userId, { look, at: Date.now() });
	return look;
};

export const GET: RequestHandler = async (event) => {
	const user = await player(event);
	return json(snowTables.view({ id: user.id, name: user.username, look: '' }, Date.now()), { headers: NO_STORE });
};

export const POST: RequestHandler = async (event) => {
	const user = await player(event);

	// Only this site's own pages may play: the browser always sends Origin on a POST.
	if (event.request.headers.get('origin') !== new URL(env.origin).origin || !event.request.headers.get('content-type')?.startsWith('application/json')) error(403, 'Cross-site requests are not allowed');
	// A move is some fifty characters. What the browser says of its size is not all: what came is measured too.
	if (Number(event.request.headers.get('content-length') ?? 0) > 2048) error(413);

	const text = await event.request.text().catch(() => '');
	if (text.length > 2048) error(413);

	let body: Record<string, unknown> | null = null;
	try {
		body = JSON.parse(text);
	} catch {
		// Not JSON: refused below.
	}
	const action = SNOW_ACTIONS.find((each) => each === body?.action);
	if (!body || !action) error(400);
	if (closedForRestart(action)) return json({ refused: 'restarting' }, { status: 409, headers: NO_STORE });
	// Nobody opens or joins a match every few seconds; a script that floods the server with them does.
	const enters = action === 'create' || action === 'robot' || action === 'join';
	if (enters && !hit(`snowstorm-new:${user.id}`, 20, 60_000)) error(429);

	try {
		const seat = { id: user.id, name: user.username, look: enters ? await lookOf(user.id) : '' };
		return json(snowTables.act(seat, action, body, Date.now()), { headers: NO_STORE });
	} catch (refused) {
		if (!(refused instanceof SnowRefusal)) throw refused;
		return json({ refused: refused.code }, { status: 409, headers: NO_STORE });
	}
};
