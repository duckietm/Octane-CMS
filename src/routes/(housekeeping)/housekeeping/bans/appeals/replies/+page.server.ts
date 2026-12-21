import { cannedRepliesPage } from '#lib/server/housekeeping/cannedRepliesPage.ts';
import type { Actions, PageServerLoad } from './$types';

/** Bans > Appeals > Canned replies. */
const page = cannedRepliesPage('appeals');

export const load: PageServerLoad = page.load;
export const actions: Actions = page.actions;
