import { error, fail, type RequestEvent } from '@sveltejs/kit';
import { canUse } from '#lib/server/housekeeping/access.ts';
import { visibleBelow } from '#lib/server/housekeeping/addresses.ts';
import { audit } from '#lib/server/housekeeping/audit.ts';
import { BAN_TYPES, banUser, isTopRank, ranks, resetTwoFactor, seesPrivate, StaffActionError, unbanUser, updateUser, userForEdit } from '#lib/server/housekeeping/users.ts';
import { badgesOf, giveBadge, HotelBadgeError, takeBadge } from '#lib/server/housekeeping/hotelBadges.ts';
import { changeCurrency, MAX_CHANGE, walletOf, WalletError } from '#lib/server/housekeeping/wallet.ts';
import { translate } from '#lib/server/i18n/translate.ts';
import { hasPermission } from '#lib/server/permissions.ts';
import { hit } from '#lib/server/ratelimit.ts';
import { adjustBalance, money, shopBalance } from '#lib/server/shop.ts';
import { liveAction, MUTE_MAX_MINUTES, sharedAccounts, type LiveAction, type LiveResult } from '#lib/server/housekeeping/playerTools.ts';
import { rconReachable } from '#lib/server/rcon.ts';
import { activityTab, readTab, TABS, type Tab } from '#lib/server/housekeeping/playerActivity.ts';
import { endOtherSessions } from '#lib/server/auth/session.ts';
import { changeMember, listRoles, playerById, rolesOf } from '#lib/server/housekeeping/roles.ts';
import { activeTimedRank, endTimedRank, RANK_DAYS, setRank } from '#lib/server/housekeeping/rankChanges.ts';
import { addNote, mayRemoveNote, mayUseNotes, NOTE_MAX, notesOf, pinNote, removeNote, StaffNoteError } from '#lib/server/housekeeping/staffNotes.ts';
import type { Section } from '#lib/server/housekeeping/access.ts';
import type { Actions, PageServerLoad } from './$types';

/** The housekeeping section an activity tab belongs to: who cannot open that section does not get the tab. */
const TAB_SECTION: Record<Tab, Section> = { rooms: 'users', tickets: 'tickets', reports: 'reports', sanctions: 'bans', shop: 'shop', sessions: 'users', ranks: 'users' };

export const load: PageServerLoad = async ({ params, locals, url }) => {
	const user = await userForEdit(Number(params.id) || 0);

	if (!user) error(404, 'Player not found');

	// Where those above a staff member connect from, and their mail, is not for them (as on the Multi-accounts page).
	const below = visibleBelow(locals.user!.rank, await isTopRank(locals.user!.rank));
	const open = seesPrivate({ id: locals.user!.id, below }, user);

	const tabs: Tab[] = [];
	for (const tab of TABS) if (await canUse(locals.user, TAB_SECTION[tab])) tabs.push(tab);
	const requested = readTab(url.searchParams.get('tab'));
	// Without ?tab= the first tab opens, so the page never ends on an empty panel.
	const tab = requested && tabs.includes(requested) ? requested : (tabs[0] ?? null);

	return {
		player: { ...user, ...(open ? {} : { mail: null, ip_current: '–', ip_register: '–' }), two_factor_confirmed_at: undefined },
		ranks: await ranks(),
		rankDays: RANK_DAYS,
		timedRank: await activeTimedRank(user.id).then((timed) => timed && { rank: timed.rank, returnRank: timed.returnRank, expiresAt: timed.expiresAt.toISOString() }),
		banTypes: BAN_TYPES,
		canBan: await canUse(locals.user, 'bans'),
		canShop: await canUse(locals.user, 'shop'),
		canBadges: await canUse(locals.user, 'badges'),
		// Website roles: who may open Housekeeping → Website roles sees them here and gives or takes them.
		roles: (await canUse(locals.user, 'roles')) ? { has: await rolesOf(user.id), all: (await listRoles()).map((role) => ({ id: role.id, name: role.name })) } : null,
		badges: (await canUse(locals.user, 'badges')) ? await badgesOf(user.id) : [],
		wallet: (await canChangeCurrencies(locals.user!)) ? await walletOf(user.id) : null,
		maxChange: MAX_CHANGE,
		balance: money(await shopBalance(user.id), locals.locale),
		canEdit: user.id === locals.user!.id || user.rank < locals.user!.rank,
		// Shop balance and hotel currencies: one's own only for the owner (as the actions check).
		mayMoney: user.id === locals.user!.id ? await isTopRank(locals.user!.rank) : user.rank < locals.user!.rank,
		shared: open ? await sharedAccounts(user, below) : [],
		// Staff notes: only on a player below one's own rank (staffNotes.ts mayUseNotes).
		notes: mayUseNotes(locals.user!, user)
			? { max: NOTE_MAX, list: (await notesOf(user.id)).map((note) => ({ ...note, authorRank: undefined, mayRemove: mayRemoveNote(locals.user!, note) })) }
			: null,
		// Kick, alert and mute: for who may ban, on a player below their rank who is in the hotel now.
		live: (await canUse(locals.user, 'bans')) && user.rank < locals.user!.rank && user.online ? await rconReachable() : null,
		muteMax: MUTE_MAX_MINUTES,
		tabs,
		// Only the open tab is read; the others load when staff open them.
		activity: tab ? await activityTab(tab, user.id, { notes: mayUseNotes(locals.user!, user), addresses: open }) : null
	};
};

const LIVE_OUTCOME: Record<Exclude<LiveResult, 'done'>, string> = {
	offline: 'The player is not in the hotel any more.',
	unreachable: 'The emulator cannot be reached right now, so nothing happened.',
	unknown: 'The emulator did not answer in time: it may have done it.'
};
const LIVE_DONE: Record<LiveAction['kind'], string> = {
	kick: 'The player has been sent out of the hotel.',
	alert: 'The alert has been sent.',
	mute: 'The player is muted.'
};

/** Kick, alert or mute a player in the hotel: who may ban, a player below their rank, never themselves. */
const live = (kind: LiveAction['kind']) => async (event: RequestEvent) => {
	const t = (text: string) => translate(event.locals.locale, text);
	if (!(await canUse(event.locals.user, 'bans'))) error(403);
	const target = await userForEdit(id(event));
	if (!target) error(404, 'Player not found');
	if (target.id === event.locals.user!.id || target.rank >= event.locals.user!.rank) return fail(403, { action: 'live', error: t('You can only change players of a lower rank than your own.') });

	let action: LiveAction = { kind: 'kick' };
	if (kind === 'alert') {
		const message = String((await event.request.formData()).get('message') ?? '').trim();
		if (message.length < 1 || message.length > 500) return fail(422, { action: 'live', error: t('Write a message of up to 500 characters.') });
		action = { kind, message };
	} else if (kind === 'mute') {
		const minutes = Number((await event.request.formData()).get('minutes'));
		if (!Number.isInteger(minutes) || minutes < 1 || minutes > MUTE_MAX_MINUTES) return fail(422, { action: 'live', error: t('Choose how long the mute lasts.') });
		action = { kind, minutes };
	}

	const result = await liveAction(target.id, action);
	if (result !== 'done') return fail(result === 'offline' ? 409 : 503, { action: 'live', error: t(LIVE_OUTCOME[result]) });
	await audit(event, `user.${kind}`, target.id, action.kind === 'alert' ? { message: action.message } : action.kind === 'mute' ? { minutes: action.minutes } : null);
	return { action: 'live', success: t(LIVE_DONE[kind]) };
};

const canChangeCurrencies = (user: { id: number; rank: number }) => hasPermission(user, 'housekeeping_currencies');

/**
 * Gifts (badges, currency, shop balance): only to players below one's own rank. Giving to oneself is for the
 * hotel's owner (top rank) only, so no other staff member can hand themselves credits or badges.
 */
const mayChange = async (event: RequestEvent, target: { id: number; rank: number }): Promise<boolean> => {
	const me = event.locals.user!;
	return target.id === me.id ? isTopRank(me.rank) : target.rank < me.rank;
};

const actor = (event: RequestEvent) => ({ id: event.locals.user!.id, rank: event.locals.user!.rank });

/** Adding, removing or pinning a staff note: only on a player below one's own rank. */
const noteAction = (run: (event: RequestEvent, form: FormData, userId: number) => Promise<string>) => async (event: RequestEvent) => {
	const t = (text: string) => translate(event.locals.locale, text);
	const target = await userForEdit(id(event));
	if (!target) error(404, 'Player not found');
	if (!mayUseNotes(actor(event), target)) return fail(403, { action: 'note', error: t('You can only change players of a lower rank than your own.') });

	try {
		return { action: 'note', success: t(await run(event, await event.request.formData(), target.id)) };
	} catch (problem) {
		if (problem instanceof StaffNoteError) return fail(422, { action: 'note', error: t(problem.message) });
		throw problem;
	}
};
const id = (event: RequestEvent) => Number(event.params.id) || 0;
const failed = (event: RequestEvent, action: string, problem: unknown) => {
	if (problem instanceof StaffActionError) return fail(422, { action, error: translate(event.locals.locale, problem.message) });
	throw problem;
};

/** Giving or taking a website role, by the roles' rules (housekeeping/roles.ts). */
const roleChange = async (event: RequestEvent, add: boolean) => {
	if (!(await canUse(event.locals.user, 'roles'))) error(403);
	const role = Number((await event.request.formData()).get('role_id')) || 0;

	try {
		await changeMember(actor(event), role, await playerById(id(event)), add);
		await audit(event, add ? 'role.member.add' : 'role.member.remove', role, { user: id(event) });
	} catch (problem) {
		return failed(event, 'roles', problem);
	}

	return { action: 'roles', success: translate(event.locals.locale, add ? 'The role has been given.' : 'The role has been taken away.') };
};

/** Giving or taking a badge: badge rights, and (as every change here) only for players below one's own rank. */
const badgeAction = (give: boolean) => async (event: RequestEvent) => {
	if (!(await canUse(event.locals.user, 'badges'))) error(403);

	const target = await userForEdit(id(event));
	if (!target) error(404, 'Player not found');
	if (!(await mayChange(event, target))) return fail(403, { action: 'badge', error: translate(event.locals.locale, 'You can only change players of a lower rank than your own.') });

	const code = String((await event.request.formData()).get('code') ?? '').trim();

	try {
		if (give) {
			const result = await giveBadge(target.id, code);
			if (result === 'owned') return fail(422, { action: 'badge', error: translate(event.locals.locale, 'The player already has this badge.') });
		} else {
			await takeBadge(target.id, code);
		}
	} catch (problem) {
		if (problem instanceof HotelBadgeError) return fail(422, { action: 'badge', error: translate(event.locals.locale, problem.message) });
		throw problem;
	}

	await audit(event, give ? 'badge.give' : 'badge.take', target.id, { code });
	return { action: 'badge', success: translate(event.locals.locale, give ? 'The badge has been given.' : 'The badge has been taken away.') };
};

export const actions: Actions = {
	noteAdd: noteAction(async (event, form, userId) => {
		const noteId = await addNote(actor(event), userId, String(form.get('body') ?? ''));
		await audit(event, 'user.note.add', userId, { note_id: noteId });
		return 'The note has been added.';
	}),
	noteRemove: noteAction(async (event, form, userId) => {
		const noteId = Number(form.get('note')) || 0;
		const removed = await removeNote(actor(event), userId, noteId);
		await audit(event, 'user.note.remove', userId, { note_id: noteId, ...removed });
		return 'The note has been removed.';
	}),
	notePin: noteAction(async (_event, form, userId) => {
		const pinned = form.get('pinned') === '1';
		await pinNote(userId, Number(form.get('note')) || 0, pinned);
		return pinned ? 'The note is pinned.' : 'The note is no longer pinned.';
	}),
	kick: live('kick'),
	alert: live('alert'),
	mute: live('mute'),
	currency: async (event) => {
		const t = (text: string, replacements?: Record<string, string | number>) => translate(event.locals.locale, text, replacements);

		if (!(await canChangeCurrencies(event.locals.user!))) error(403);

		const target = await userForEdit(id(event));
		if (!target) error(404, 'Player not found');
		if (!(await mayChange(event, target))) return fail(403, { action: 'currency', error: t('You can only change players of a lower rank than your own.') });
		if (!hit(`currency:${event.locals.user!.id}`, 30, 60_000)) return fail(429, { action: 'currency', error: t('Too many attempts. Please wait a minute and try again.') });

		const form = await event.request.formData();
		const type = Number(form.get('type'));
		const text = String(form.get('amount') ?? '').trim();
		const amount = /^\d{1,7}$/.test(text) ? Number(text) * (form.get('direction') === 'take' ? -1 : 1) : 0;
		const currency = (await walletOf(target.id)).currencies.find((entry) => entry.type === type);

		if (!currency) return fail(422, { action: 'currency', error: t('This currency does not exist.') });
		if (amount === 0 || Math.abs(amount) > MAX_CHANGE) return fail(422, { action: 'currency', error: t('Enter a whole number from 1 to :max.', { max: MAX_CHANGE.toLocaleString(event.locals.locale) }) });

		try {
			const how = await changeCurrency(target.id, type, amount);
			await audit(event, 'user.currency', target.id, { type, currency: currency.name, change: amount, how });
			return { action: 'currency', success: t(amount > 0 ? ':amount :currency given.' : ':amount :currency taken.', { amount: Math.abs(amount).toLocaleString(event.locals.locale), currency: t(currency.name) }) };
		} catch (problem) {
			if (problem instanceof WalletError) return fail(422, { action: 'currency', error: t(problem.message) });
			throw problem;
		}
	},
	giveBadge: badgeAction(true),
	takeBadge: badgeAction(false),
	balance: async (event) => {
		if (!(await canUse(event.locals.user, 'shop'))) error(403);

		const target = await userForEdit(id(event));
		if (!target) error(404, 'Player not found');
		if (!(await mayChange(event, target))) return fail(403, { action: 'balance', error: translate(event.locals.locale, 'You can only change players of a lower rank than your own.') });

		const cents = Math.round(Number(String((await event.request.formData()).get('amount') ?? '').replace(',', '.')) * 100);

		if (!Number.isFinite(cents) || cents === 0 || Math.abs(cents) > 100_000_000) return fail(422, { action: 'balance', error: translate(event.locals.locale, 'Enter an amount like 5 or -2.50.') });

		const next = await adjustBalance(id(event), cents);
		await audit(event, 'user.shop_balance', id(event), { change: cents, balance: next });

		return { action: 'balance', success: translate(event.locals.locale, 'The shop balance is now :amount.', { amount: money(next, event.locals.locale) }) };
	},
	update: async (event) => {
		const form = await event.request.formData();

		try {
			const change = await updateUser(actor(event), id(event), {
				motto: String(form.get('motto') ?? '').trim(),
				mail: String(form.get('mail') ?? '').trim()
			});
			await audit(event, 'user.update', id(event), change);
		} catch (problem) {
			return failed(event, 'update', problem);
		}

		return { action: 'update', success: translate(event.locals.locale, 'The player has been saved.') };
	},
	rank: async (event) => {
		const form = await event.request.formData();
		const days = Number(form.get('days')) || null;

		try {
			const change = await setRank(actor(event), id(event), { rank: Number(form.get('rank')) || 0, days, reason: String(form.get('reason') ?? '').trim() });
			await audit(event, 'user.rank', id(event), change);
		} catch (problem) {
			return failed(event, 'rank', problem);
		}

		return { action: 'rank', success: translate(event.locals.locale, days ? 'The rank has been given for :days days.' : 'The rank has been saved.', { days: days ?? 0 }) };
	},
	roleAdd: (event) => roleChange(event, true),
	roleRemove: (event) => roleChange(event, false),
	endTimedRank: async (event) => {
		try {
			const change = await endTimedRank(actor(event), id(event));
			await audit(event, 'user.rank.timed_end', id(event), change);
		} catch (problem) {
			return failed(event, 'endTimedRank', problem);
		}

		return { action: 'endTimedRank', success: translate(event.locals.locale, 'The timed rank has ended; the player is back on their earlier rank.') };
	},
	resetTwoFactor: async (event) => {
		const target = await userForEdit(id(event));

		// Never one's own: that goes through the account settings, which ask for the password first.
		if (!target || target.rank >= event.locals.user!.rank) return fail(403, { action: 'resetTwoFactor', error: translate(event.locals.locale, 'You can only change players of a lower rank than your own.') });

		await resetTwoFactor(target.id);
		await audit(event, 'user.two_factor_reset', target.id);

		return { action: 'resetTwoFactor', success: translate(event.locals.locale, 'Two-factor authentication has been switched off for this player.') };
	},
	/** Signs the player out of the website everywhere (a stolen or shared account); the game ticket goes too. */
	endSessions: async (event) => {
		const target = await userForEdit(id(event));

		if (!target || target.rank >= event.locals.user!.rank) return fail(403, { action: 'endSessions', error: translate(event.locals.locale, 'You can only change players of a lower rank than your own.') });

		await endOtherSessions(target.id);
		await audit(event, 'user.sessions_end', target.id);

		return { action: 'endSessions', success: translate(event.locals.locale, 'The player is signed out of the website everywhere.') };
	},
	ban: async (event) => {
		if (!(await canUse(event.locals.user, 'bans'))) error(403);

		const form = await event.request.formData();
		const type = String(form.get('type') ?? 'account') as (typeof BAN_TYPES)[number];
		const hours = Number(form.get('hours'));
		const reason = String(form.get('reason') ?? '').trim().slice(0, 255);

		if (!BAN_TYPES.includes(type) || !Number.isInteger(hours) || hours < 1 || !reason) {
			return fail(422, { action: 'ban', error: translate(event.locals.locale, 'Choose a ban type, a duration in hours and a reason.') });
		}

		try {
			await banUser(actor(event), id(event), { hours, reason, type });
			await audit(event, 'user.ban', id(event), { hours, type, reason });
		} catch (problem) {
			return failed(event, 'ban', problem);
		}

		return { action: 'ban', success: translate(event.locals.locale, 'The player has been banned.') };
	},
	unban: async (event) => {
		if (!(await canUse(event.locals.user, 'bans'))) error(403);

		try {
			await unbanUser(actor(event), id(event));
			await audit(event, 'user.unban', id(event));
		} catch (problem) {
			return failed(event, 'unban', problem);
		}

		return { action: 'unban', success: translate(event.locals.locale, 'The ban has been lifted.') };
	}
};
