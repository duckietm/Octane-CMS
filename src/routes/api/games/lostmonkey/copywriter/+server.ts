import { error, json } from '@sveltejs/kit';
import { COPYWRITER_ACTIONS } from '#lib/games/lostMonkey.ts';
import { env } from '#lib/server/env.ts';
import { CopyWriterRefusal } from '#lib/server/games/copyWriter.ts';
import { copyWriterTables, gamesOn, lostMonkeyIslands } from '#lib/server/games/index.ts';
import { hit } from '#lib/server/ratelimit.ts';
import type { RequestEvent, RequestHandler } from './$types';

/**
 * Lost Monkey's Copy Writer tables: GET answers how the player's table stands (asked four times a second while
 * playing), POST { action, tableId?, size?, keys? } acts and answers the same. A refused action answers 409
 * { refused: code }. Everything is decided on the server; the row is never sent while the players type it.
 */
const NO_STORE = { 'cache-control': 'no-store' };

const player = async (event: RequestEvent) => {
	if (!(await gamesOn())) error(404);
	const user = event.locals.user;
	if (!user) error(401);
	if (!hit(`copywriter:${user.id}`, 600, 60_000)) error(429);
	return user;
};

export const GET: RequestHandler = async (event) => {
	const user = await player(event);
	return json(copyWriterTables.view({ id: user.id, name: user.username, colour: -1 }, Date.now()), { headers: NO_STORE });
};

export const POST: RequestHandler = async (event) => {
	const user = await player(event);

	if (event.request.headers.get('origin') !== new URL(env.origin).origin || !event.request.headers.get('content-type')?.startsWith('application/json')) error(403, 'Cross-site requests are not allowed');

	const body = (await event.request.json().catch(() => null)) as { action?: unknown; tableId?: unknown; size?: unknown; keys?: unknown } | null;
	const action = COPYWRITER_ACTIONS.find((each) => each === body?.action);
	if (!action) error(400);

	try {
		// The player's own monkey sits at the table: its colour is read when they sit down.
		const seat = { id: user.id, name: user.username, colour: action === 'create' || action === 'join' ? await lostMonkeyIslands.colourOf(user.id, Date.now()) : -1 };
		return json(copyWriterTables.act(seat, action, { tableId: body?.tableId, size: body?.size, keys: body?.keys }, Date.now()), { headers: NO_STORE });
	} catch (refused) {
		if (!(refused instanceof CopyWriterRefusal)) throw refused;
		return json({ refused: refused.code }, { status: 409, headers: NO_STORE });
	}
};
