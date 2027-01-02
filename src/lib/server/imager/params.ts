import { figureString, parseFigure } from './figure';
import type { ActionRequest, FigureParts } from './render';

/**
 * Habbo's avatarimage query (figure or user, direction, head_direction, gesture, action, size, headonly, frame,
 * img_format) read into one fixed request. Everything is checked against short lists and small numbers; whatever is
 * not understood makes the request invalid instead of being guessed at.
 */

export type AvatarSize = 's' | 'n' | 'l';

export interface AvatarQuery {
	figure: FigureParts | null;
	user: string | null;
	direction: number;
	headDirection: number;
	gesture: string;
	actions: ActionRequest[];
	size: AvatarSize;
	headOnly: boolean;
	/** The frame asked for; null when none was: then an animated action is drawn as an animation, as Habbo does. */
	frame: number | null;
}

export class QueryError extends Error {}

const USERNAME = /^[A-Za-z0-9_.:,=!?@-]{1,50}$/;

/**
 * What an empty or unreadable figure is drawn as, like Habbo's imager (a bald figure in light skin and grey trousers),
 * instead of a broken picture on the page.
 */
export const PLACEHOLDER_FIGURE = 'hd-180-14.lg-270-63';
const MAX_ACTIONS = 5;
const MAX_FRAME = 239;

/** Gestures: Habbo's names to the action state of HabboAvatarActions. */
const GESTURES: Record<string, string> = { std: '', sml: 'sml', sad: 'sad', agr: 'agr', srp: 'srp', sur: 'srp', spk: 'talk', eyb: 'Sleep' };

/** Actions: Habbo's names (and the client's states) to the action state; `item` = takes an item / sign number. */
const ACTIONS: Record<string, { state: string; item?: boolean }> = {
	std: { state: 'std' },
	wlk: { state: 'mv' },
	mv: { state: 'mv' },
	sit: { state: 'sit' },
	lay: { state: 'lay' },
	wav: { state: 'wave' },
	wave: { state: 'wave' },
	crr: { state: 'cri', item: true },
	cri: { state: 'cri', item: true },
	drk: { state: 'usei', item: true },
	usei: { state: 'usei', item: true },
	sig: { state: 'sign', item: true },
	sign: { state: 'sign', item: true },
	respect: { state: 'respect' },
	blw: { state: 'blow' },
	blow: { state: 'blow' },
	dance: { state: 'dance', item: true },
	fx: { state: 'fx', item: true }
};

/** Sizes: Habbo's names to ours. */
const SIZES: Record<string, AvatarSize> = { s: 's', n: 'n', m: 'n', b: 'n', l: 'l' };

const direction = (value: string | null, fallback: number): number => {
	if (value === null || value === '') return fallback;
	if (!/^[0-7]$/.test(value)) throw new QueryError('direction must be 0-7');
	return Number(value);
};

export const parseQuery = (params: URLSearchParams): AvatarQuery => {
	const figureText = params.get('figure');
	const user = params.get('user');
	if (figureText === null && !user) throw new QueryError('figure or user is required');
	if (figureText !== null && user) throw new QueryError('give figure or user, not both');

	let figure: FigureParts | null = null;
	if (figureText !== null) figure = parseFigure(figureText) ?? parseFigure(PLACEHOLDER_FIGURE);
	if (user !== null && !USERNAME.test(user)) throw new QueryError('user is not valid');

	const main = direction(params.get('direction'), 2);
	const head = direction(params.get('head_direction'), main);

	const gestureName = (params.get('gesture') ?? 'std').toLowerCase();
	// hasOwn: `constructor` is in every object, and a function for a gesture cannot even be handed to a worker.
	if (!Object.hasOwn(GESTURES, gestureName)) throw new QueryError('unknown gesture');
	const gesture = GESTURES[gestureName];

	const actions: ActionRequest[] = [];
	const actionText = params.get('action') ?? params.get('posture') ?? '';
	if (actionText) {
		const items = actionText.toLowerCase().split(',');
		if (items.length > MAX_ACTIONS) throw new QueryError('too many actions');
		for (const item of items) {
			const [name, value = ''] = item.split('=');
			// A face as an action (action=sml), as Habbo takes it too.
			if (!value && Object.hasOwn(GESTURES, name)) {
				if (GESTURES[name]) actions.push({ state: GESTURES[name], parameter: '' });
				continue;
			}
			const action = Object.hasOwn(ACTIONS, name) ? ACTIONS[name] : undefined;
			if (!action) throw new QueryError('unknown action');
			if (value && (!action.item || !/^\d{1,6}$/.test(value))) throw new QueryError('bad action value');
			actions.push({ state: action.state, parameter: action.item ? value || '1' : '' });
		}
	}
	if (gesture) actions.push({ state: gesture, parameter: '' });

	// Effects (effect=<id>, as the client's avatar effects) and dances (dance=1-4).
	const effect = params.get('effect') ?? params.get('fx');
	if (effect !== null && effect !== '' && effect !== '0') {
		if (!/^\d{1,6}$/.test(effect)) throw new QueryError('effect must be a number');
		actions.push({ state: 'fx', parameter: String(Number(effect)) });
	}
	const dance = params.get('dance');
	if (dance !== null && dance !== '' && dance !== '0') {
		if (!/^[1-9]$/.test(dance)) throw new QueryError('dance must be 1-9');
		actions.push({ state: 'dance', parameter: dance });
	}

	const sizeText = (params.get('size') ?? 'n').toLowerCase();
	const size = Object.hasOwn(SIZES, sizeText) ? SIZES[sizeText] : undefined;
	if (!size) throw new QueryError('size must be s, n or l');

	const headOnly = ['1', 'true'].includes((params.get('headonly') ?? '').toLowerCase());

	const frameText = params.get('frame');
	if (frameText !== null && frameText !== '' && (!/^\d{1,3}$/.test(frameText) || Number(frameText) > MAX_FRAME)) throw new QueryError('frame must be 0-239');
	const frame = frameText === null || frameText === '' ? null : Number(frameText);

	const format = (params.get('img_format') ?? 'png').toLowerCase();
	if (format !== 'png' && format !== 'gif') throw new QueryError('img_format must be png');

	return { figure, user, direction: main, headDirection: head, gesture, actions, size, headOnly, frame };
};

/** The request written in one fixed form, for the cache: two requests that draw the same avatar get the same key. */
export const queryKey = (query: AvatarQuery, figure: FigureParts): string =>
	[
		figureString(figure),
		query.direction,
		query.headDirection,
		query.actions.map((action) => `${action.state}=${action.parameter}`).join(','),
		query.size,
		query.headOnly ? 1 : 0,
		query.frame ?? 'all'
	].join('|');
