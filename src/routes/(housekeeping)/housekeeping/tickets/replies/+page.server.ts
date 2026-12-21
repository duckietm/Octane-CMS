import { cannedRepliesPage } from '#lib/server/housekeeping/cannedRepliesPage.ts';
import type { Actions, PageServerLoad } from './$types';

/** Help tickets > Canned replies. */
const page = cannedRepliesPage('tickets');

export const load: PageServerLoad = page.load;
export const actions: Actions = page.actions;
