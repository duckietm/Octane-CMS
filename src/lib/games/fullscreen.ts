/**
 * Full screen for the games, phones included. The browser's own full screen where it offers one for a page element;
 * where it does not (an iPhone: Safari only shows videos full screen there) or refuses, the game is laid over the
 * whole page instead: the game's element gets its is-full class (position: fixed over everything) and the page
 * underneath stops scrolling.
 */
export type FullMode = 'browser' | 'page';

type Fullscreenable = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
type Lockable = ScreenOrientation & { lock?: (orientation: 'landscape') => Promise<void> };

let pageOverflow = '';

/** Puts the element full screen; landscape asks the phone to turn sideways too (Android, in the browser's full screen). */
export const enterFull = async (element: HTMLElement, landscape = false): Promise<FullMode> => {
	const target = element as Fullscreenable;
	const request = target.requestFullscreen ?? target.webkitRequestFullscreen;

	if (request && document.fullscreenEnabled !== false) {
		try {
			await request.call(target);
			if (landscape) await (screen.orientation as Lockable | undefined)?.lock?.('landscape').catch(() => undefined);
			return 'browser';
		} catch {
			// Refused (an iPhone, a frame without the permission): over the page instead.
		}
	}

	pageOverflow = document.documentElement.style.overflow;
	document.documentElement.style.overflow = 'hidden';
	return 'page';
};

/** Back to the page as it was. */
export const exitFull = (mode: FullMode | null): void => {
	if (mode === 'browser') {
		screen.orientation?.unlock?.();
		if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
	}
	if (mode === 'page') document.documentElement.style.overflow = pageOverflow;
};

/** A phone or tablet: played with a finger rather than a mouse and keyboard. */
export const touchScreen = (): boolean => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
