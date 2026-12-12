import { fail } from '@sveltejs/kit';
import { audit } from '#lib/server/housekeeping/audit.ts';
import { pageOf, privateChat, readChatFilter, roomChat, unixFrom } from '#lib/server/housekeeping/moderation.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import { hasPermission } from '#lib/server/permissions.ts';
import { isTopRank } from '#lib/server/housekeeping/users.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url, locals }) => {
	const filter = readChatFilter(url);
	const page = pageOf(url.searchParams.get('page'));

	return {
		filter: { player: filter.player, room: filter.room, text: filter.text, from: url.searchParams.get('from') ?? '', to: url.searchParams.get('to') ?? '' },
		page,
		mayReadPrivate: await hasPermission(locals.user?.rank, 'housekeeping_chatlogs_private'),
		...(await roomChat(filter, page))
	};
};

export const actions: Actions = {
	/** Private messages: a form post (never a link, so a preload cannot open them), always written to the housekeeping log. */
	private: async (event) => {
		const t = (text: string) => translate(event.locals.locale, text);

		if (!(await hasPermission(event.locals.user?.rank, 'housekeeping_chatlogs_private'))) return fail(403, { error: t('You do not have permission to do this.') });

		const form = await event.request.formData();
		const filter = {
			player: String(form.get('player') ?? '').trim().slice(0, 50),
			room: null,
			text: String(form.get('text') ?? '').trim().slice(0, 100),
			from: unixFrom(String(form.get('from') ?? '')),
			to: unixFrom(String(form.get('to') ?? ''))
		};
		const page = pageOf(String(form.get('page') ?? '1'));

		if (!filter.player) return fail(422, { error: t('Private messages are read per player: enter a player name.') });

		const rank = event.locals.user?.rank ?? 0;
		const result = await privateChat(filter, page, (await isTopRank(rank)) ? null : rank);
		if (result.higherRank) {
			await audit(event, 'chatlog.private.refused', filter.player, { reason: 'rank' });
			return fail(403, { error: t('You cannot read the private messages of a player of your rank or higher.') });
		}
		await audit(event, 'chatlog.private.view', filter.player, { text: filter.text || null, page });

		return { private: { ...result, player: filter.player, text: filter.text, page } };
	}
};
