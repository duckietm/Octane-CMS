import { error, fail, type RequestEvent } from '@sveltejs/kit';
import { audit } from '#lib/server/housekeeping/audit.ts';
import { awardWinner, eventPrizes, MAX_PARTS, MAX_POSITIONS, readPrizes, removeWinner, retryMissed, savePrizes } from '#lib/server/housekeeping/eventPrizes.ts';
import { isTopRank } from '#lib/server/housekeeping/users.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import { hit } from '#lib/server/ratelimit.ts';
import type { Actions, PageServerLoad } from './$types';

const eventId = (raw: string | undefined) => {
	const id = Number(raw);
	return Number.isInteger(id) && id > 0 ? id : null;
};

export const load: PageServerLoad = async ({ params }) => {
	const id = eventId(params.id);
	const data = id ? await eventPrizes(id) : null;
	if (!data) error(404, 'Not found');
	return { ...data, maxPositions: MAX_POSITIONS, maxParts: MAX_PARTS };
};

const guard = (event: RequestEvent) => {
	const t = (text: string, replacements?: Record<string, string | number>) => translate(event.locals.locale, text, replacements);
	const id = eventId(event.params.id);
	const limited = !hit(`hk-prizes:${event.locals.user!.id}`, 30, 60_000);
	return { t, id, limited };
};

const missedText = (t: (text: string, r?: Record<string, string | number>) => string, reasons: string[]) =>
	reasons.length ? ` ${t('Some parts did not arrive and can be handed over again: :reasons', { reasons: [...new Set(reasons.map((r) => t(r)))].join(' ') })}` : '';

export const actions: Actions = {
	save: async (event) => {
		const { t, id, limited } = guard(event);
		if (limited) return fail(429, { error: t('Too many attempts. Please wait a minute and try again.') });
		const data = id ? await eventPrizes(id) : null;
		if (!id || !data) return fail(404, { error: t('Not found') });
		const prizes = readPrizes(
			await event.request.formData(),
			data.currencies.map((c) => c.type)
		);
		if (!(prizes instanceof Map)) return fail(422, { error: t(prizes.error, { position: prizes.position }) });
		await savePrizes(id, prizes);
		await audit(event, 'event.prizes', `#${id} ${data.event.title}`, Object.fromEntries(prizes));
		return { success: t('The prizes are saved. Winners named before keep what they were given.') };
	},
	award: async (event) => {
		const { t, id, limited } = guard(event);
		if (limited) return fail(429, { error: t('Too many attempts. Please wait a minute and try again.') });
		if (!id) return fail(404, { error: t('Not found') });
		const form = await event.request.formData();
		const position = Number(form.get('position'));
		const username = String(form.get('username') ?? '').trim();
		if (!Number.isInteger(position) || position < 1 || position > MAX_POSITIONS || !username) return fail(422, { error: t('Choose a position and write the name of the winner.') });
		const staff = event.locals.user!;
		const outcome = await awardWinner(id, position, username, { id: staff.id, owner: await isTopRank(staff.rank) });
		if (outcome.result !== 'done') {
			const refused = {
				self: [403, 'You can only change players of a lower rank than your own.'],
				noPlayer: [422, 'That player does not exist.'],
				noPrize: [422, 'This position has no prize yet.'],
				positionTaken: [409, 'This position already has a winner.'],
				alreadyWon: [409, 'This player already won a position of this event.']
			} as const;
			const [status, text] = refused[outcome.result];
			return fail(status, { error: t(text) });
		}
		await audit(event, 'event.winner', `#${id}`, { position, username, missed: outcome.missed });
		return { success: t(':name won position :position.', { name: username, position }) + missedText(t, outcome.reasons) };
	},
	retry: async (event) => {
		const { t, limited } = guard(event);
		if (limited) return fail(429, { error: t('Too many attempts. Please wait a minute and try again.') });
		const winner = Number((await event.request.formData()).get('winner'));
		const outcome = Number.isInteger(winner) && winner > 0 ? await retryMissed(winner) : null;
		if (!outcome) return fail(409, { error: t('Nothing is left to hand over. Reload the page.') });
		await audit(event, 'event.winner.retry', `#${event.params.id}`, { winner, missed: outcome.missed });
		return { success: t('Handed over again.') + missedText(t, outcome.reasons) };
	},
	remove: async (event) => {
		const { t, limited } = guard(event);
		if (limited) return fail(429, { error: t('Too many attempts. Please wait a minute and try again.') });
		const winner = Number((await event.request.formData()).get('winner'));
		if (!Number.isInteger(winner) || winner < 1 || !(await removeWinner(winner))) return fail(404, { error: t('Not found') });
		await audit(event, 'event.winner.remove', `#${event.params.id}`, { winner });
		return { success: t('The winner is off the list; what they were given stays theirs.') };
	}
};
