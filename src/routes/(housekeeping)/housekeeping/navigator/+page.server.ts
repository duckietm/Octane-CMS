import { fail, type RequestEvent } from '@sveltejs/kit';
import { audit } from '#lib/server/housekeeping/audit.ts';
import { reloadEmulator } from '#lib/server/housekeeping/hotel.ts';
import { addListRoom, deleteCategory, deleteList, LIMITS, navigatorOverview, readCategory, readList, removeListRoom, saveCategory, saveList, setListRoomVisible } from '#lib/server/housekeeping/navigator.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import { rconReachable } from '#lib/server/rcon.ts';
import { hit } from '#lib/server/ratelimit.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const [overview, live] = await Promise.all([navigatorOverview(), rconReachable()]);
	return { ...overview, live, limits: LIMITS };
};

const idOf = (form: FormData, name = 'id') => {
	const id = Number(form.get(name));
	return Number.isInteger(id) && id > 0 ? id : null;
};

/**
 * Every change: not too many at once, the change itself (a text for staff when it is refused), the housekeeping log,
 * then a navigator reload so players see it without a restart.
 */
const change = async (event: RequestEvent, run: (form: FormData) => Promise<{ audit: [string, string | number, Record<string, unknown>?] } | string>) => {
	const t = (text: string) => translate(event.locals.locale, text);
	if (!hit(`hk-navigator:${event.locals.user!.id}`, 40, 60_000)) return fail(429, { error: t('Too many attempts. Please wait a minute and try again.') });
	const outcome = await run(await event.request.formData());
	if (typeof outcome === 'string') return fail(422, { error: t(outcome) });
	await audit(event, outcome.audit[0], outcome.audit[1], outcome.audit[2] ?? null);
	const reload = await reloadEmulator('navigator');
	return { success: t(reload === 'reloaded' ? 'Saved. The navigator in the hotel shows it now.' : 'Saved. The hotel shows it after its next navigator reload: the emulator did not answer.') };
};

export const actions: Actions = {
	saveCategory: (event) =>
		change(event, async (form) => {
			const category = readCategory(form);
			if (typeof category === 'string') return category;
			const id = idOf(form);
			const saved = await saveCategory(id, category);
			if (saved === null) return 'That category no longer exists. Reload the page.';
			return { audit: [id ? 'navigator.category.update' : 'navigator.category.create', `#${saved} ${category.caption}`] };
		}),
	deleteCategory: (event) =>
		change(event, async (form) => {
			const id = idOf(form);
			if (!id) return 'That category no longer exists. Reload the page.';
			const result = await deleteCategory(id);
			if (result === 'inUse') return 'Rooms are filed under this category: move them to another one first.';
			if (result === 'missing') return 'That category no longer exists. Reload the page.';
			return { audit: ['navigator.category.delete', `#${id}`] };
		}),
	saveList: (event) =>
		change(event, async (form) => {
			const list = readList(form);
			if (typeof list === 'string') return list;
			const id = idOf(form);
			const saved = await saveList(id, list);
			if (saved === null) return 'That list no longer exists. Reload the page.';
			return { audit: [id ? 'navigator.list.update' : 'navigator.list.create', `#${saved} ${list.name}`] };
		}),
	deleteList: (event) =>
		change(event, async (form) => {
			const id = idOf(form);
			if (!id) return 'That list no longer exists. Reload the page.';
			const result = await deleteList(id);
			if (result === 'notEmpty') return 'Take the rooms out of this list first.';
			if (result === 'missing') return 'That list no longer exists. Reload the page.';
			return { audit: ['navigator.list.delete', `#${id}`] };
		}),
	addRoom: (event) =>
		change(event, async (form) => {
			const list = idOf(form, 'list');
			const room = idOf(form, 'room');
			if (!list) return 'That list no longer exists. Reload the page.';
			if (!room) return 'Write the number of a room.';
			const result = await addListRoom(list, room);
			if (result === 'noList') return 'That list no longer exists. Reload the page.';
			if (result === 'noRoom') return 'There is no room with that number.';
			if (result === 'duplicate') return 'That room is already in this list.';
			return { audit: ['navigator.list.room.add', `#${list}`, { room }] };
		}),
	roomVisible: (event) =>
		change(event, async (form) => {
			const list = idOf(form, 'list');
			const room = idOf(form, 'room');
			const visible = form.get('visible') === '1';
			if (!list || !room || !(await setListRoomVisible(list, room, visible))) return 'That room is no longer in this list. Reload the page.';
			return { audit: [visible ? 'navigator.list.room.show' : 'navigator.list.room.hide', `#${list}`, { room }] };
		}),
	removeRoom: (event) =>
		change(event, async (form) => {
			const list = idOf(form, 'list');
			const room = idOf(form, 'room');
			if (!list || !room || !(await removeListRoom(list, room))) return 'That room is no longer in this list. Reload the page.';
			return { audit: ['navigator.list.room.remove', `#${list}`, { room }] };
		})
};
