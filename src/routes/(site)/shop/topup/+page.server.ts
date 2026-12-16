import { topupPage } from '#lib/server/shopActions.ts';
import type { PageServerLoad } from './$types';

/** Top-up packages and free amounts, paid with Stripe or PayPal. */
export const load: PageServerLoad = async (event) => await topupPage(event);
