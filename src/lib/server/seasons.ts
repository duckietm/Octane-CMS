import { db } from './database';
import { forgetSettings, isTruthy, settings } from './settings';

/**
 * Seasons the whole website wears, whatever the theme (housekeeping: Theme settings → Seasons). Unlike a theme's own
 * settings (its theme.json), these are not per theme: a theme made tomorrow wears them too, as the root layout draws
 * them (lib/components/Snow.svelte, ChristmasLights.svelte, Presents.svelte). Kept in website_settings.
 */
export const SEASON_KEYS = {
	/** X-Mas itself: off, none of its parts show. */
	xmas: 'theme_xmas',
	/** Its parts, on unless switched off ('0'). */
	snow: 'theme_xmas_snow',
	lights: 'theme_xmas_lights',
	presents: 'theme_xmas_presents'
} as const;

export type SeasonPart = keyof typeof SEASON_KEYS;

const COMMENTS: Record<SeasonPart, string> = {
	xmas: 'X-Mas on every theme (housekeeping: Theme settings)',
	snow: 'X-Mas: snow on the website (housekeeping: Theme settings)',
	lights: 'X-Mas: Christmas lights along the top of the website (housekeeping: Theme settings)',
	presents: 'X-Mas: presents, a gingerbread house, a sledding penguin, a snow globe, an ice rink with a skater, a snowball fight, an avatar building a snowman, a snowman, a Christmas tree and a reindeer pulling Santa in his sleigh in the corner, under the snow (housekeeping: Theme settings)'
};

/** What the housekeeping form shows: each switch as it is set. */
export const seasonSwitches = async (): Promise<Record<SeasonPart, boolean>> => {
	const values = await settings();
	const read = (key: string, unset: boolean) => (values.has(key) && values.get(key) !== '' ? isTruthy(values.get(key)) : unset);
	return { xmas: read(SEASON_KEYS.xmas, false), snow: read(SEASON_KEYS.snow, true), lights: read(SEASON_KEYS.lights, true), presents: read(SEASON_KEYS.presents, true) };
};

export interface Seasons {
	/** X-Mas: snow falls on the website's pages (not in the game or the housekeeping). */
	snow: boolean;
	/** X-Mas: a string of Christmas lights along the top of the pages. */
	lights: boolean;
	/** X-Mas: a pile of presents, a gingerbread house, a sledding penguin, a snow globe, an ice rink with a skater, a snowball fight, an avatar building a snowman, a snowman, a Christmas tree and a reindeer pulling Santa in his sleigh in the bottom corner, under the snow. */
	presents: boolean;
}

/** What the website draws now. */
export const seasons = async (): Promise<Seasons> => {
	const on = await seasonSwitches();
	return { snow: on.xmas && on.snow, lights: on.xmas && on.lights, presents: on.xmas && on.presents };
};

/** Saves the switches; returns what changed. */
export const saveSeasons = async (wanted: Record<SeasonPart, boolean>): Promise<{ key: string; from: string; to: string }[]> => {
	const current = await seasonSwitches();
	const values = await settings();
	const changed: { key: string; from: string; to: string }[] = [];
	for (const part of Object.keys(SEASON_KEYS) as SeasonPart[]) {
		if (current[part] === wanted[part]) continue;
		const key = SEASON_KEYS[part];
		const to = wanted[part] ? '1' : '0';
		await db().insertInto('website_settings').values({ key, value: to, comment: COMMENTS[part] }).onDuplicateKeyUpdate({ value: to }).execute();
		changed.push({ key, from: values.get(key) ?? '', to });
	}
	if (changed.length) forgetSettings();
	return changed;
};
