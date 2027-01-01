import { randomBytes } from 'node:crypto';
import { readdir, stat, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { sql } from 'kysely';
import { db } from '../database';
import type { AchievementsTable } from '../db/schema';
import { env } from '../env';
import { settings } from '../settings';
import { gifSize } from './hotelBadges';

/**
 * Housekeeping hotel content: achievements (levels, rewards, points), the hotel's chat word filter (the emulator's
 * wordfilter table, not the website's) and room ad images (a folder the hotel serves). After a change the emulator
 * is asked to reload achievements or the word filter (see reloadEmulator).
 */
export class ContentError extends Error {}

const escapeLike = (value: string) => value.replace(/[\\%_]/g, (char) => `\\${char}`);

// ---------------------------------------------------------------- achievements

/** Polaris' achievements.category values. */
export const ACHIEVEMENT_CATEGORIES = ['identity', 'explore', 'music', 'social', 'games', 'room_builder', 'pets', 'tools', 'events', 'wired_games'] as const;
export type AchievementCategory = (typeof ACHIEVEMENT_CATEGORIES)[number];

/** The categories the editor offers for an achievement: the usual ones and, if it is in another one (invisible, misc, ...), that one, so that saving does not move it. */
export const categoriesFor = (current: string | undefined): string[] =>
	current && !(ACHIEVEMENT_CATEGORIES as readonly string[]).includes(current) ? [...ACHIEVEMENT_CATEGORIES, current] : [...ACHIEVEMENT_CATEGORIES];

/** What a level pays out: credits are -1, any other number is that hotel currency (0 duckets, 5 diamonds, ...). */
export const REWARD_TYPES: { value: number; label: string }[] = [
	{ value: -1, label: 'Credits' },
	{ value: 0, label: 'Duckets' },
	{ value: 5, label: 'Diamonds' },
	{ value: 101, label: 'Points' }
];

/** Polaris keeps the name without ACH_ (RoomEntry); its badges are ACH_<name><level>. */
export const ACHIEVEMENT_NAME = /^(?!ACH_)[A-Za-z0-9_]{1,60}$/;
export const MAX_LEVELS = 50;
const INT_MAX = 2_147_483_647;

export const achievementGroups = async (search: string, category: string, page: number, perPage = 50) => {
	let query = db().selectFrom('achievements');

	if (search) query = query.where('name', 'like', `%${escapeLike(search)}%`);
	if ((ACHIEVEMENT_CATEGORIES as readonly string[]).includes(category)) query = query.where('category', '=', category);

	const rows = await query
		.select(['name', sql<string>`MIN(category)`.as('category'), sql<number>`COUNT(*)`.as('levels'), sql<number>`MAX(progress_needed)`.as('progress'), sql<number>`COALESCE(SUM(points), 0)`.as('points')])
		.groupBy('name')
		.orderBy('name')
		.limit(perPage + 1)
		.offset((page - 1) * perPage)
		.execute();

	return { rows: rows.slice(0, perPage).map((row) => ({ ...row, levels: Number(row.levels), progress: Number(row.progress), points: Number(row.points) })), more: rows.length > perPage };
};

export const achievementLevels = (name: string) =>
	db().selectFrom('achievements').select(['id', 'level', 'category', 'reward_amount', 'reward_type', 'points', 'progress_needed']).where('name', '=', name).orderBy('level').execute();

export interface LevelValues {
	level: number;
	reward_amount: number;
	reward_type: number;
	points: number;
	progress_needed: number;
}

const whole = (value: FormDataEntryValue | null, min: number, max: number): number | null => {
	const text = String(value ?? '').trim();
	if (!/^-?\d{1,10}$/.test(text)) return null;
	const number = Number(text);
	return number >= min && number <= max ? number : null;
};

/** Reads the levels of the editor (fields `<field>:<level>`); the levels must be 1, 2, 3, ... and progress must not go down. */
export const readLevels = (form: FormData): { levels: LevelValues[] } | { error: string } => {
	const numbers = [...new Set([...form.keys()].filter((key) => key.startsWith('progress_needed:')).map((key) => Number(key.slice(16))))].sort((a, b) => a - b);

	if (numbers.length === 0) return { error: 'An achievement needs at least one level.' };
	if (numbers.length > MAX_LEVELS) return { error: `At most ${MAX_LEVELS} levels.` };

	const levels: LevelValues[] = [];

	for (const [index, level] of numbers.entries()) {
		if (level !== index + 1) return { error: 'The levels must be numbered 1, 2, 3, ...' };

		const values = {
			level,
			reward_amount: whole(form.get(`reward_amount:${level}`), 0, 1_000_000),
			reward_type: whole(form.get(`reward_type:${level}`), -1, 1000),
			points: whole(form.get(`points:${level}`), 0, 100_000),
			progress_needed: whole(form.get(`progress_needed:${level}`), 1, INT_MAX)
		};

		if (Object.values(values).some((value) => value === null)) return { error: `Level ${level}: fill in whole numbers (reward 0-1000000, points 0-100000, progress at least 1).` };
		if (levels.length > 0 && values.progress_needed! < levels[levels.length - 1].progress_needed) return { error: `Level ${level} needs at least as much progress as level ${level - 1}.` };

		levels.push(values as LevelValues);
	}

	return { levels };
};

type Whole = Pick<AchievementsTable, 'state' | 'display_method' | 'subcategory'>;

/** What the rows of an achievement say of all of it. An emulator without these columns has none of it. */
const wholeOf = (row: Whole | undefined): Whole =>
	Object.fromEntries((['state', 'display_method', 'subcategory'] as const).filter((column) => row?.[column] !== undefined).map((column) => [column, row![column]]));

/**
 * Writes an achievement's category and levels: changed levels are updated, new ones added and the ones past the last
 * removed. Players keep their progress (users_achievements counts progress, not levels).
 *
 * The emulator takes an achievement's state (archived, switched off, ...), display method and subcategory from its last
 * level, so the last level keeps those when levels are added or removed: with the column's default, adding a level to
 * an archived achievement opened it again.
 */
export const saveAchievement = async (name: string, category: string, levels: LevelValues[]): Promise<{ added: number; removed: number; changed: number }> => {
	if (!ACHIEVEMENT_NAME.test(name)) throw new ContentError('An achievement name has only letters, digits and _, without ACH_ in front.');

	return db()
		.transaction()
		.execute(async (trx) => {
			const current = new Map((await trx.selectFrom('achievements').selectAll().where('name', '=', name).forUpdate().execute()).map((row) => [row.level, row]));
			const last = [...current.values()].sort((a, b) => a.level - b.level).at(-1);
			let added = 0;
			let changed = 0;

			for (const level of levels) {
				const before = current.get(level.level);
				const values = { category, reward_amount: level.reward_amount, reward_type: level.reward_type, points: level.points, progress_needed: level.progress_needed };

				if (!before) {
					await trx.insertInto('achievements').values({ name: last?.name ?? name, level: level.level, ...values, ...wholeOf(last) }).execute();
					added++;
				} else if (before.category !== category || before.reward_amount !== level.reward_amount || before.reward_type !== level.reward_type || before.points !== level.points || before.progress_needed !== level.progress_needed) {
					await trx.updateTable('achievements').set(values).where('name', '=', name).where('level', '=', level.level).execute();
					changed++;
				}
			}

			const removed = Number((await trx.deleteFrom('achievements').where('name', '=', name).where('level', '>', levels.length).executeTakeFirst()).numDeletedRows);

			// Another level is the last one now, and may say something else of the whole.
			const whole = wholeOf(last);
			if (removed > 0 && Object.keys(whole).length > 0) await trx.updateTable('achievements').set(whole).where('name', '=', name).execute();

			return { added, removed, changed };
		});
};

export const achievementExists = async (name: string) => !!(await db().selectFrom('achievements').select('id').where('name', '=', name).executeTakeFirst());

export const deleteAchievement = async (name: string) => Number((await db().deleteFrom('achievements').where('name', '=', name).executeTakeFirst()).numDeletedRows);

// ---------------------------------------------------------------- hotel word filter

export interface FilterWord {
	key: string;
	replacement: string;
	hide: boolean;
	report: boolean;
	mute: number;
}

export const filterWords = async (search: string, page: number, perPage = 50) => {
	let query = db().selectFrom('wordfilter').select(['key', 'replacement', 'hide', 'report', 'mute']);

	if (search) query = query.where((eb) => eb.or([eb('key', 'like', `%${escapeLike(search)}%`), eb('replacement', 'like', `%${escapeLike(search)}%`)]));

	const rows = await query.orderBy('key').limit(perPage + 1).offset((page - 1) * perPage).execute();
	const total = Number((await db().selectFrom('wordfilter').select((eb) => eb.fn.countAll<number>().as('n')).executeTakeFirst())?.n ?? 0);

	return { rows: rows.slice(0, perPage).map((row) => ({ ...row, hide: row.hide === '1', report: row.report === '1' })), more: rows.length > perPage, total };
};

/** The table is latin1: anything outside it would be stored as "?" and never match. */
const LATIN1 = /^[ -~ -ÿ]*$/;
export const MAX_MUTE_SECONDS = 30 * 24 * 60 * 60;

export const readFilterWord = (form: FormData): { word: FilterWord } | { error: string } => {
	const key = String(form.get('key') ?? '').trim();
	const replacement = String(form.get('replacement') ?? '').trim();
	const mute = whole(form.get('mute') || '0', 0, MAX_MUTE_SECONDS);

	if (key.length < 1 || key.length > 256) return { error: 'The word must be between 1 and 256 characters.' };
	if (replacement.length < 1 || replacement.length > 16) return { error: 'The replacement must be between 1 and 16 characters.' };
	if (!LATIN1.test(key) || !LATIN1.test(replacement)) return { error: 'Only letters, digits and Western European characters can be filtered (the emulator table is latin1).' };
	if (mute === null) return { error: `The mute is a number of seconds from 0 to ${MAX_MUTE_SECONDS}.` };

	return { word: { key, replacement, hide: form.has('hide'), report: form.has('report'), mute } };
};

/** Adds a word, or changes `original` (the word may be renamed). */
export const saveFilterWord = async (word: FilterWord, original: string | null): Promise<void> => {
	const values = { key: word.key, replacement: word.replacement, hide: word.hide ? ('1' as const) : ('0' as const), report: word.report ? ('1' as const) : ('0' as const), mute: word.mute };

	try {
		if (original === null) {
			await db().insertInto('wordfilter').values(values).execute();
		} else {
			if (!(await db().selectFrom('wordfilter').select('key').where('key', '=', original).executeTakeFirst())) throw new ContentError('This word is no longer in the filter.');
			await db().updateTable('wordfilter').set(values).where('key', '=', original).execute();
		}
	} catch (error) {
		if ((error as { code?: string }).code === 'ER_DUP_ENTRY') throw new ContentError('This word is already in the filter.');
		throw error;
	}
};

export const deleteFilterWord = async (key: string) => Number((await db().deleteFrom('wordfilter').where('key', '=', key).executeTakeFirst()).numDeletedRows);

// ---------------------------------------------------------------- room ad images

const adsFolder = () => (env.roomAdsDir ? resolve(env.roomAdsDir) : null);
export const AD_FILE = /^[A-Za-z0-9_-]{1,64}\.(png|gif|jpe?g)$/i;
const AD_NAME = /^[A-Za-z0-9_-]{1,60}$/;
export const MAX_AD_BYTES = 2 * 1024 * 1024;
export const MAX_AD_SIDE = 2048;

export const adsUrl = async () => ((await settings()).get('ads_picture_path') ?? '/gamedata/custom/').replace(/\/?$/, '/');

/** The images in the ads folder, newest first (at most 300). */
export const listAds = async (): Promise<{ folder: boolean; ads: { file: string; size: number; at: string }[] }> => {
	const directory = adsFolder();
	if (!directory) return { folder: false, ads: [] };

	const files = (await readdir(directory).catch(() => [] as string[])).filter((file) => AD_FILE.test(file));
	const ads = (
		await Promise.all(
			files.map(async (file) => {
				const info = await stat(join(directory, file)).catch(() => null);
				return info?.isFile() ? { file, size: info.size, at: info.mtime.toISOString() } : null;
			})
		)
	).filter((ad) => ad !== null);

	return { folder: true, ads: ads.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 300) };
};

/** PNG, GIF or JPEG, read from the header only; null for anything else. */
export const imageInfo = (bytes: Buffer): { type: 'png' | 'gif' | 'jpg'; width: number; height: number } | null => {
	if (bytes.length > 24 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) && bytes.toString('ascii', 12, 16) === 'IHDR') {
		return { type: 'png', width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
	}

	const gif = gifSize(bytes);
	if (gif) return { type: 'gif', ...gif };

	if (bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
		// Walk the JPEG markers to the frame header (SOF0-SOF15, except DHT, JPG and DAC).
		let offset = 2;
		while (offset + 9 < bytes.length) {
			if (bytes[offset] !== 0xff) return null;
			const marker = bytes[offset + 1];
			if (marker === 0xff) {
				offset++;
				continue;
			}
			const length = bytes.readUInt16BE(offset + 2);
			if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
				return { type: 'jpg', height: bytes.readUInt16BE(offset + 5), width: bytes.readUInt16BE(offset + 7) };
			}
			if (length < 2) return null;
			offset += 2 + length;
		}
	}

	return null;
};

/** Saves the picture as <name>.<type> (a random name when none is given); the bytes are written as they came. */
export const uploadAd = async (bytes: Buffer, name: string, replace: boolean): Promise<string> => {
	const directory = adsFolder();

	if (!directory) throw new ContentError('Room ads folder not configured (ROOM_ADS_DIR).');
	if (bytes.length > MAX_AD_BYTES) throw new ContentError('Room ads are PNG, GIF or JPEG pictures of at most 2 MB and 2048 x 2048 pixels.');

	const info = imageInfo(bytes);

	if (!info || info.width < 1 || info.height < 1 || info.width > MAX_AD_SIDE || info.height > MAX_AD_SIDE) {
		throw new ContentError('Room ads are PNG, GIF or JPEG pictures of at most 2 MB and 2048 x 2048 pixels.');
	}
	if (name && !AD_NAME.test(name)) throw new ContentError('A file name is up to 60 letters, digits, - or _.');

	const file = `${name || `ad_${randomBytes(6).toString('hex')}`}.${info.type}`;

	try {
		await writeFile(join(directory, file), bytes, { flag: replace ? 'w' : 'wx' });
	} catch (error) {
		const failure = (error as NodeJS.ErrnoException).code;
		if (failure === 'EEXIST') throw new ContentError('A picture with this name already exists; tick "Replace" to overwrite it.');
		throw new ContentError(`The picture could not be saved in the room ads folder (${failure ?? 'error'}).`);
	}

	return file;
};

export const deleteAd = async (file: string): Promise<boolean> => {
	const directory = adsFolder();
	if (!directory || !AD_FILE.test(file)) return false;

	try {
		await unlink(join(directory, file));
		return true;
	} catch {
		return false;
	}
};
