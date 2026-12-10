import { rules } from '../community';
import { canManage, categories, ticketList } from '../tickets';
import { helpHome } from './articles';

/** The help center's front page with the help articles on: every section with its first articles. */
export const knowledgeBaseHome = async (locale: string) => ({ knowledgeBase: true as const, sections: await helpHome(locale) });

/** The help center's front page with the help articles off: the ticket boxes, the rules and the player's tickets. */
export const ticketHome = async (viewer: { id: number; rank: number }) => {
	const [boxes, ruleCategories, mine, manage] = await Promise.all([categories(), rules(), ticketList(viewer, false, 5), canManage(viewer)]);
	return { knowledgeBase: false as const, boxes, ruleCategories, mine, manage };
};
