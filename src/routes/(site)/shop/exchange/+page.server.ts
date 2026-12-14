import { fail, redirect } from '@sveltejs/kit';
import { exchangePage, readTrade, trade, type TradeRefusal } from '#lib/server/exchange.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import { hit } from '#lib/server/ratelimit.ts';
import type { Actions, PageServerLoad } from './$types';

/** The exchange: points for diamonds and back, at a rate that moves with what players buy and sell. Members only. */
export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, '/shop');
	return { exchange: await exchangePage(locals.user.id).catch(() => null) };
};

const REFUSALS: Record<TradeRefusal, string> = {
	closed: 'The exchange is closed right now.',
	tooSmall: 'That amount is too small to trade.',
	pastLimit: 'That trade would move the rate past its limit. Try a smaller amount.',
	moved: 'The rate moved since you looked. Check the new amount and try again.',
	dailyLimit: 'That trade would go over your daily limit.',
	online: 'Leave the hotel to trade: the game keeps your balance while you are in it.',
	funds: 'You do not have that much to trade.',
	busy: 'Another payment of yours is still running. Try again in a moment.'
};

export const actions: Actions = {
	trade: async ({ request, locals }) => {
		const t = (text: string, replacements?: Record<string, string | number>) => translate(locals.locale, text, replacements);
		if (!locals.user) return fail(401, { error: t('Log in to trade.') });
		if (!hit(`exchange:${locals.user.id}`, 10, 60_000)) return fail(429, { error: t('Too many attempts. Please wait a minute and try again.') });
		const input = readTrade(await request.formData());
		if (!input) return fail(422, { error: t(REFUSALS.tooSmall) });
		const result = await trade(locals.user.id, input.side, input.amountIn, input.minOut);
		if (!result.ok) return fail(422, { error: t(REFUSALS[result.reason]) });
		const amounts = { in: result.amountIn.toLocaleString(locals.locale), out: result.amountOut.toLocaleString(locals.locale) };
		return { success: result.side === 'buy' ? t('You traded :in points for :out diamonds.', amounts) : t('You traded :in diamonds for :out points.', amounts) };
	}
};
