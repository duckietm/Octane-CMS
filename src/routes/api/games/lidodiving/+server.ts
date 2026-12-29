import { error, json } from '@sveltejs/kit';
import { LIDO_ACTIONS } from '#lib/games/lidoDiving.ts';
import { env } from '#lib/server/env.ts';
import { db } from '#lib/server/database.ts';
import { LidoRefusal } from '#lib/server/games/lidoDiving.ts';
import { gamesOn, lidoPools } from '#lib/server/games/index.ts';
import { hit } from '#lib/server/ratelimit.ts';
import { closedForRestart } from '#lib/server/restart.ts';
import type { RequestEvent, RequestHandler } from './$types';

/**
 * Lido Diving for the browser: GET answers how the pool stands (asked about seven times a second while somebody
 * dives), POST { action, to?, x?, y?, suit?, cut?, key?, pressed?, revision?, dive?, points? } acts and answers the
 * same. A refused action answers 409 { refused: code }. Everything is decided on the server.
 */
const NO_STORE = { 'cache-control': 'no-store' };

const player = async (event: RequestEvent) => {
	if (!(await gamesOn())) error(404);
	const user = event.locals.user;
	if (!user) error(401);
	// Far above what the game itself asks (about 7 a second, and the keys), far below what a script would send.
	if (!hit(`lidodiving:${user.id}`, 1200, 60_000)) error(429);
	return user;
};

/** The look is read when a player steps into the pool, not on every question. */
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
	await lidoPools.ready();
	return json(lidoPools.view({ id: user.id, name: user.username, look: '' }, Date.now()), { headers: NO_STORE });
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
	const action = LIDO_ACTIONS.find((each) => each === body?.action);
	if (!body || !action) error(400);
	if (closedForRestart(action)) return json({ refused: 'restarting' }, { status: 409, headers: NO_STORE });
	// Stepping in and out all the time is no swimmer.
	if (action === 'join' && !hit(`lidodiving-join:${user.id}`, 20, 60_000)) error(429);

	await lidoPools.ready();
	try {
		const seat = { id: user.id, name: user.username, look: action === 'join' ? await lookOf(user.id) : '' };
		return json(lidoPools.act(seat, action, body, Date.now()), { headers: NO_STORE });
	} catch (refused) {
		if (!(refused instanceof LidoRefusal)) throw refused;
		return json({ refused: refused.code }, { status: 409, headers: NO_STORE });
	}
};
