import { fail } from '@sveltejs/kit';
import { db } from '#lib/server/database.ts';
import { exchangeAdmin, readRules, saveRules } from '#lib/server/exchange.ts';
import { audit } from '#lib/server/housekeeping/audit.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import { hit } from '#lib/server/ratelimit.ts';
import type { Actions, PageServerLoad } from './$types';
import { storedUserName } from '#lib/server/userNames.ts';

/** Shop → Exchange: the market's rules, the last day on it, its rate over 30 days, and the latest trades (?player= for one player's). */
export const load: PageServerLoad = async ({ url }) => {
	const player = (url.searchParams.get('player') ?? '').trim().slice(0, 50);
	const found = player ? await db().selectFrom('users').select(['id', 'username']).where('username', '=', await storedUserName(player)).executeTakeFirst() : undefined;
	return {
		player,
		playerFound: player === '' || !!found,
		exchange: player && !found ? null : await exchangeAdmin(found?.id ?? null)
	};
};

export const actions: Actions = {
	save: async (event) => {
		const t = (text: string, replacements?: Record<string, string | number>) => translate(event.locals.locale, text, replacements);
		if (!hit(`hk-exchange:${event.locals.user!.id}`, 20, 60_000)) return fail(429, { error: t('Too many attempts. Please wait a minute and try again.') });
		const rules = readRules(await event.request.formData());
		if (typeof rules === 'string') return fail(422, { error: t(rules) });
		const saved = await saveRules(rules);
		if (!saved) return fail(404, { error: t('Not found') });
		await audit(event, 'exchange.rules', null, { ...rules, rate: saved.rate });
		return { success: t('The rules are saved. The rate is now :rate points per diamond.', { rate: Math.round(saved.rate * 100) / 100 }) };
	}
};
