import { error } from '@sveltejs/kit';
import { groupForStaff } from '#lib/server/groups.ts';
import type { PageServerLoad } from './$types';

/** One group for staff: members and requests, every thread (hidden ones too), and ?thread=N's messages. */
export const load: PageServerLoad = async ({ params, url }) => {
	const thread = Number(url.searchParams.get('thread')) || null;
	const detail = await groupForStaff(Number(params.id), thread);
	if (!detail) error(404, 'Group not found');
	return detail;
};
