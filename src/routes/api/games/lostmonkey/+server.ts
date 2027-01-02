import { error, json } from '@sveltejs/kit';
import { LOSTMONKEY_ACTIONS } from '#lib/games/lostMonkey.ts';
import { env } from '#lib/server/env.ts';
import { LostMonkeyRefusal } from '#lib/server/games/lostMonkey.ts';
import { gamesOn, lostMonkeyIslands } from '#lib/server/games/index.ts';
import { hit } from '#lib/server/ratelimit.ts';
import { closedForRestart } from '#lib/server/restart.ts';
import { settings } from '#lib/server/settings.ts';
import { site } from '#lib/server/site.ts';
import type { RequestEvent, RequestHandler } from './$types';

/**
 * The player's Lost Monkey island (Polaris' /api/lostmonkey): GET answers it, POST { action, ... } acts and answers it
 * again (create {colour, name}, colour {colour}, harvest {tree}, feed, wash, tv, sleep, wake, bananas {count}, build,
 * launch, play {game}, score {score}). A refused action answers 409 { refused: code }.
 */
const NO_STORE = { 'cache-control': 'no-store' };

/** Where the page finds the badge pictures and the furni icons. */
const pictures = async () => ({ badgesPath: (await site()).badgesPath, furniIcons: (await settings()).get('furniture_icons_path') ?? '' });

const player = async (event: RequestEvent) => {
	if (!(await gamesOn())) error(404);
	const user = event.locals.user;
	if (!user) error(401);
	// The island is asked every 20 seconds and clicked now and then: far below this.
	if (!hit(`lostmonkey:${user.id}`, 120, 60_000)) error(429);
	return user;
};

export const GET: RequestHandler = async (event) => {
	const user = await player(event);
	return json({ ...(await lostMonkeyIslands.view(user.id, Date.now())), ...(await pictures()) }, { headers: NO_STORE });
};

export const POST: RequestHandler = async (event) => {
	const user = await player(event);

	// Only this site's own pages may play: the browser always sends Origin on a POST.
	if (event.request.headers.get('origin') !== new URL(env.origin).origin || !event.request.headers.get('content-type')?.startsWith('application/json')) error(403, 'Cross-site requests are not allowed');

	const body = (await event.request.json().catch(() => null)) as Record<string, unknown> | null;
	const action = LOSTMONKEY_ACTIONS.find((each) => each === body?.action);
	if (!body || !action) error(400);
	// The island itself is saved; a game on it would be lost with its score. (Choosing the monkey is 'create' too: no game.)
	if (action === 'play' && closedForRestart(action)) return json({ refused: 'restarting' }, { status: 409, headers: NO_STORE });

	try {
		return json({ ...(await lostMonkeyIslands.act(user.id, action, body, Date.now())), ...(await pictures()) }, { headers: NO_STORE });
	} catch (refused) {
		if (!(refused instanceof LostMonkeyRefusal)) throw refused;
		return json({ refused: refused.code }, { status: 409, headers: NO_STORE });
	}
};
