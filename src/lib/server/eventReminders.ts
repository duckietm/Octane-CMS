import { sql } from 'kysely';
import { db } from './database';
import { translate } from './i18n/translate';
import { announceSeasons, awardSeasonPrizes } from './battlePass';
import { announceEvents } from './discordEvents';
import { pruneSessions } from './auth/session';
import { pruneRadio, radioMinute } from './radio';
import { alertUser } from './rcon';
import { expireTimedRanks } from './housekeeping/rankChanges';

/**
 * "Remind me" on an event (the event calendar): when the event starts, the player gets an alert in the game (RCON
 * alertuser; a player who is not online then simply misses it). Reminders are only for published events that have
 * not started, at most MAX per player.
 */
export const MAX_REMINDERS = 50;

/** How early before the start the alert goes out, and how late it may still go (after a restart, say). */
const LEAD_MS = 5 * 60_000;
const LATE_MS = 30 * 60_000;

/** The events this player asked to be reminded of (that have not started yet). */
export const reminderIds = async (userId: number, now = new Date()): Promise<number[]> =>
	db()
		.selectFrom('octane_cms_event_reminders as r')
		.innerJoin('octane_cms_events as e', 'e.id', 'r.event_id')
		.select('r.event_id')
		.where('r.user_id', '=', userId)
		.where('e.starts_at', '>', now)
		.execute()
		.then((rows) => rows.map((row) => Number(row.event_id)))
		.catch(() => []);

/** Turns the reminder on or off; 'unknown' for an event that is not published or already started, 'full' at MAX. */
export const toggleReminder = async (userId: number, eventId: number, locale: string, now = new Date()): Promise<'on' | 'off' | 'unknown' | 'full'> => {
	const event = await db().selectFrom('octane_cms_events').select('id').where('id', '=', eventId).where('published', '=', 1).where('starts_at', '>', now).executeTakeFirst();
	if (!event) return 'unknown';

	const removed = await db().deleteFrom('octane_cms_event_reminders').where('event_id', '=', eventId).where('user_id', '=', userId).executeTakeFirst();
	if (Number(removed.numDeletedRows) > 0) return 'off';

	if ((await reminderIds(userId, now)).length >= MAX_REMINDERS) return 'full';
	await db().insertInto('octane_cms_event_reminders').values({ event_id: eventId, user_id: userId, locale: locale.slice(0, 10) }).ignore().execute();
	return 'on';
};

/** The alert's text, in the player's language. */
export const reminderText = (locale: string, title: string, minutes: number): string =>
	minutes > 0 ? translate(locale, 'Event reminder: ":title" starts in :minutes minutes!', { title, minutes }) : translate(locale, 'Event reminder: ":title" starts now!', { title });

/** Sends the reminders that are due (an event starting within five minutes, or started less than 30 minutes ago). */
export const sendDueReminders = async (now = new Date()): Promise<number> => {
	const rows = await db()
		.selectFrom('octane_cms_event_reminders as r')
		.innerJoin('octane_cms_events as e', 'e.id', 'r.event_id')
		.select(['r.event_id', 'r.user_id', 'r.locale', 'e.title', 'e.starts_at'])
		.where('r.sent_at', 'is', null)
		.where('e.published', '=', 1)
		.where('e.starts_at', '<=', new Date(now.getTime() + LEAD_MS))
		.where('e.starts_at', '>', new Date(now.getTime() - LATE_MS))
		.limit(500)
		.execute();
	if (!rows.length) return 0;

	// Marked first, so two servers (or a slow emulator) never send one twice.
	for (const row of rows) {
		const claimed = await db().updateTable('octane_cms_event_reminders').set({ sent_at: now }).where('event_id', '=', row.event_id).where('user_id', '=', row.user_id).where('sent_at', 'is', null).executeTakeFirst();
		if (Number(claimed.numUpdatedRows) === 0) continue;
		const minutes = Math.max(0, Math.round((new Date(row.starts_at).getTime() - now.getTime()) / 60_000));
		await alertUser(Number(row.user_id), reminderText(row.locale, row.title, minutes));
	}
	return rows.length;
};

/** Reminders of events that ended long ago are no longer needed. */
export const pruneReminders = async (now = new Date()): Promise<void> => {
	await sql`DELETE r FROM octane_cms_event_reminders r LEFT JOIN octane_cms_events e ON e.id = r.event_id
		WHERE e.id IS NULL OR e.starts_at < ${new Date(now.getTime() - 7 * 86_400_000)}`.execute(db());
};

let timer: ReturnType<typeof setInterval> | null = null;

/** Checks every minute for due reminders, Discord announcements, battle pass prizes, the radio's live shows and timed ranks that ran out (started once, from the server's init). */
export const startReminderTimer = (): void => {
	if (timer) return;
	let ticks = 0;
	timer = setInterval(() => {
		sendDueReminders()
			.then(() => (++ticks % 60 === 0 ? Promise.all([pruneReminders().then(pruneRadio), pruneSessions()]) : undefined))
			.catch((error) => console.error('[octane-cms] event reminders failed:', (error as Error).message));
		announceEvents().catch((error) => console.error('[octane-cms] Discord event announcements failed:', (error as Error).message));
		awardSeasonPrizes().catch((error) => console.error('[octane-cms] battle pass prizes failed:', (error as Error).message));
		radioMinute().catch((error) => console.error('[octane-cms] the live radio failed:', (error as Error).message));
		expireTimedRanks().catch((error) => console.error('[octane-cms] timed ranks failed:', (error as Error).message));
	}, 60_000);
	timer.unref?.();
};
