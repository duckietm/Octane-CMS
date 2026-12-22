import { clientPathAllowed } from './client';
import { RconError, sendCommand } from './rcon';
import { settings } from './settings';

/** The emulator's ticket for the hotel livecam: "livecam." and 43 base64url characters (32 random bytes). */
const LIVECAM_TICKET = /^livecam\.[A-Za-z0-9_-]{20,100}$/;

/** The ticket in a `livecamticket` answer ({"ticket": "livecam.…"} as its message), or null. */
export const parseLivecamTicket = (message: string): string | null => {
	try {
		const ticket = (JSON.parse(message) as { ticket?: unknown } | null)?.ticket;

		return typeof ticket === 'string' && LIVECAM_TICKET.test(ticket) ? ticket : null;
	} catch {
		return null;
	}
};

/** The client address that opens the livecam with a ticket, on nitro_path as the game page uses it. */
export const livecamClientUrl = (path: string, ticket: string): string => `${path.replace(/\/+$/, '')}/index.html?livecam=${encodeURIComponent(ticket)}`;

/**
 * A livecam for a signed-in user: the emulator hands out a one-time ticket (`livecamticket`, Polaris), good for a
 * watch-only viewer of the rooms in its livecam_rooms list. Null while the livecam is off (hotel.livecam.enabled),
 * the emulator cannot be reached or the user already has tickets waiting.
 */
export const livecamUrl = async (userId: number): Promise<string | null> => {
	const path = (await settings()).get('nitro_path') ?? '/client/nitro';

	if (!clientPathAllowed(path)) {
		console.error(`The website setting nitro_path (${path}) is not a path on this site or an allowed origin; no livecam ticket was asked.`);
		return null;
	}

	try {
		const response = await sendCommand('livecamticket', { user_id: userId });
		const ticket = response.status === 0 ? parseLivecamTicket(response.message) : null;

		return ticket ? livecamClientUrl(path, ticket) : null;
	} catch (error) {
		if (!(error instanceof RconError)) throw error;

		console.error('[octane-cms] No livecam ticket:', error.message);
		return null;
	}
};
