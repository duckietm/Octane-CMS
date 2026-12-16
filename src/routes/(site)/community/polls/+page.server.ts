import { sitePolls } from '#lib/server/polls.ts';
import type { PageServerLoad } from './$types';

/** Community → Polls: every poll that is not a draft, newest first. */
export const load: PageServerLoad = async () => ({ polls: await sitePolls() });
