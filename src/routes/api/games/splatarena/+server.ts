import { error, json } from '@sveltejs/kit';
import { SPLATARENA_ACTIONS } from '#lib/games/splatArena.ts';
import { env } from '#lib/server/env.ts';
import { db } from '#lib/server/database.ts';
import { SplatArenaRefusal } from '#lib/server/games/splatArena.ts';
import { gamesOn, splatArenaTables } from '#lib/server/games/index.ts';
import { hit } from '#lib/server/ratelimit.ts';
import { closedForRestart } from '#lib/server/restart.ts';
import type { RequestEvent, RequestHandler } from './$types';

/**
 * Splat Arena for the browser: GET answers how the player's game stands (asked about eight times a second while
 * playing), POST { action, gameId?, rules?, perTeam?, team?, dx?, dy?, x?, y? } acts and answers the same. A refused action answers
 * 409 { refused: code }. Everything is decided on the server.
 */
const NO_STORE = { 'cache-control': 'no-store' };

const player = async (event: RequestEvent) => {
	if (!(await gamesOn())) error(404);
	const user = event.locals.user;
	if (!user) error(401);
	// Far above what the game itself asks (about 8 a second, and the moves), far below what a script would send.
	if (!hit(`splatarena:${user.id}`, 1200, 60_000)) error(429);
	return user;
};

/** The look is read when a player steps onto the arena, not on every question. */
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
	return json(splatArenaTables.view({ id: user.id, name: user.username, look: '' }, Date.now()), { headers: NO_STORE });
};

export const POST: RequestHandler = async (event) => {
	const user = await player(event);

	// Only this site's own pages may play: the browser always sends Origin on a POST.
	if (event.request.headers.get('origin') !== new URL(env.origin).origin || !event.request.headers.get('content-type')?.startsWith('application/json')) error(403, 'Cross-site requests are not allowed');
	// A move is some fifty characters.
	if (Number(event.request.headers.get('content-length') ?? 0) > 2048) error(413);

	const body = (await event.request.json().catch(() => null)) as { action?: unknown; gameId?: unknown; rules?: unknown; perTeam?: unknown; team?: unknown; dx?: unknown; dy?: unknown; x?: unknown; y?: unknown } | null;
	const action = SPLATARENA_ACTIONS.find((each) => each === body?.action);
	if (!action) error(400);
	if (closedForRestart(action)) return json({ refused: 'restarting' }, { status: 409, headers: NO_STORE });
	// Nobody opens a new match every few seconds; a script that floods the server with them does.
	if ((action === 'create' || action === 'robot') && !hit(`splatarena-new:${user.id}`, 20, 60_000)) error(429);

	try {
		const seat = { id: user.id, name: user.username, look: action === 'create' || action === 'robot' || action === 'join' ? await lookOf(user.id) : '' };
		return json(splatArenaTables.act(seat, action, { gameId: body?.gameId, rules: body?.rules, perTeam: body?.perTeam, team: body?.team, dx: body?.dx, dy: body?.dy, x: body?.x, y: body?.y }, Date.now()), { headers: NO_STORE });
	} catch (refused) {
		if (!(refused instanceof SplatArenaRefusal)) throw refused;
		return json({ refused: refused.code }, { status: 409, headers: NO_STORE });
	}
};
