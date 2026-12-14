import { confirmVerification } from '#lib/server/auth/mailVerification.ts';
import type { PageServerLoad } from './$types';

/** The link in the verification mail: used up once; says whether the address is now confirmed. */
export const load: PageServerLoad = async ({ params, setHeaders }) => {
	setHeaders({ 'cache-control': 'no-store' });
	return { result: await confirmVerification(params.token) };
};
