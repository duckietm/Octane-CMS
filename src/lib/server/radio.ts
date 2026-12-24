import { sql } from 'kysely';
import { db } from './database';
import { settings } from './settings';

export interface RadioStation {
	id: number;
	name: string;
	genre: string | null;
	/** The sound stream, played by the browser itself. */
	url: string;
	logo: string | null;
}

/**
 * The radio over the game client (client-radio.js): the stations that are on, in the staff's order, and whether it
 * starts by itself; null when there is nothing to play. A radio that can not be read never keeps a player out.
 */
export const hotelRadio = async (): Promise<{ stations: RadioStation[]; autostart: boolean } | null> => {
	try {
		const stations = (await sql<RadioStation>`SELECT id, name, genre, url, logo FROM octane_cms_radio_stations WHERE enabled = 1 ORDER BY sort_order, id LIMIT 100`.execute(db())).rows;
		return stations.length > 0 ? { stations, autostart: (await settings()).get('radio_autostart') !== '0' } : null;
	} catch (cause) {
		console.error('[octane-cms] the radio stations could not be read:', (cause as Error).message);
		return null;
	}
};
