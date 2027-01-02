import { json } from '@sveltejs/kit';
import { translate } from '#lib/server/i18n/translate.ts';
import { askDj, forPlayer, likeBroadcast, MAX_OPEN, radioNow } from '#lib/server/radio.ts';
import { hit } from '#lib/server/ratelimit.ts';
import type { RequestHandler } from './$types';

/** The stations of this moment, who is live and what comes next: asked now and then by the players (website and game). */
export const GET: RequestHandler = async ({ locals }) => {
	if (!locals.user) return json({ error: 'login' }, { status: 401 });
	return json(await forPlayer(await radioNow(), locals.user), { headers: { 'cache-control': 'private, max-age=5' } });
};

/** A listener's heart ({ action: 'like' }) or request ({ action: 'ask', kind, message }) for the DJ on the air. JSON only (csrf.ts). */
export const POST: RequestHandler = async ({ request, locals }) => {
	const t = (text: string, values?: Record<string, string | number>) => translate(locals.locale, text, values);
	const no = (status: number, error: string) => json({ error }, { status });
	if (!locals.user) return no(401, t('Log in first.'));
	if (!/^application\/json\b/i.test(request.headers.get('content-type') ?? '')) return no(415, 'JSON');

	const body = (await request.json().catch(() => null)) as { action?: unknown; kind?: unknown; message?: unknown } | null;
	if (body?.action === 'like') {
		if (!hit(`radio-like:${locals.user.id}`, 20, 60_000)) return no(429, t('Too many attempts. Please wait a minute and try again.'));
		const result = await likeBroadcast(locals.user);
		return result ? json(result) : no(409, t('Nobody is live right now.'));
	}
	if (body?.action === 'ask') {
		if (!hit(`radio-ask:${locals.user.id}`, 6, 60_000)) return no(429, t('Too many attempts. Please wait a minute and try again.'));
		const result = await askDj(locals.user, String(body.kind ?? ''), String(body.message ?? '').slice(0, 1000));
		if (result === 'sent') return json({ sent: true });
		if (result === 'off') return no(409, t('Nobody is live right now.'));
		if (result === 'words') return no(422, t('Your message contains words that are not allowed.'));
		if (result === 'full') return no(422, t('You already have :count requests waiting. The DJ will get to them.', { count: MAX_OPEN }));
		return no(422, t('Write a short message.'));
	}
	return no(400, 'action');
};
