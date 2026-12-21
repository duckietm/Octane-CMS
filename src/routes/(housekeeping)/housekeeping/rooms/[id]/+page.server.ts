import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { audit } from '#lib/server/housekeeping/audit.ts';
import { LIMITS, mayChangeRoom, readRoomSettings, refusalText, roomAction, roomDetail, TRADE_MODES, type RoomAction } from '#lib/server/housekeeping/rooms.ts';
import { db } from '#lib/server/database.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import { rconReachable } from '#lib/server/rcon.ts';
import { hit } from '#lib/server/ratelimit.ts';
import type { Actions, PageServerLoad } from './$types';
import { storedUserName } from '#lib/server/userNames.ts';

const roomId = (raw: string) => {
	const id = Number(raw);
	return Number.isInteger(id) && id > 0 ? id : null;
};

/** One room, its categories, whether the emulator answers and whether this staff member may change it. */
export const load: PageServerLoad = async ({ params, locals }) => {
	const id = roomId(params.id);
	const detail = id ? await roomDetail(id) : null;
	if (!detail) error(404, 'Not found');
	const [live, mayChange] = await Promise.all([rconReachable(), mayChangeRoom(locals.user!.rank, detail.room.owner.rank)]);
	return { ...detail, live, mayChange, limits: LIMITS, tradeModes: [...TRADE_MODES] };
};

const OUTCOME = {
	unreachable: 'The emulator cannot be reached right now, so nothing changed.',
	unknown: 'The emulator did not answer in time: it may have done it. Reload the page before trying again.'
} as const;

const DONE: Record<RoomAction['kind'], string> = {
	settings: 'The room is saved; players inside see it at once.',
	open: 'The door is open.',
	close: 'The door now has a doorbell.',
	mute: 'Done.',
	kickAll: 'Everybody has been sent out of the room.',
	transfer: 'The room has a new owner.',
	delete: 'The room is deleted.'
};

/**
 * Every change: the room must exist, the staff member may change it (rank), not too many at once; then the emulator
 * does it and the housekeeping log keeps it.
 */
const act = async (event: RequestEvent, build: (form: FormData, detail: NonNullable<Awaited<ReturnType<typeof roomDetail>>>) => Promise<RoomAction | string>) => {
	const t = (text: string, replacements?: Record<string, string | number>) => translate(event.locals.locale, text, replacements);
	const me = event.locals.user!;
	if (!hit(`hk-rooms:${me.id}`, 30, 60_000)) return fail(429, { error: t('Too many attempts. Please wait a minute and try again.') });
	const id = roomId(event.params.id ?? '');
	const detail = id ? await roomDetail(id) : null;
	if (!id || !detail) return fail(404, { error: t('Not found') });
	if (!(await mayChangeRoom(me.rank, detail.room.owner.rank))) return fail(403, { error: t('You can only change rooms of players below your rank.') });

	const action = await build(await event.request.formData(), detail);
	if (typeof action === 'string') return fail(422, { error: t(action) });

	const outcome = await roomAction(id, action);
	if (outcome.result === 'refused') return fail(409, { error: t(refusalText(outcome.reason)) });
	if (outcome.result !== 'done') return fail(outcome.result === 'unreachable' ? 503 : 409, { error: t(OUTCOME[outcome.result]) });

	const room = `#${id} ${detail.room.name}`;
	if (action.kind === 'settings') {
		const s = action.settings;
		const changed = [
			s.name !== detail.room.name && 'name',
			s.description !== detail.room.description && 'description',
			s.usersMax !== detail.room.usersMax && 'users_max',
			s.category !== detail.room.category && 'category',
			s.tradeMode !== detail.room.tradeMode && 'trade_mode',
			s.tags.join(';') !== detail.room.tags.join(';') && 'tags'
		].filter(Boolean);
		await audit(event, 'room.settings', room, { changed });
	} else if (action.kind === 'mute') await audit(event, action.on ? 'room.mute' : 'room.unmute', room);
	else if (action.kind === 'transfer') await audit(event, 'room.transfer', room, { from: detail.room.owner.name, to: action.ownerId });
	else await audit(event, `room.${action.kind === 'kickAll' ? 'kick_all' : action.kind}`, room, action.kind === 'delete' ? { owner: detail.room.owner.name } : null);

	if (action.kind === 'delete') redirect(303, '/housekeeping/rooms');
	return { success: t(action.kind === 'mute' ? (action.on ? 'The room is muted.' : 'The room can talk again.') : DONE[action.kind]) };
};

export const actions: Actions = {
	settings: (event) =>
		act(event, async (form, detail) => {
			const settings = readRoomSettings(
				form,
				detail.categories.map((c) => c.id)
			);
			return typeof settings === 'string' ? settings : { kind: 'settings', settings };
		}),
	open: (event) => act(event, async () => ({ kind: 'open' })),
	close: (event) => act(event, async () => ({ kind: 'close' })),
	mute: (event) => act(event, async () => ({ kind: 'mute', on: true })),
	unmute: (event) => act(event, async () => ({ kind: 'mute', on: false })),
	kickAll: (event) => act(event, async () => ({ kind: 'kickAll' })),
	transfer: (event) =>
		act(event, async (form, detail) => {
			const name = String(form.get('owner') ?? '').trim();
			if (!name) return 'Write the name of the new owner.';
			const owner = await db().selectFrom('users').select(['id']).where('username', '=', await storedUserName(name)).executeTakeFirst();
			if (!owner) return 'That player does not exist.';
			if (owner.id === detail.room.owner.id) return 'That player already owns this room.';
			return { kind: 'transfer', ownerId: owner.id };
		}),
	/** Typing the room's id is the confirmation: a room and its furni do not come back. */
	delete: (event) =>
		act(event, async (form, detail) => (String(form.get('confirm') ?? '').trim() === String(detail.room.id) ? { kind: 'delete' } : 'Type the room number to confirm.'))
};
