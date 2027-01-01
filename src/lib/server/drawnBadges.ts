import { randomBytes } from 'node:crypto';
import { access, constants, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { containsFilteredWord } from './auth/registration';
import { currencyTypeOf, spendingTransaction, spendOffline, SpendError } from './currency';
import { db } from './database';
import { env } from './env';
import { encodeGif } from './gif';
import { settings } from './settings';

/**
 * The badge drawer (AtomCMS' CreateDrawnBadge): a player draws a 40x40 badge and pays for it; the GIF goes into
 * the hotel's badge folder (DRAWN_BADGES_DIR) and waits for staff. Publishing gives it to the player and writes its
 * name into the client's ExternalTexts.json (NITRO_EXTERNAL_TEXTS_FILE); unpublishing or deleting takes it back.
 * The browser sends raw pixels, the GIF is built here, so no uploaded image is ever decoded.
 */
export const BADGE_SIZE = 40;
export const NAME_MAX = 24;
export const DESCRIPTION_MAX = 255;
const PIXEL_BYTES = BADGE_SIZE * BADGE_SIZE * 4;

export class BadgeError extends Error {
	constructor(
		message: string,
		public readonly replacements: Record<string, string | number> = {}
	) {
		super(message);
	}
}

const folder = () => (env.drawnBadgesDir ? resolve(env.drawnBadgesDir) : null);

/** Why the drawer cannot be used on this server, or null when it can. */
export const drawerProblem = async (): Promise<string | null> => {
	const directory = folder();

	if (!directory) return 'Badges path not configured.';

	try {
		await access(directory, constants.W_OK);
		return null;
	} catch {
		return 'Badges folder does not have write access.';
	}
};

export const drawerPrice = async (): Promise<{ cost: number; currency: string }> => {
	const values = await settings();
	const currency = (values.get('drawbadge_currency_type') ?? 'credits').trim().toLowerCase();

	return { cost: Math.max(0, Number.parseInt(values.get('drawbadge_currency_value') ?? '150', 10) || 0), currency: currencyTypeOf(currency) === null ? 'credits' : currency };
};

/** Decodes the drawing (base64 of 40x40 RGBA); null unless it is exactly that and something is drawn. */
export const readPixels = (base64: string): Uint8Array | null => {
	if (base64.length > 12_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return null;

	const pixels = Buffer.from(base64, 'base64');

	if (pixels.length !== PIXEL_BYTES) return null;

	for (let i = 3; i < pixels.length; i += 4) if (pixels[i] >= 128) return new Uint8Array(pixels);

	return null;
};

const URL_LIKE = /https?:\/\/|www\.|\.(com|net|org|nl|io|gg)\b/i;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001F\u007F]/;

/** Name 1-24 and description 1-255 characters, one line, no links, through the word filter. */
export const checkBadgeTexts = async (name: string, description: string): Promise<{ name: string; description: string }> => {
	const cleanName = name.trim();
	const cleanDescription = description.trim();

	if (cleanName.length < 1 || cleanName.length > NAME_MAX || cleanDescription.length < 1 || cleanDescription.length > DESCRIPTION_MAX) {
		throw new BadgeError('Please fill in the badge name, description, and draw something on the canvas.');
	}
	if (CONTROL.test(cleanName) || CONTROL.test(cleanDescription) || /[<>]/.test(cleanName + cleanDescription)) throw new BadgeError('This value is not allowed.');
	if (URL_LIKE.test(cleanName) || URL_LIKE.test(cleanDescription)) throw new BadgeError('Badge name and description cannot contain URLs.');
	if ((await containsFilteredWord(cleanName)) || (await containsFilteredWord(cleanDescription))) {
		throw new BadgeError('You entered something that is not allowed on :hotel', { hotel: (await settings()).get('hotel_name') ?? '' });
	}

	return { name: cleanName, description: cleanDescription };
};

/** The badge code a drawn badge's file name carries ("<player id>_<random>", within users_badges' 32 characters). */
export const badgeCodeOf = (path: string): string => basename(path).replace(/\.gif$/i, '');

const badgeUrl = async (file: string) => `${((await settings()).get('badges_path') ?? '/c_images/album1584/').replace(/\/?$/, '/')}${file}`;

/** Draws, stores and charges for a badge; the file is removed again if the payment fails. */
export const buyDrawnBadge = async (userId: number, pixels: Uint8Array, name: string, description: string): Promise<{ url: string }> => {
	const directory = folder();

	if (!directory || (await drawerProblem())) throw new BadgeError('Badges path not configured.');

	const texts = await checkBadgeTexts(name, description);
	const { cost, currency } = await drawerPrice();
	const file = `${userId}_${randomBytes(6).toString('hex').toUpperCase()}.gif`;
	const path = join(directory, file);
	const url = await badgeUrl(file);

	await writeFile(path, encodeGif(pixels, BADGE_SIZE, BADGE_SIZE), { flag: 'wx' });

	try {
		await spendingTransaction(userId, async (trx) => {
				await spendOffline(trx, userId, currencyTypeOf(currency) ?? -1, cost);
				const stamp = new Date();
				await trx.insertInto('website_drawbadges').values({ user_id: userId, badge_path: path, badge_url: url, badge_name: texts.name, badge_desc: texts.description, created_at: stamp, updated_at: stamp }).execute();
			});
	} catch (failure) {
		await unlink(path).catch(() => undefined);

		if (failure instanceof SpendError) {
			if (failure.reason === 'busy') throw new BadgeError('Another purchase is still being made. Please try again in a moment.');
			throw failure.reason === 'online' ? new BadgeError('You must be offline to buy this item.') : new BadgeError('badge_purchase_error_insufficient', { currency });
		}
		throw failure;
	}

	return { url };
};

export const myDrawnBadges = async (userId: number) =>
	db().selectFrom('website_drawbadges').select(['id', 'badge_url', 'badge_name', 'published', 'created_at']).where('user_id', '=', userId).orderBy('id', 'desc').limit(30).execute();

// --- Staff ---

export const drawnBadgePage = async (filter: 'pending' | 'published' | 'all', page: number, perPage = 30) => {
	let query = db().selectFrom('website_drawbadges as b').leftJoin('users as u', 'u.id', 'b.user_id');

	if (filter === 'pending') query = query.where('b.published', '=', 0);
	if (filter === 'published') query = query.where('b.published', '=', 1);

	const total = Number((await query.select((eb) => eb.fn.countAll<number>().as('n')).executeTakeFirst())?.n ?? 0);
	const rows = await query
		.select(['b.id', 'b.user_id', 'u.username', 'b.badge_path', 'b.badge_url', 'b.badge_name', 'b.badge_desc', 'b.published', 'b.created_at'])
		.orderBy('b.id', 'desc')
		.limit(perPage)
		.offset((page - 1) * perPage)
		.execute();

	return { rows: rows.map((row) => ({ ...row, code: badgeCodeOf(row.badge_path) })), page, pages: Math.max(1, Math.ceil(total / perPage)) };
};

/** Gives the badge: live through RCON (givebadge) when the emulator answers, else straight into users_badges. */
export const grantBadge = async (userId: number, code: string): Promise<void> => {
	const { rconReachable, sendCommand } = await import('./rcon');

	if (await rconReachable()) {
		const response = await sendCommand('givebadge', { user_id: userId, badge: code });
		if (response.status === 0 || /already/i.test(response.message)) return;
	}

	const has = await db().selectFrom('users_badges').select('id').where('user_id', '=', userId).where('badge_code', '=', code).executeTakeFirst();
	if (!has) await db().insertInto('users_badges').values({ user_id: userId, slot_id: 0, badge_code: code }).execute();
};

/** Polaris has no RCON command to take a badge, so the row goes; a player in the hotel loses it at their next login. */
const revokeBadge = (userId: number, code: string) => db().deleteFrom('users_badges').where('user_id', '=', userId).where('badge_code', '=', code).execute();

/** The client's ExternalTexts.json as an object; null when it is not configured or cannot be read. */
export const readExternalTexts = async (): Promise<Record<string, unknown> | null> => {
	const file = env.externalTextsFile ? resolve(env.externalTextsFile) : null;
	if (!file) return null;
	try {
		const texts: unknown = JSON.parse(await readFile(file, 'utf8'));
		return typeof texts === 'object' && texts !== null && !Array.isArray(texts) ? (texts as Record<string, unknown>) : null;
	} catch {
		return null;
	}
};

let textsQueue: Promise<unknown> = Promise.resolve();

/** Rewrites the client's ExternalTexts.json (a JSON object) atomically; skipped when it is not configured or not JSON. */
export const updateExternalTexts = (change: (texts: Record<string, unknown>) => void): Promise<'updated' | 'skipped' | 'failed'> => {
	// One after the other: two at once both read the file, and the last to write would undo the first.
	const mine = textsQueue.then(() => changeExternalTexts(change));
	textsQueue = mine;
	return mine;
};

const changeExternalTexts = async (change: (texts: Record<string, unknown>) => void): Promise<'updated' | 'skipped' | 'failed'> => {
	const file = env.externalTextsFile ? resolve(env.externalTextsFile) : null;

	if (!file) return 'skipped';

	try {
		const texts: unknown = JSON.parse(await readFile(file, 'utf8'));

		if (typeof texts !== 'object' || texts === null || Array.isArray(texts)) return 'failed';

		change(texts as Record<string, unknown>);
		const temporary = `${file}.${randomBytes(4).toString('hex')}.tmp`;
		await writeFile(temporary, `${JSON.stringify(texts, null, 4)}\n`, { flag: 'wx' });
		await rename(temporary, file);
		return 'updated';
	} catch (error) {
		console.warn('[octane-cms] could not update the external texts for a drawn badge', (error as Error).message);
		return 'failed';
	}
};

const drawnBadge = (id: number) => db().selectFrom('website_drawbadges').selectAll().where('id', '=', id).executeTakeFirst();

export const setPublished = async (id: number, published: boolean): Promise<{ texts: 'updated' | 'skipped' | 'failed' } | null> => {
	const badge = await drawnBadge(id);

	if (!badge) return null;

	const code = badgeCodeOf(badge.badge_path);

	await db().updateTable('website_drawbadges').set({ published: published ? 1 : 0, updated_at: new Date() }).where('id', '=', id).execute();

	if (published) {
		await grantBadge(badge.user_id, code);
		return {
			texts: await updateExternalTexts((texts) => {
				texts[`badge_name_${code}`] = badge.badge_name;
				texts[`badge_desc_${code}`] = badge.badge_desc;
			})
		};
	}

	await revokeBadge(badge.user_id, code);
	return {
		texts: await updateExternalTexts((texts) => {
			delete texts[`badge_name_${code}`];
			delete texts[`badge_desc_${code}`];
		})
	};
};

export const updateDrawnBadgeTexts = async (id: number, name: string, description: string): Promise<boolean> => {
	const badge = await drawnBadge(id);

	if (!badge) return false;

	const texts = await checkBadgeTexts(name, description);
	await db().updateTable('website_drawbadges').set({ badge_name: texts.name, badge_desc: texts.description, updated_at: new Date() }).where('id', '=', id).execute();

	if (badge.published === 1) {
		const code = badgeCodeOf(badge.badge_path);
		await updateExternalTexts((all) => {
			all[`badge_name_${code}`] = texts.name;
			all[`badge_desc_${code}`] = texts.description;
		});
	}

	return true;
};

/** Takes the badge back, removes its texts and its file (only a file inside DRAWN_BADGES_DIR), then the record. */
export const deleteDrawnBadge = async (id: number): Promise<boolean> => {
	const badge = await drawnBadge(id);

	if (!badge) return false;

	const code = badgeCodeOf(badge.badge_path);

	await revokeBadge(badge.user_id, code);
	await updateExternalTexts((texts) => {
		delete texts[`badge_name_${code}`];
		delete texts[`badge_desc_${code}`];
	});

	const directory = folder();
	const path = resolve(badge.badge_path);

	if (directory && path.startsWith(`${directory}/`) && /^\d+_[A-Za-z0-9]+\.gif$/.test(basename(path))) await unlink(path).catch(() => undefined);

	await db().deleteFrom('website_drawbadges').where('id', '=', id).execute();
	return true;
};
