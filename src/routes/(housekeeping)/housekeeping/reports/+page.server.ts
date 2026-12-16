import { pageOf } from '#lib/server/housekeeping/moderation.ts';
import { readReportState, reportQueue } from '#lib/server/housekeeping/reports.ts';
import type { PageServerLoad } from './$types';

/** The report queue: ?state=open|picked|closed&page=N. */
export const load: PageServerLoad = async ({ url }) => {
	const state = readReportState(url.searchParams.get('state'));
	const page = pageOf(url.searchParams.get('page'));
	return { state, page, ...(await reportQueue(state, page)) };
};
