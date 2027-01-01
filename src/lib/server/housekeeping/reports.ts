import { sql } from 'kysely';
import { db } from '../database';
import { RconError, RconOutcomeUnknownError, RconUnreachableError, sendCommand } from '../rcon';

/**
 * Housekeeping → Reports: the calls for help players send from the game (support_tickets), with what staff need to
 * judge one: the room chat around it, earlier reports against the same player and their bans (the private messages
 * between the two are read on purpose, see readConversation).
 *
 * A report's state belongs to the game: Polaris loads open reports into memory at start and writes each back when a
 * moderator acts on it, so the website never writes support_tickets. Taking, releasing and closing go through the
 * running emulator (RCON `housekeeping`: ticket.pick / ticket.release / ticket.close), which updates the mod tool and
 * the database itself; while it cannot be reached, the buttons say so instead of acting.
 */

export const PER_PAGE = 25;
const ROOM_BEFORE_S = 10 * 60;
const ROOM_AFTER_S = 2 * 60;
const PRIVATE_WINDOW_S = 24 * 60 * 60;

export type ReportState = 'open' | 'picked' | 'closed';
const STATE_CODE: Record<ReportState, number> = {
	closed: 0,
	open: 1,
	picked: 2
};
const stateOf = (code: number): ReportState => (code === 1 ? 'open' : code === 2 ? 'picked' : 'closed');

export const readReportState = (value: string | null): ReportState => (value === 'picked' || value === 'closed' ? value : 'open');

/** The game's ticket type, as staff tell them apart. */
export const reportKind = (type: number): 'chat' | 'im' | 'room' | 'panic' | 'forum' | 'photo' | 'other' => {
	if (type === 4 || type === 6) return 'im';
	if (type === 7) return 'room';
	if (type === 8) return 'panic';
	if (type === 11 || type === 12 || type === 13) return 'forum';
	if (type === 14) return 'photo';
	if (type === 1 || type === 2 || type === 3) return 'chat';
	return 'other';
};

const reportBase = () =>
	db()
		.selectFrom('support_tickets as r')
		.leftJoin('users as s', 's.id', 'r.sender_id')
		.leftJoin('users as p', 'p.id', 'r.reported_id')
		.leftJoin('users as m', 'm.id', 'r.mod_id')
		.leftJoin('support_cfh_topics as tp', 'tp.id', 'r.category')
		.select([
			'r.id',
			'r.state',
			'r.type',
			'r.timestamp',
			'r.sender_id',
			'r.reported_id',
			'r.room_id',
			'r.mod_id',
			'r.issue',
			's.username as sender',
			'p.username as reported',
			'm.username as moderator',
			'tp.name_internal as topic'
		]);

type ReportRow = Awaited<ReturnType<ReturnType<typeof reportBase>['execute']>>[number];

const shape = (row: ReportRow) => ({
	id: row.id,
	state: stateOf(row.state),
	kind: reportKind(row.type),
	at: new Date(row.timestamp * 1000).toISOString(),
	sender: { id: row.sender_id, name: row.sender },
	reported: row.reported_id > 0 ? { id: row.reported_id, name: row.reported } : null,
	moderator: row.mod_id > 0 ? { id: row.mod_id, name: row.moderator } : null,
	roomId: row.room_id > 0 ? row.room_id : null,
	topic: row.topic,
	issue: row.issue
});

export const reportQueue = async (state: ReportState, page: number) => {
	const [rows, counts] = await Promise.all([
		reportBase()
			.where('r.state', '=', STATE_CODE[state])
			.orderBy('r.id', state === 'closed' ? 'desc' : 'asc')
			.limit(PER_PAGE + 1)
			.offset((page - 1) * PER_PAGE)
			.execute(),
		db()
			.selectFrom('support_tickets')
			.select(['state', (eb) => eb.fn.countAll<number>().as('n')])
			.groupBy('state')
			.execute()
	]);
	const count = (code: number) => Number(counts.find((c) => c.state === code)?.n ?? 0);
	return {
		rows: rows.slice(0, PER_PAGE).map(shape),
		more: rows.length > PER_PAGE,
		counts: { open: count(1), picked: count(2), closed: count(0) }
	};
};

/** The latest reports a player filed or got, newest first (the player page's Reports tab). */
export const reportsOf = async (userId: number, limit = 25) =>
	(
		await reportBase()
			.where((eb) => eb.or([eb('r.sender_id', '=', userId), eb('r.reported_id', '=', userId)]))
			.orderBy('r.id', 'desc')
			.limit(limit)
			.execute()
	).map((row) => ({ ...shape(row), role: row.sender_id === userId ? ('filed' as const) : ('against' as const) }));

/** One report, the room chat around it, earlier reports against the same player and their bans. */
export const reportDetail = async (id: number) => {
	const row = await reportBase().where('r.id', '=', id).executeTakeFirst();
	if (!row) return null;
	const report = shape(row);
	const [roomChat, earlier, bans] = await Promise.all([
		report.roomId
			? db()
					.selectFrom('chatlogs_room as c')
					.leftJoin('users as u', 'u.id', 'c.user_from_id')
					.select(['c.id', 'c.message', 'c.timestamp', 'c.user_from_id', 'u.username'])
					.where('c.room_id', '=', report.roomId)
					.where('c.timestamp', '>=', row.timestamp - ROOM_BEFORE_S)
					.where('c.timestamp', '<=', row.timestamp + ROOM_AFTER_S)
					// The last lines before the report: in a busy room the first ones would fill the page.
					.orderBy('c.id', 'desc')
					.limit(150)
					.execute()
					.then((lines) => lines.reverse())
			: [],
		report.reported ? reportBase().where('r.reported_id', '=', report.reported.id).where('r.id', '!=', id).orderBy('r.id', 'desc').limit(10).execute() : [],
		report.reported ? db().selectFrom('bans').select(['id', 'type', 'ban_reason', 'timestamp', 'ban_expire']).where('user_id', '=', report.reported.id).orderBy('id', 'desc').limit(5).execute() : []
	]);
	return {
		report,
		roomChat: roomChat.map((line) => ({
			id: line.id,
			at: new Date(line.timestamp * 1000).toISOString(),
			from: line.username ?? `#${line.user_from_id}`,
			// The players in the report stand out in the chat.
			party: line.user_from_id === report.sender.id ? 'sender' : line.user_from_id === report.reported?.id ? 'reported' : null,
			message: line.message
		})),
		earlier: earlier.map(shape),
		bans: bans.map((ban) => ({
			...ban,
			active: ban.ban_expire > Math.floor(Date.now() / 1000)
		}))
	};
};

/**
 * The private messages between the two players around the report, on purpose only: by the same rule as the chat
 * logs, staff never read the messages of their peers or of the ranks above them (`belowRank`; null for the owner).
 */
export const readConversation = async (id: number, belowRank: number | null) => {
	const ticket = await db().selectFrom('support_tickets').select(['sender_id', 'reported_id', 'timestamp']).where('id', '=', id).executeTakeFirst();
	if (!ticket || ticket.reported_id <= 0) return { ok: false as const, reason: 'none' as const };
	const ranks = await db().selectFrom('users').select(['id', 'rank']).where('id', 'in', [ticket.sender_id, ticket.reported_id]).execute();
	if (belowRank !== null && ranks.some((r) => r.rank >= belowRank)) return { ok: false as const, reason: 'rank' as const };
	const lines = await db()
		.selectFrom('chatlogs_private as c')
		.leftJoin('users as f', 'f.id', 'c.user_from_id')
		.select(['c.id', 'c.message', 'c.timestamp', 'f.username as from_name'])
		.where((eb) =>
			eb.or([
				eb.and([eb('c.user_from_id', '=', ticket.sender_id), eb('c.user_to_id', '=', ticket.reported_id)]),
				eb.and([eb('c.user_from_id', '=', ticket.reported_id), eb('c.user_to_id', '=', ticket.sender_id)])
			])
		)
		.where('c.timestamp', '>=', ticket.timestamp - PRIVATE_WINDOW_S)
		.where('c.timestamp', '<=', ticket.timestamp + ROOM_AFTER_S)
		.orderBy('c.id', 'desc')
		.limit(200)
		.execute();
	lines.reverse();
	return {
		ok: true as const,
		lines: lines.map((l) => ({
			id: l.id,
			at: new Date(l.timestamp * 1000).toISOString(),
			from: l.from_name ?? '?',
			message: l.message
		}))
	};
};

export type ReportVerdict = 'resolved' | 'useless' | 'abusive';
export type ReportActionResult = 'done' | 'unreachable' | 'refused' | 'unknown';

/**
 * Acts on a report through the running emulator. "unknown": the emulator may or may not have done it (the answer
 * got lost), so the page says to look again rather than to retry blindly.
 */
export const reportAction = async (
	action: { kind: 'take'; id: number; moderatorId: number } | { kind: 'release'; id: number } | { kind: 'close'; id: number; verdict: ReportVerdict }
): Promise<ReportActionResult> => {
	const data =
		action.kind === 'take'
			? {
					action: 'ticket.pick',
					ticket_id: action.id,
					user_id: action.moderatorId
				}
			: action.kind === 'release'
				? { action: 'ticket.release', ticket_id: action.id }
				: {
						action: 'ticket.close',
						ticket_id: action.id,
						resolution: action.verdict
					};
	try {
		const response = await sendCommand('housekeeping', data);
		return response.status === 0 ? 'done' : 'refused';
	} catch (error) {
		if (error instanceof RconUnreachableError) return 'unreachable';
		if (error instanceof RconOutcomeUnknownError) return 'unknown';
		if (error instanceof RconError) return 'refused';
		// Could not connect at all (refused, timed out): the emulator is not reachable.
		return 'unreachable';
	}
};

/** Open reports, for the dashboard's "Needs your attention". */
export const openReports = async (): Promise<number> => {
	const row = await sql<{
		n: number;
	}>`SELECT COUNT(*) AS n FROM support_tickets WHERE state = 1`.execute(db());
	return Number(row.rows[0]?.n ?? 0);
};
