import { error } from '@sveltejs/kit';
import { threadPage } from '#lib/server/groups.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import type { PageServerLoad } from './$types';

/** A thread of a group's forum, a page of posts at a time. */
export const load: PageServerLoad = async ({ params, locals, url }) => {
	const groupId = Number(params.id);
	const threadId = Number(params.thread);
	const valid = (n: number) => Number.isSafeInteger(n) && n > 0;
	const page = valid(groupId) && valid(threadId) ? await threadPage(groupId, threadId, locals.user?.id ?? null, Number(url.searchParams.get('page')) || 1) : null;
	if (!page) error(404, translate(locals.locale, 'This thread does not exist.'));
	return page;
};
