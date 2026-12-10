import { redirect } from '@sveltejs/kit';
import { helpArticlesEnabled } from '#lib/server/help/articles.ts';
import { knowledgeBaseHome, ticketHome } from '#lib/server/help/center.ts';
import type { PageServerLoad } from './$types';

/**
 * The help center. With the help articles switched on (Theme settings) it is the knowledge base's front page, for
 * everyone; otherwise the ticket boxes of a signed-in player.
 */
export const load: PageServerLoad = async ({ locals }) => {
	if (await helpArticlesEnabled()) return knowledgeBaseHome(locals.locale);

	if (!locals.user) redirect(303, '/help-center/rules');

	return ticketHome({ id: locals.user.id, rank: locals.user.rank });
};
