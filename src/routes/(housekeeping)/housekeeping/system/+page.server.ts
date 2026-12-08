import { systemStatus } from '#lib/server/housekeeping/system.ts';
import type { PageServerLoad } from './$types';

/** Status: each check is its own promise, so each card shows as soon as its answer comes. */
export const load: PageServerLoad = ({ depends }) => {
	depends('housekeeping:status');
	return systemStatus();
};
