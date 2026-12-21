import { auditChoices, auditPage, readFilter } from '#lib/server/housekeeping/auditLog.ts';
import type { PageServerLoad } from './$types';

/** ?who=&action=&target=&from=&to=&page=N (action: one action, or every action of a kind: "ban.*"). */
export const load: PageServerLoad = async ({ url }) => {
	const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
	const filter = readFilter(url.searchParams);
	const [result, choices] = await Promise.all([auditPage(filter, page), auditChoices()]);

	return { page, filter, choices, ...result };
};
