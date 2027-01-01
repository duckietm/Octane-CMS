import { sql } from 'kysely';
import { db } from '../database';
import { BADGE_CODE, giveBadge } from './hotelBadges';
import { changeCurrency, hotelCurrencies, MAX_CHANGE, WalletError } from './wallet';
import { storedUserName } from '../userNames';

/**
 * Housekeeping → Event prizes: what each finishing position of an event wins, and handing it to the winners.
 *
 * A prize is a list of parts, each an amount of any hotel currency (credits, duckets, diamonds, seasonal ones) or a
 * badge. Naming a winner writes the winner row first (one per position, one per player: a second click or a second
 * staff member cannot pay twice), with the prize as it is then, and hands over each part: through the emulator when it
 * answers, else in the database for an offline player (changeCurrency, giveBadge). A part that did not arrive is kept
 * in `missed` and can be handed over again later; taking a winner off does not take the prize back.
 */

export const MAX_POSITIONS = 10;
export const MAX_PARTS = 5;

export type PrizePart = { kind: 'currency'; type: number; amount: number } | { kind: 'badge'; code: string };

export const partKey = (part: PrizePart) => (part.kind === 'badge' ? `badge:${part.code}` : `currency:${part.type}`);

/** Recent and coming events, with how many positions have a prize and how many winners were named. */
export const prizeEvents = async () =>
	(
		await sql<{ id: number; title: string; starts_at: Date; published: number; positions: number; winners: number }>`
			SELECT e.id, e.title, e.starts_at, e.published,
				(SELECT COUNT(DISTINCT p.position) FROM octane_cms_event_prizes p WHERE p.event_id = e.id) AS positions,
				(SELECT COUNT(*) FROM octane_cms_event_winners w WHERE w.event_id = e.id) AS winners
			FROM octane_cms_events e WHERE e.starts_at >= NOW() - INTERVAL 120 DAY ORDER BY e.starts_at DESC LIMIT 100`.execute(db())
	).rows.map((row) => ({ id: Number(row.id), title: row.title, startsAt: row.starts_at.toISOString(), published: Number(row.published) === 1, positions: Number(row.positions), winners: Number(row.winners) }));

const parseParts = (json: string): PrizePart[] => {
	try {
		const value = JSON.parse(json);
		return Array.isArray(value) ? value : [];
	} catch {
		return [];
	}
};

export const eventPrizes = async (eventId: number) => {
	const event = await db().selectFrom('octane_cms_events').select(['id', 'title', 'starts_at', 'ends_at']).where('id', '=', eventId).executeTakeFirst();
	if (!event) return null;
	const [rows, winners, currencies] = await Promise.all([
		db().selectFrom('octane_cms_event_prizes').selectAll().where('event_id', '=', eventId).orderBy('position').orderBy('id').execute(),
		sql<{ id: number; position: number; user_id: number; username: string | null; prize: string; missed: string; awarded_by: number; by_name: string | null; created_at: Date }>`
			SELECT w.id, w.position, w.user_id, u.username, w.prize, w.missed, w.awarded_by, s.username AS by_name, w.created_at
			FROM octane_cms_event_winners w LEFT JOIN users u ON u.id = w.user_id LEFT JOIN users s ON s.id = w.awarded_by
			WHERE w.event_id = ${eventId} ORDER BY w.position`.execute(db()),
		hotelCurrencies()
	]);
	const positions = new Map<number, PrizePart[]>();
	for (const row of rows) {
		const part: PrizePart = row.badge_code ? { kind: 'badge', code: row.badge_code } : { kind: 'currency', type: Number(row.currency_type ?? -1), amount: Number(row.amount) };
		positions.set(row.position, [...(positions.get(row.position) ?? []), part]);
	}
	return {
		event: { id: Number(event.id), title: event.title, startsAt: event.starts_at.toISOString(), ended: (event.ends_at ?? event.starts_at).getTime() < Date.now() },
		prizes: [...positions].map(([position, parts]) => ({ position, parts })),
		winners: winners.rows.map((w) => ({
			id: Number(w.id),
			position: Number(w.position),
			user: { id: Number(w.user_id), name: w.username },
			prize: parseParts(w.prize),
			missed: parseParts(w.missed),
			by: w.by_name,
			at: w.created_at.toISOString()
		})),
		currencies
	};
};

/**
 * Reads the prize form: for each position 1..MAX_POSITIONS, up to MAX_PARTS parts named p<position>_<n>_kind
 * ("currency type" as a number, or "badge"), p<position>_<n>_value (amount or badge code). Empty parts are skipped.
 */
export const readPrizes = (form: FormData, currencyTypes: readonly number[]): Map<number, PrizePart[]> | { error: string; position: number } => {
	const prizes = new Map<number, PrizePart[]>();
	for (let position = 1; position <= MAX_POSITIONS; position++) {
		const parts: PrizePart[] = [];
		for (let n = 1; n <= MAX_PARTS; n++) {
			const kind = String(form.get(`p${position}_${n}_kind`) ?? '');
			const value = String(form.get(`p${position}_${n}_value`) ?? '').trim();
			if (!kind || !value) continue;
			if (kind === 'badge') {
				if (!BADGE_CODE.test(value)) return { error: 'Position :position: a badge code is up to 32 letters, digits, - or _.', position };
				parts.push({ kind: 'badge', code: value });
				continue;
			}
			const type = Number(kind);
			const amount = Number(value);
			if (!currencyTypes.includes(type)) return { error: 'Position :position: choose a currency from the list.', position };
			if (!Number.isInteger(amount) || amount < 1 || amount > MAX_CHANGE) return { error: 'Position :position: an amount is a whole number from 1 to 1000000.', position };
			parts.push({ kind: 'currency', type, amount });
		}
		const keys = parts.map(partKey);
		if (new Set(keys).size !== keys.length) return { error: 'Position :position: each currency or badge once.', position };
		if (parts.length) prizes.set(position, parts);
	}
	return prizes;
};

export const savePrizes = async (eventId: number, prizes: Map<number, PrizePart[]>) =>
	db()
		.transaction()
		.execute(async (trx) => {
			await trx.deleteFrom('octane_cms_event_prizes').where('event_id', '=', eventId).execute();
			const rows = [...prizes].flatMap(([position, parts]) =>
				parts.map((part) => ({
					event_id: eventId,
					position,
					currency_type: part.kind === 'currency' ? part.type : null,
					amount: part.kind === 'currency' ? part.amount : 0,
					badge_code: part.kind === 'badge' ? part.code : null
				}))
			);
			if (rows.length) await trx.insertInto('octane_cms_event_prizes').values(rows).execute();
		});

/** Hands over each part; returns the parts that did not arrive (with why, for staff). */
export const deliver = async (userId: number, parts: PrizePart[]): Promise<{ missed: PrizePart[]; reasons: string[] }> => {
	const missed: PrizePart[] = [];
	const reasons: string[] = [];
	for (const part of parts) {
		try {
			if (part.kind === 'badge') await giveBadge(userId, part.code);
			else await changeCurrency(userId, part.type, part.amount);
		} catch (error) {
			missed.push(part);
			reasons.push(error instanceof WalletError ? error.message : 'The emulator refused it.');
		}
	}
	return { missed, reasons };
};

export type AwardResult = { result: 'done'; missed: PrizePart[]; reasons: string[] } | { result: 'noPrize' | 'positionTaken' | 'alreadyWon' | 'noPlayer' | 'self' };

export const awardWinner = async (eventId: number, position: number, username: string, staff: { id: number; owner: boolean }): Promise<AwardResult> => {
	const player = await db().selectFrom('users').select('id').where('username', '=', await storedUserName(username)).executeTakeFirst();
	if (!player) return { result: 'noPlayer' };
	// As with every other gift: nobody but the owner hands one to themselves.
	if (player.id === staff.id && !staff.owner) return { result: 'self' };
	const data = await eventPrizes(eventId);
	const parts = data?.prizes.find((p) => p.position === position)?.parts;
	if (!parts?.length) return { result: 'noPrize' };
	try {
		await db().insertInto('octane_cms_event_winners').values({ event_id: eventId, position, user_id: player.id, prize: JSON.stringify(parts), missed: JSON.stringify(parts), awarded_by: staff.id }).execute();
	} catch (error) {
		if ((error as { code?: string }).code !== 'ER_DUP_ENTRY') throw error;
		const taken = await db().selectFrom('octane_cms_event_winners').select('user_id').where('event_id', '=', eventId).where('position', '=', position).executeTakeFirst();
		return { result: taken ? 'positionTaken' : 'alreadyWon' };
	}
	// Until each part is handed over the row says it is missing: a crash halfway leaves it to hand over again.
	const outcome = await deliver(player.id, parts);
	await db().updateTable('octane_cms_event_winners').set({ missed: JSON.stringify(outcome.missed) }).where('event_id', '=', eventId).where('position', '=', position).execute();
	return { result: 'done', ...outcome };
};

/** Hands over again what did not arrive; the row is claimed (missed emptied) first, so two clicks do not pay twice. */
export const retryMissed = async (winnerId: number): Promise<{ missed: PrizePart[]; reasons: string[] } | null> => {
	const row = await db().selectFrom('octane_cms_event_winners').select(['user_id', 'missed']).where('id', '=', winnerId).executeTakeFirst();
	const parts = row ? parseParts(row.missed) : [];
	if (!row || parts.length === 0) return null;
	const claimed = await db().updateTable('octane_cms_event_winners').set({ missed: '[]' }).where('id', '=', winnerId).where('missed', '=', row.missed).executeTakeFirst();
	if (Number(claimed.numUpdatedRows) === 0) return null;
	const outcome = await deliver(row.user_id, parts);
	if (outcome.missed.length) await db().updateTable('octane_cms_event_winners').set({ missed: JSON.stringify(outcome.missed) }).where('id', '=', winnerId).execute();
	return outcome;
};

/** Takes a winner off the list (the position is free again); what they were given stays theirs. */
export const removeWinner = async (winnerId: number) => Number((await db().deleteFrom('octane_cms_event_winners').where('id', '=', winnerId).executeTakeFirst()).numDeletedRows) > 0;
