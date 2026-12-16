import { db } from './database';
import { forgetSettings, isTruthy, settings } from './settings';

/**
 * Seasons the whole website wears, whatever the theme (housekeeping: Theme settings → Seasons). Unlike a theme's own
 * settings (its theme.json), these are not per theme: a theme made tomorrow wears them too, as the root layout draws
 * them (snow: lib/components/Snow.svelte). Kept in website_settings.
 */
export const XMAS_KEY = 'theme_xmas';

export interface Seasons {
	/** X-Mas: snow falls on the website's pages (not in the game or the housekeeping). */
	xmas: boolean;
}

export const seasons = async (): Promise<Seasons> => ({ xmas: isTruthy((await settings()).get(XMAS_KEY)) });

/** Switches X-Mas on or off; returns the change, or null when it already was so. */
export const saveXmas = async (on: boolean): Promise<{ key: string; from: string; to: string } | null> => {
	const from = (await settings()).get(XMAS_KEY) ?? '';
	const to = on ? '1' : '0';
	if (isTruthy(from) === on) return null;
	await db()
		.insertInto('website_settings')
		.values({ key: XMAS_KEY, value: to, comment: 'X-Mas on every theme: snow on the website (housekeeping: Theme settings)' })
		.onDuplicateKeyUpdate({ value: to })
		.execute();
	forgetSettings();
	return { key: XMAS_KEY, from, to };
};
