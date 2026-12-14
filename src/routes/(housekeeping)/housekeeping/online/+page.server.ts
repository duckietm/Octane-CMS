import { onlineNow, readOnlineView } from '#lib/server/housekeeping/onlineNow.ts';
import type { PageServerLoad } from './$types';

/** Players → Online now: who is in the hotel, the busiest rooms and the last day's count. */
export const load: PageServerLoad = async ({ url }) => {
	const view = readOnlineView(url.searchParams);
	return { view, ...(await onlineNow(view)) };
};
