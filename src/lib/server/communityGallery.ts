import { sql } from 'kysely';
import { db } from './database';
import { memoPage } from './memo';
import { settings } from './settings';

/** The Room Gallery and the fansites list of the community section. */

export interface GalleryRoom {
	id: number;
	name: string;
	description: string;
	users: number;
	/** The room's navigator thumbnail (setting room_thumbnail_url), or null when the hotel has not set where they are. */
	thumbnail: string | null;
	owner: { username: string; look: string } | null;
}

/**
 * The room_thumbnail_url setting holds the same pattern as the client's thumbnails.url: "%thumbnail%" is the room id
 * (the emulator writes <room id>.png). Only a URL or a path on this site is used.
 */
export const thumbnailUrl = (pattern: string, roomId: number): string | null =>
	/^(https?:\/\/|\/)[^\s"'<>()]*$/.test(pattern) && pattern.includes('%thumbnail%') ? pattern.replaceAll('%thumbnail%', String(roomId)) : null;

/** Rooms anyone may see (open, doorbell or password, not invisible), busiest and best rated first. */
export const roomGallery = (page: number, perPage = 12) => {
	const safe = Math.min(Math.max(1, Math.trunc(page) || 1), 500);
	return memoPage(`rooms:${perPage}`, safe, 30_000, () => loadRoomGallery(safe, perPage));
};

const loadRoomGallery = async (page: number, perPage: number) => {
	const [rows, total, values] = await Promise.all([
		sql<{ id: number; name: string; description: string; users: number; username: string | null; look: string | null }>`
			SELECT r.id, r.name, r.description, r.users, u.username, u.look FROM rooms r LEFT JOIN users u ON u.id = r.owner_id
			WHERE r.state <> 'invisible' ORDER BY r.users DESC, r.score DESC, r.id DESC LIMIT ${perPage} OFFSET ${(page - 1) * perPage}`.execute(db()),
		sql<{ n: number }>`SELECT COUNT(*) AS n FROM rooms WHERE state <> 'invisible'`.execute(db()),
		settings()
	]);
	const pattern = values.get('room_thumbnail_url') ?? '';

	return {
		rooms: rows.rows.map(
			(row): GalleryRoom => ({
				id: Number(row.id),
				name: row.name,
				description: row.description,
				users: Number(row.users),
				thumbnail: thumbnailUrl(pattern, Number(row.id)),
				owner: row.username === null ? null : { username: row.username, look: row.look ?? '' }
			})
		),
		page,
		pages: Math.max(1, Math.ceil(Number(total.rows[0]?.n ?? 0) / perPage))
	};
};

export interface Fansite {
	name: string;
	url: string;
	description: string;
}

/** The fansites setting: one site per line, "Name | https://link | what it is about"; lines without an http(s) link are skipped. */
export const parseFansites = (value: string): Fansite[] =>
	value
		.split(/\r?\n/)
		.map((line) => line.split('|').map((part) => part.trim()))
		.filter(([name, url]) => name && url && /^https?:\/\/[^\s"'<>]+$/.test(url))
		.slice(0, 50)
		.map(([name, url, ...rest]) => ({ name: name.slice(0, 80), url, description: rest.join(' | ').slice(0, 300) }));

export const fansites = async (): Promise<Fansite[]> => parseFansites((await settings()).get('fansites') ?? '');
