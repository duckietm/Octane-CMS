import { error, json } from "@sveltejs/kit";
import { FASTFOOD_ACTIONS } from "#lib/games/fastFood.ts";
import { env } from "#lib/server/env.ts";
import { db } from "#lib/server/database.ts";
import { FastFoodRefusal } from "#lib/server/games/fastFood.ts";
import { fastFoodTables, gamesOn } from "#lib/server/games/index.ts";
import { hit } from "#lib/server/ratelimit.ts";
import type { RequestEvent, RequestHandler } from "./$types";

/**
 * Fast Food for the browser (Polaris' /api/fastfood): GET answers how the player's game stands (asked about seven
 * times a second while playing), POST { action, gameId?, rules?, elapsed? } acts and answers the same. A refused
 * action answers 409 { refused: code }. Everything is decided on the server.
 */
const NO_STORE = { "cache-control": "no-store" };

const player = async (event: RequestEvent) => {
  if (!(await gamesOn())) error(404);
  const user = event.locals.user;
  if (!user) error(401);
  // Far above what the game itself asks (about 7 a second, and the moves), far below what a script would send.
  if (!hit(`fastfood:${user.id}`, 900, 60_000)) error(429);
  return user;
};

/** The look is read when a player sits down, not on every question. */
const looks = new Map<number, { look: string; at: number }>();
const lookOf = async (userId: number): Promise<string> => {
  const known = looks.get(userId);
  if (known && Date.now() - known.at < 60_000) return known.look;
  const look =
    (
      await db()
        .selectFrom("users")
        .select("look")
        .where("id", "=", userId)
        .executeTakeFirst()
    )?.look ?? "";
  if (looks.size > 5000) looks.clear();
  looks.set(userId, { look, at: Date.now() });
  return look;
};

export const GET: RequestHandler = async (event) => {
  const user = await player(event);
  return json(
    fastFoodTables.view(
      { id: user.id, name: user.username, look: "" },
      Date.now(),
    ),
    { headers: NO_STORE },
  );
};

export const POST: RequestHandler = async (event) => {
  const user = await player(event);

  // Only this site's own pages may play: the browser always sends Origin on a POST.
  if (
    event.request.headers.get("origin") !== new URL(env.origin).origin ||
    !event.request.headers.get("content-type")?.startsWith("application/json")
  )
    error(403, "Cross-site requests are not allowed");

  const body = (await event.request.json().catch(() => null)) as {
    action?: unknown;
    gameId?: unknown;
    rules?: unknown;
    elapsed?: unknown;
  } | null;
  const action = FASTFOOD_ACTIONS.find((each) => each === body?.action);
  if (!action) error(400);

  try {
    const seat = {
      id: user.id,
      name: user.username,
      look:
        action === "create" || action === "join" ? await lookOf(user.id) : "",
    };
    return json(
      fastFoodTables.act(
        seat,
        action,
        { gameId: body?.gameId, rules: body?.rules, elapsed: body?.elapsed },
        Date.now(),
      ),
      { headers: NO_STORE },
    );
  } catch (refused) {
    if (!(refused instanceof FastFoodRefusal)) throw refused;
    return json({ refused: refused.code }, { status: 409, headers: NO_STORE });
  }
};
