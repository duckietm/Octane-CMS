import { error, fail, redirect } from '@sveltejs/kit';
import { badgeTemplate, badgeUrl } from '#lib/server/groups.ts';
import {
	buyHomeItem,
	CANVAS,
	deleteMessage,
	ensureDefaultHome,
	HomeError,
	homeBalances,
	homeOwner,
	inventory,
	NOTE_THEMES,
	placedItems,
	postMessage,
	rateHome,
	readLayout,
	saveLayout,
	shopCategories,
	WIDGET_THEMES,
	widgetData,
	type WidgetKind
} from '#lib/server/homes.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import { hit } from '#lib/server/ratelimit.ts';
import type { Actions, PageServerLoad, RequestEvent } from './$types';

const pageParam = (value: string | null) => Math.max(1, Math.min(10_000, Number.parseInt(value ?? '1', 10) || 1));

export const load: PageServerLoad = async ({ params, locals, url }) => {
	const owner = await homeOwner(params.username);

	if (!owner) error(404, 'Home not found');

	// Only for signed-in viewers: a crawler going through every name must not write rows (and lock players) for each.
	if (locals.user) await ensureDefaultHome(owner.id);

	const isMe = locals.user?.id === owner.id;
	const placed = await placedItems(owner.id);
	const kinds = new Set(placed.items.map((item) => item.widget).filter((kind): kind is WidgetKind => kind !== null));
	const [widgets, groupBadges, editor] = await Promise.all([
		widgetData(owner, locals.user?.id ?? null, kinds, { badges: pageParam(url.searchParams.get('badges')), friends: pageParam(url.searchParams.get('friends')) }),
		badgeTemplate(),
		isMe ? Promise.all([inventory(owner.id), shopCategories(), homeBalances(owner.id)]).then(([items, categories, balance]) => ({ inventory: items, categories, balance })) : Promise.resolve(null)
	]);

	return {
		owner,
		isMe,
		signedIn: locals.user !== null,
		background: placed.background,
		items: placed.items,
		// A home shows group badges only when staff said where they are.
		widgets: { ...widgets, groups: widgets.groups?.map((group) => ({ ...group, badge: groupBadges ? badgeUrl(groupBadges, group.badge) : null })) },
		editor,
		canvas: CANVAS,
		noteThemes: [...NOTE_THEMES],
		widgetThemes: [...WIDGET_THEMES]
	};
};

const signedIn = (event: RequestEvent) => event.locals.user ?? redirect(303, '/');

const translator = (event: RequestEvent) => (text: string, replacements?: Record<string, string | number>) => translate(event.locals.locale, text, replacements);

const ownerOf = async (event: RequestEvent) => (await homeOwner(event.params.username)) ?? error(404, 'Home not found');

const tooMany = (event: RequestEvent, action: string) => fail(429, { action, error: translator(event)('Too many attempts. Please wait a minute and try again.') });

const failed = (event: RequestEvent, action: string, failure: unknown) => {
	if (failure instanceof HomeError) return fail(422, { action, error: translator(event)(failure.message, failure.replacements) });
	throw failure;
};

export const actions: Actions = {
	save: async (event) => {
		const user = signedIn(event);
		const owner = await ownerOf(event);
		const t = translator(event);

		if (owner.id !== user.id) error(403);
		if (!hit(`home-save:${user.id}`, 10, 60_000)) return tooMany(event, 'save');

		const layout = readLayout(String((await event.request.formData()).get('layout') ?? ''));

		if (!layout) return fail(400, { action: 'save', error: t('Failed to save home.') });

		try {
			await saveLayout(user.id, layout);
		} catch (failure) {
			return failed(event, 'save', failure);
		}

		return { action: 'save', success: t('Home saved successfully.') };
	},
	buy: async (event) => {
		const user = signedIn(event);
		const owner = await ownerOf(event);
		const t = translator(event);

		if (owner.id !== user.id) error(403);
		if (!hit(`home-buy:${user.id}`, 30, 60_000)) return tooMany(event, 'buy');

		const form = await event.request.formData();

		try {
			const bought = await buyHomeItem(user.id, Number(form.get('item_id')) || 0, Number(form.get('quantity')) || 1);

			return { action: 'buy', success: t('You bought :item.', { item: bought.item.name }), bought, balance: await homeBalances(user.id) };
		} catch (failure) {
			return failed(event, 'buy', failure);
		}
	},
	message: async (event) => {
		const user = signedIn(event);
		const owner = await ownerOf(event);

		if (!hit(`home-message:${user.id}`, 10, 60_000)) return tooMany(event, 'message');

		try {
			await postMessage(user.id, owner.id, String((await event.request.formData()).get('content') ?? ''));
		} catch (failure) {
			return failed(event, 'message', failure);
		}

		return { action: 'message', success: translator(event)('Your message has been posted.') };
	},
	deleteMessage: async (event) => {
		const user = signedIn(event);
		const owner = await ownerOf(event);
		const removed = await deleteMessage(user.id, owner.id, Number((await event.request.formData()).get('message_id')) || 0);

		return removed ? { action: 'message', success: translator(event)('The message has been removed.') } : fail(404, { action: 'message', error: translator(event)('This message does not exist.') });
	},
	rate: async (event) => {
		const user = signedIn(event);
		const owner = await ownerOf(event);

		if (!hit(`home-rate:${user.id}`, 10, 60_000)) return tooMany(event, 'rate');

		try {
			await rateHome(user.id, owner.id, Number((await event.request.formData()).get('rating')) || 0);
		} catch (failure) {
			return failed(event, 'rate', failure);
		}

		return { action: 'rate', success: translator(event)('Rating submitted successfully.') };
	}
};
