import { readRoomSearch, searchRooms } from '#lib/server/housekeeping/rooms.ts';
import type { PageServerLoad } from './$types';

/** Every room: ?q= an id, a name or an owner, &occupied=1 for rooms with players in them now, &page=N. */
export const load: PageServerLoad = async ({ url }) => {
	const search = readRoomSearch(url.searchParams);
	return { search, ...(await searchRooms(search)) };
};
