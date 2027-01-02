import { sql } from 'kysely';
import { occurrences, type Repeat } from '#lib/radioSchedule.ts';
import { containsFilteredWord } from './auth/registration';
import type { SessionUser } from './auth/types';
import { db } from './database';
import { absolute, IMAGE, isDiscordWebhook, post, stamp } from './discordEvents';
import { env } from './env';
import { canUse } from './housekeeping/access';
import { translate } from './i18n/translate';
import { forget, memo } from './memo';
import { hasPermission } from './permissions';
import { settings } from './settings';
import { themeValues } from './themeSettings';
import { themeName } from '#lib/theme.ts';

/**
 * The hotel radio: the stations, the DJs' schedule and the live broadcasts. The sound itself never passes this site:
 * a station is a stream (Icecast, Shoutcast, AzuraCast) the browser plays, and a DJ sends to that stream with their
 * own program. What is kept here is who is on the air, on which station, and what the listeners ask for.
 */
export interface RadioStation {
	id: number;
	name: string;
	genre: string | null;
	/** The sound stream, played by the browser itself. */
	url: string;
	logo: string | null;
	/** always: 24 hours a day; live: a DJ's stream, there only while a show on it runs. */
	kind: 'always' | 'live';
}

/** Changes in the housekeeping show at once here, and within this time on another server process. */
const KEEP_MS = 10_000;
/** After any change to the radio (housekeeping, the DJ desk). */
export const forgetRadio = (): void => forget('radio:');

/** Every station that is switched on, in the staff's order: the live streams too, whether they are in the air or not. */
export const allStations = (): Promise<RadioStation[]> =>
	memo('radio:stations', KEEP_MS, async () => (await sql<RadioStation>`SELECT id, name, genre, url, logo, kind FROM octane_cms_radio_stations WHERE enabled = 1 ORDER BY sort_order, id LIMIT 100`.execute(db())).rows.map((row) => ({ ...row, id: Number(row.id) })));

/** Whether the theme in use has the radio on the website (Theme settings → Radio; simple-theme has none). */
export const radioOnSite = async (): Promise<boolean> => (await themeValues())[themeName]?.radio === '1';

/* ------------------------------------------------------------------ the schedule */
interface ShowRow {
	id: number;
	title: string;
	description: string | null;
	dj: string | null;
	look: string | null;
	station_id: number;
	image: string | null;
	starts_at: Date;
	minutes: number;
	repeats: Repeat;
	automatic: number;
}

const shows = (): Promise<ShowRow[]> =>
	memo('radio:shows', KEEP_MS, async () =>
		(
			await sql<ShowRow>`SELECT s.id, s.title, s.description, s.dj, u.look, s.station_id, s.image, s.starts_at, s.minutes, s.repeats, s.automatic
				FROM octane_cms_radio_shows s INNER JOIN octane_cms_radio_stations st ON st.id = s.station_id AND st.enabled = 1
				LEFT JOIN users u ON u.username = s.dj WHERE s.enabled = 1
					AND (s.repeats <> 'once' OR s.starts_at > ${new Date(Date.now() - 2 * 86_400_000)}) ORDER BY s.starts_at, s.id LIMIT 500`.execute(db())
		).rows
	);

export interface ScheduledShow {
	id: number;
	title: string;
	description: string;
	dj: string | null;
	/** The DJ's figure, for their avatar. */
	look: string | null;
	image: string | null;
	stationId: number;
	/** ISO times. */
	startsAt: string;
	endsAt: string;
}

const toShow = (show: ShowRow, run: { start: Date; end: Date }): ScheduledShow => ({
	id: Number(show.id),
	title: show.title,
	description: show.description ?? '',
	dj: show.dj,
	look: show.look,
	image: show.image && IMAGE.test(show.image) ? show.image : null,
	stationId: Number(show.station_id),
	startsAt: run.start.toISOString(),
	endsAt: run.end.toISOString()
});

/** The shows of the coming days, the one on now first. */
export const schedule = async (days = 7, now = new Date()): Promise<ScheduledShow[]> => {
	const until = new Date(now.getTime() + days * 86_400_000);
	return (await shows())
		.flatMap((show) => occurrences({ startsAt: show.starts_at, minutes: show.minutes, repeats: show.repeats }, now, until).map((run) => toShow(show, run)))
		.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
};

/* ------------------------------------------------------------------ on the air */
export interface LiveBroadcast {
	id: number;
	title: string;
	dj: string | null;
	look: string | null;
	image: string | null;
	stationId: number;
	startedAt: string;
	endsAt: string;
	likes: number;
	/** Of the player who asks (forPlayer): whether they gave it a heart, and whether it is their own show, which takes none of them. */
	liked?: boolean;
	own?: boolean;
}

interface BroadcastRow {
	id: number;
	title: string;
	dj: string | null;
	user_id: number | null;
	look: string | null;
	image: string | null;
	station_id: number;
	started_at: Date;
	ends_at: Date;
	likes: number;
}

const running = async (now: Date): Promise<BroadcastRow | null> =>
	(
		await sql<BroadcastRow>`SELECT b.id, b.title, b.dj, b.user_id, u.look, b.image, b.station_id, b.started_at, b.ends_at,
				(SELECT COUNT(*) FROM octane_cms_radio_likes l WHERE l.broadcast_id = b.id) AS likes
			FROM octane_cms_radio_broadcasts b INNER JOIN octane_cms_radio_stations st ON st.id = b.station_id AND st.enabled = 1
			LEFT JOIN users u ON u.username = b.dj
			WHERE b.ended_at IS NULL AND b.ends_at > ${now} ORDER BY b.id DESC LIMIT 1`.execute(db())
	).rows[0] ?? null;

/**
 * Who is live now: a DJ who pressed "Go live", else a show of the schedule that goes live by itself. Such a show gets
 * its broadcast the first time anyone (or the server's clock) looks, once: its key is the show and its start.
 */
export const currentBroadcast = async (now = new Date()): Promise<BroadcastRow | null> => {
	const live = await running(now);
	if (live) return live;

	for (const show of await shows()) {
		if (!show.automatic) continue;
		const run = occurrences({ startsAt: show.starts_at, minutes: show.minutes, repeats: show.repeats }, now, new Date(now.getTime() + 1))[0];
		if (!run) continue;
		// Already there and not ended: staff made the show longer while it was on.
		await sql`INSERT IGNORE INTO octane_cms_radio_broadcasts (occurrence, user_id, dj, title, image, station_id, started_at, ends_at)
			VALUES (${`${show.id}:${Math.floor(run.start.getTime() / 1000)}`}, (SELECT id FROM users WHERE username = ${show.dj} LIMIT 1), ${show.dj}, ${show.title}, ${show.image}, ${show.station_id}, ${run.start}, ${run.end})
			ON DUPLICATE KEY UPDATE ends_at = IF(ended_at IS NULL, VALUES(ends_at), ends_at)`.execute(db());
		// None: a DJ or staff member ended it early, so it stays off.
		const started = await running(now);
		if (started) return started;
	}
	return null;
};

/**
 * The live streams that are in the players now: the one a DJ is live on, and those with a show of the schedule running.
 * A show whose DJ already ended the broadcast is over, whatever the schedule says.
 */
export const openStreams = (planned: { stationId: number; start: Date }[], ended: { stationId: number; at: Date }[], liveOn: number | null): Set<number> =>
	new Set([...(liveOn === null ? [] : [liveOn]), ...planned.filter((show) => !ended.some((each) => each.stationId === show.stationId && each.at >= show.start)).map((show) => show.stationId)]);

const stationsNow = async (now: Date, liveOn: number | null): Promise<RadioStation[]> => {
	const all = await allStations();
	if (!all.some((station) => station.kind === 'live')) return all;
	const planned = (await shows()).flatMap((show) => occurrences({ startsAt: show.starts_at, minutes: show.minutes, repeats: show.repeats }, now, new Date(now.getTime() + 1)).map((run) => ({ stationId: Number(show.station_id), start: run.start })));
	const ended = planned.length
		? (await sql<{ station_id: number; ended_at: Date }>`SELECT station_id, ended_at FROM octane_cms_radio_broadcasts WHERE ended_at >= ${new Date(Math.min(...planned.map((show) => show.start.getTime())))}`.execute(db())).rows.map((row) => ({ stationId: Number(row.station_id), at: row.ended_at }))
		: [];
	const open = openStreams(planned, ended, liveOn);
	return all.filter((station) => station.kind !== 'live' || open.has(station.id));
};

export interface RadioNow {
	live: LiveBroadcast | null;
	next: ScheduledShow | null;
	/** What can be chosen in the players now. */
	stations: RadioStation[];
}

/** What the players show: the stations of this moment, the broadcast on now and the next show of the schedule. */
export const radioNow = (): Promise<RadioNow> =>
	memo('radio:now', KEEP_MS, async () => {
		const now = new Date();
		const [row, planned] = await Promise.all([currentBroadcast(now), schedule(7, now)]);
		return {
			live: row && { id: Number(row.id), title: row.title, dj: row.dj, look: row.look, image: row.image && IMAGE.test(row.image) ? row.image : null, stationId: Number(row.station_id), startedAt: row.started_at.toISOString(), endsAt: row.ends_at.toISOString(), likes: Number(row.likes) },
			next: planned.find((show) => new Date(show.startsAt) > now) ?? null,
			stations: await stationsNow(now, row && Number(row.station_id))
		};
	});

/** The same for one player: whether they gave the broadcast a heart (after a reload the next press took it back). */
export const forPlayer = async (now: RadioNow, user: SessionUser): Promise<RadioNow> => {
	if (!now.live) return now;
	const liked = await sql`SELECT 1 FROM octane_cms_radio_likes WHERE broadcast_id = ${now.live.id} AND user_id = ${user.id}`.execute(db());
	return { ...now, live: { ...now.live, liked: liked.rows.length > 0, own: now.live.dj?.toLowerCase() === user.username.toLowerCase() } };
};

/**
 * The radio for the players: what is on now and whether it starts by itself; null when the hotel has no station at all.
 * A radio that can not be read never keeps a player out.
 */
const playerRadio = async (): Promise<{ autostart: boolean; now: RadioNow; all: RadioStation[] } | null> => {
	try {
		const all = await allStations();
		return all.length > 0 ? { autostart: (await settings()).get('radio_autostart') !== '0', now: await radioNow(), all } : null;
	} catch (cause) {
		console.error('[octane-cms] the radio could not be read:', (cause as Error).message);
		return null;
	}
};

/** The radio over the game: every station, a live stream that is not on yet without its address (the player asks for it). */
export const hotelRadio = async () => {
	const radio = await playerRadio();
	if (!radio) return null;
	const open = new Set(radio.now.stations.map((station) => station.id));
	return { autostart: radio.autostart, stations: radio.all.map((station) => ({ ...station, on: open.has(station.id), url: open.has(station.id) ? station.url : '' })) };
};

/** The radio of the website for a player; null when there is none. */
export const siteRadio = async (user: SessionUser) => {
	if (!(await radioOnSite())) return null;
	const radio = await playerRadio();
	return radio && { autostart: radio.autostart, now: await forPlayer(radio.now, user).catch(() => radio.now) };
};

/* ------------------------------------------------------------------ the DJ desk */
/** Staff who manage the community (they may end or take over any broadcast). */
export const isRadioStaff = (user: SessionUser | null): Promise<boolean> => canUse(user, 'community');
/** Who has the DJ desk: the permission radio_dj, by rank or through a website role (Housekeeping → Website roles). */
export const isDj = async (user: SessionUser | null): Promise<boolean> => user !== null && ((await hasPermission(user, 'radio_dj')) || (await isRadioStaff(user)));

export const MAX_LIVE_MINUTES = 360;

/**
 * Puts a DJ on the air. 'busy' while another DJ is live and this one is not staff. Under a lock, so two DJs who press
 * at the same moment can not both be live.
 */
export const goLive = async (user: SessionUser, wanted: { title: string; stationId: number; minutes: number }, takeOver: boolean): Promise<'live' | 'busy' | 'station'> => {
	const now = new Date();
	const current = await currentBroadcast(now);
	const result = await db().connection().execute(async (connection) => {
		const locked = await sql<{ ok: number | null }>`SELECT GET_LOCK('octane_cms_radio', 10) AS ok`.execute(connection);
		if (Number(locked.rows[0]?.ok) !== 1) return 'busy' as const;
		try {
			const station = await sql`SELECT id FROM octane_cms_radio_stations WHERE id = ${wanted.stationId} AND enabled = 1`.execute(connection);
			if (station.rows.length === 0) return 'station' as const;
			// Not one on a station that was switched off or removed: nobody sees or hears it, and no one could end it.
			const others = await sql<{ id: number }>`SELECT b.id FROM octane_cms_radio_broadcasts b INNER JOIN octane_cms_radio_stations st ON st.id = b.station_id AND st.enabled = 1
				WHERE b.ended_at IS NULL AND b.ends_at > ${now} AND NOT (b.user_id <=> ${user.id})`.execute(connection);
			if (others.rows.length > 0 && !takeOver) return 'busy' as const;
			await sql`UPDATE octane_cms_radio_broadcasts SET ended_at = ${now} WHERE ended_at IS NULL AND ends_at > ${now}`.execute(connection);
			await sql`INSERT INTO octane_cms_radio_broadcasts (user_id, dj, title, image, station_id, started_at, ends_at)
				VALUES (${user.id}, ${user.username}, ${wanted.title}, ${current?.user_id === user.id ? current.image : null}, ${wanted.stationId}, ${now}, ${new Date(now.getTime() + wanted.minutes * 60_000)})`.execute(connection);
			// The DJ goes on under another name or for longer: what the listeners asked them still waits for an answer.
			if (current && Number(current.user_id) === user.id) await sql`UPDATE octane_cms_radio_requests SET broadcast_id = LAST_INSERT_ID() WHERE broadcast_id = ${current.id} AND status = 'new'`.execute(connection);
			return 'live' as const;
		} finally {
			await sql`SELECT RELEASE_LOCK('octane_cms_radio')`.execute(connection);
		}
	});
	forgetRadio();
	return result;
};

/** Ends the broadcast on now: the DJ's own, or any for staff. */
export const endLive = async (user: SessionUser, any: boolean): Promise<boolean> => {
	const now = new Date();
	const ended = await sql`UPDATE octane_cms_radio_broadcasts SET ended_at = ${now} WHERE ended_at IS NULL AND ends_at > ${now} ${any ? sql`` : sql`AND user_id = ${user.id}`}`.execute(db());
	forgetRadio();
	return Number(ended.numAffectedRows ?? 0) > 0;
};

/* ------------------------------------------------------------------ the listeners */
export const REQUEST_KINDS = ['song', 'shoutout'] as const;
export type RequestKind = (typeof REQUEST_KINDS)[number];
export const MAX_REQUEST = 140;
/** Requests of one listener the DJ has not answered yet. */
export const MAX_OPEN = 3;

/** A listener's request to the DJ on the air. */
export const askDj = async (user: SessionUser, kind: string, text: string): Promise<'sent' | 'off' | 'empty' | 'words' | 'full'> => {
	const message = text.replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim();
	if (!message || message.length > MAX_REQUEST || !REQUEST_KINDS.includes(kind as RequestKind)) return 'empty';
	const live = await currentBroadcast();
	if (!live) return 'off';
	if (await containsFilteredWord(message)) return 'words';
	const added = await sql`INSERT INTO octane_cms_radio_requests (broadcast_id, user_id, kind, message)
		SELECT ${live.id}, ${user.id}, ${kind}, ${message} FROM DUAL
		WHERE (SELECT COUNT(*) FROM octane_cms_radio_requests r WHERE r.broadcast_id = ${live.id} AND r.user_id = ${user.id} AND r.status = 'new') < ${MAX_OPEN}`.execute(db());
	return Number(added.numAffectedRows ?? 0) > 0 ? 'sent' : 'full';
};

/** A heart for the broadcast, one per player (again: taken back). DJs can not like their own. */
export const likeBroadcast = async (user: SessionUser): Promise<{ liked: boolean; likes: number } | null> => {
	const live = await currentBroadcast();
	if (!live || Number(live.user_id) === user.id) return null;
	const removed = await sql`DELETE FROM octane_cms_radio_likes WHERE broadcast_id = ${live.id} AND user_id = ${user.id}`.execute(db());
	const liked = Number(removed.numAffectedRows ?? 0) === 0;
	if (liked) await sql`INSERT IGNORE INTO octane_cms_radio_likes (broadcast_id, user_id) VALUES (${live.id}, ${user.id})`.execute(db());
	forget('radio:now');
	return { liked, likes: Math.max(0, Number(live.likes) + (liked ? 1 : -1)) };
};

export interface RadioRequest {
	id: number;
	kind: RequestKind;
	message: string;
	username: string;
	look: string;
	at: string;
}

/** What listeners asked the DJ on the air and is not answered yet, oldest first. */
export const openRequests = async (broadcastId: number): Promise<RadioRequest[]> =>
	(
		await sql<{ id: number; kind: RequestKind; message: string; username: string; look: string; created_at: Date }>`SELECT r.id, r.kind, r.message, u.username, u.look, r.created_at
			FROM octane_cms_radio_requests r INNER JOIN users u ON u.id = r.user_id WHERE r.broadcast_id = ${broadcastId} AND r.status = 'new' ORDER BY r.id LIMIT 100`.execute(db())
	).rows.map((row) => ({ id: Number(row.id), kind: row.kind, message: row.message, username: row.username, look: row.look, at: row.created_at.toISOString() }));

/** The DJ played or dropped a request (only one of the broadcast given). */
export const answerRequest = async (broadcastId: number, id: number, status: 'played' | 'dropped'): Promise<void> => {
	await sql`UPDATE octane_cms_radio_requests SET status = ${status} WHERE id = ${id} AND broadcast_id = ${broadcastId} AND status = 'new'`.execute(db());
};

/* ------------------------------------------------------------------ every minute */
/**
 * The server's clock (eventReminders.ts): shows that go live by themselves start without a visitor, a broadcast is
 * told once on Discord, and requests and hearts of long ago are removed.
 */
export const radioMinute = async (): Promise<void> => {
	const live = await currentBroadcast();
	if (!live) return;

	const values = await settings();
	const webhook = values.get('discord_events_webhook') ?? '';
	if (!isDiscordWebhook(webhook) || values.get('discord_radio_on_live') === '0' || !(await radioOnSite())) return;
	// Told late (after a restart, say): no longer news.
	if (Date.now() - live.started_at.getTime() > 30 * 60_000) return;
	const claimed = await sql`UPDATE octane_cms_radio_broadcasts SET announced_at = NOW() WHERE id = ${live.id} AND announced_at IS NULL`.execute(db());
	if (Number(claimed.numAffectedRows ?? 0) === 0) return;

	const t = (text: string) => translate(env.defaultLocale, text);
	const hotel = values.get('hotel_name') ?? 'Hotel';
	await post(webhook, {
		username: hotel.slice(0, 80) || 'Hotel',
		allowed_mentions: { parse: [] },
		embeds: [
			{
				author: { name: `🔴 ${t('Live on the radio')}` },
				title: live.title.slice(0, 256),
				url: `${env.origin}/community/radio`,
				description: `${live.dj ? `DJ ${live.dj} · ` : ''}${stamp(live.started_at, 't')} – ${stamp(live.ends_at, 't')}`,
				color: 0xff2d78,
				image: live.image && IMAGE.test(live.image) ? { url: absolute(live.image) } : undefined
			}
		]
	});
};

export const pruneRadio = async (): Promise<void> => {
	await sql`DELETE r FROM octane_cms_radio_requests r INNER JOIN octane_cms_radio_broadcasts b ON b.id = r.broadcast_id WHERE b.ends_at < NOW() - INTERVAL 30 DAY`.execute(db());
	await sql`DELETE l FROM octane_cms_radio_likes l INNER JOIN octane_cms_radio_broadcasts b ON b.id = l.broadcast_id WHERE b.ends_at < NOW() - INTERVAL 30 DAY`.execute(db());
};
