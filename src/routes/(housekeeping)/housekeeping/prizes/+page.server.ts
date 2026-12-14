import { prizeEvents } from '#lib/server/housekeeping/eventPrizes.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => ({ events: await prizeEvents() });
