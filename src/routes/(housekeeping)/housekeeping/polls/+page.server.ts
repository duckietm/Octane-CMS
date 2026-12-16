import { housekeepingPolls } from '#lib/server/housekeeping/polls.ts';
import type { PageServerLoad } from './$types';

/** Every poll, drafts included, newest first. */
export const load: PageServerLoad = async () => ({ polls: await housekeepingPolls() });
