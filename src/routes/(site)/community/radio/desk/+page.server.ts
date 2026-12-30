import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { audit } from '#lib/server/housekeeping/audit.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import { allStations, answerRequest, currentBroadcast, endLive, goLive, isDj, isRadioStaff, MAX_LIVE_MINUTES, openRequests, radioNow, radioOnSite, schedule } from '#lib/server/radio.ts';
import { hit } from '#lib/server/ratelimit.ts';
import { settings } from '#lib/server/settings.ts';
import type { Actions, PageServerLoad } from './$types';

/** The DJ desk: going live, the listeners' requests and the DJ's own coming shows. Only for DJs (radio_dj) and staff. */
export const load: PageServerLoad = async ({ locals, depends }) => {
	depends('radio:desk');
	if (!(await radioOnSite())) error(404, 'Not found');
	if (!locals.user) redirect(303, '/');
	if (!(await isDj(locals.user))) error(403, 'Forbidden');

	const user = locals.user;
	const [current, staff, stations, shows, values] = await Promise.all([currentBroadcast(), isRadioStaff(user), allStations(), schedule(7), settings()]);
	const mine = current !== null && Number(current.user_id) === user.id;
	return {
		live: current && (await radioNow()).live,
		likes: Number(current?.likes ?? 0),
		mine,
		staff,
		// The requests are for the DJ on the air (and staff): another DJ does not read them.
		requests: current && (mine || staff) ? await openRequests(current.id) : [],
		stations: stations.map(({ id, name, kind }) => ({ id, name, kind })),
		shows: shows.filter((show) => show.dj?.toLowerCase() === user.username.toLowerCase()).slice(0, 8),
		info: values.get('radio_dj_info') ?? '',
		maxMinutes: MAX_LIVE_MINUTES
	};
};

const dj = async ({ locals }: RequestEvent) => {
	const t = (text: string, replace?: Record<string, string | number>) => translate(locals.locale, text, replace);
	if (!locals.user || !(await radioOnSite()) || !(await isDj(locals.user))) return { user: null, t, refused: fail(403, { error: t('You are not a DJ of this radio.') }) };
	if (!hit(`radio-desk:${locals.user.id}`, 60, 60_000)) return { user: null, t, refused: fail(429, { error: t('Too many attempts. Please wait a minute and try again.') }) };
	return { user: locals.user, t, refused: null };
};

export const actions: Actions = {
	live: async (event) => {
		const { user, t, refused } = await dj(event);
		if (!user) return refused;
		const form = await event.request.formData();
		const title = String(form.get('title') ?? '').replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim();
		const stationId = Number(form.get('station'));
		const minutes = Number(form.get('minutes'));
		if (!title || title.length > 80) return fail(422, { error: t('Give your show a name (at most 80 characters).') });
		if (!Number.isInteger(stationId) || !Number.isInteger(minutes) || minutes < 5 || minutes > MAX_LIVE_MINUTES) return fail(422, { error: t('Choose a station and how long you are live.') });

		const result = await goLive(user, { title, stationId, minutes }, form.has('takeover') && (await isRadioStaff(user)));
		if (result === 'station') return fail(422, { error: t('Choose a station and how long you are live.') });
		if (result === 'busy') return fail(409, { error: t('Another DJ is live right now.') });
		await audit(event, 'radio.live', user.id, { title, station: stationId, minutes });
		return { success: t('You are live!') };
	},
	stop: async (event) => {
		const { user, t, refused } = await dj(event);
		if (!user) return refused;
		if (!(await endLive(user, await isRadioStaff(user)))) return fail(409, { error: t('Nobody is live right now.') });
		await audit(event, 'radio.stop', user.id);
		return { success: t('The broadcast has ended.') };
	},
	answer: async (event) => {
		const { user, t, refused } = await dj(event);
		if (!user) return refused;
		const form = await event.request.formData();
		const id = Number(form.get('request'));
		const current = await currentBroadcast();
		if (!Number.isInteger(id) || !current || (Number(current.user_id) !== user.id && !(await isRadioStaff(user)))) return fail(409, { error: t('Nobody is live right now.') });
		await answerRequest(current.id, id, form.get('status') === 'played' ? 'played' : 'dropped');
		return {};
	}
};
