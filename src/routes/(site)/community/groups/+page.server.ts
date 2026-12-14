import { groupList } from '#lib/server/groups.ts';
import type { PageServerLoad } from './$types';

/** Community → Groups: the game's groups, biggest first, searchable by name. */
export const load: PageServerLoad = async ({ url }) => await groupList(url.searchParams.get('q') ?? '', Number(url.searchParams.get('page')) || 1);
