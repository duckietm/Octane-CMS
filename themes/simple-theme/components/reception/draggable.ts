/**
 * The client's draggable login windows (useDraggableLoginWindow): drag a window by its title, it stays on screen, the
 * place is kept per window in this browser (octane.login.window.<id>, as the client keeps it), and a double-click on
 * the title puts it back. Below 900px wide the windows do not move.
 */

const VIEWPORT_MARGIN = 8;
const DRAG_DISABLED_QUERY = '(max-width: 900px)';
const INTERACTIVE_SELECTOR = 'button, a, input, select, textarea, label, option, [role="button"]';

const storageKey = (id: string) => `octane.login.window.${id}`;

const readOffset = (id: string): { x: number; y: number } => {
	try {
		const stored = JSON.parse(window.localStorage.getItem(storageKey(id)) ?? 'null') as { x?: unknown; y?: unknown } | null;
		const x = Number(stored?.x);
		const y = Number(stored?.y);
		return { x: Number.isFinite(x) ? x : 0, y: Number.isFinite(y) ? y : 0 };
	} catch {
		return { x: 0, y: 0 };
	}
};

const writeOffset = (id: string, offset: { x: number; y: number }) => {
	try {
		if (!offset.x && !offset.y) window.localStorage.removeItem(storageKey(id));
		else window.localStorage.setItem(storageKey(id), JSON.stringify(offset));
	} catch {
		// Storage off: the window just does not remember its place.
	}
};

/** On the window; its title (`.login-drag-handle`) is what is dragged. */
export const draggable = (id: string) => (element: HTMLElement) => {
	let offset = readOffset(id);
	let drag: { pointerId: number; startX: number; startY: number; originX: number; originY: number } | null = null;
	const handle = element.querySelector<HTMLElement>('.login-drag-handle') ?? element;

	/**
	 * Whole pixels: a window centred with translate(-50%) lands on a half pixel when its size is odd, and its pixel
	 * font then looks blurred. This small shift (never stored) puts it back on the pixel grid.
	 */
	let snap = { x: 0, y: 0 };
	const write = () => {
		element.style.setProperty('--login-drag-x', `${offset.x + snap.x}px`);
		element.style.setProperty('--login-drag-y', `${offset.y + snap.y}px`);
	};
	const resnap = () => {
		snap = { x: 0, y: 0 };
		write();
		const rect = element.getBoundingClientRect();
		snap = { x: Math.round(rect.left) - rect.left, y: Math.round(rect.top) - rect.top };
		write();
	};

	const apply = (next: { x: number; y: number }) => {
		offset = next;
		resnap();
	};

	const clamp = (next: { x: number; y: number }) => {
		const rect = element.getBoundingClientRect();
		if (!rect.width || !rect.height) return next;
		const baseLeft = rect.left - offset.x - snap.x;
		const baseTop = rect.top - offset.y - snap.y;
		const minX = VIEWPORT_MARGIN - baseLeft;
		const maxX = window.innerWidth - rect.width - VIEWPORT_MARGIN - baseLeft;
		const minY = VIEWPORT_MARGIN - baseTop;
		const maxY = window.innerHeight - rect.height - VIEWPORT_MARGIN - baseTop;
		return {
			x: Math.round(Math.min(Math.max(next.x, minX), Math.max(minX, maxX))),
			y: Math.round(Math.min(Math.max(next.y, minY), Math.max(minY, maxY)))
		};
	};

	const down = (event: PointerEvent) => {
		if (event.button !== 0) return;
		if ((event.target as HTMLElement | null)?.closest?.(INTERACTIVE_SELECTOR)) return;
		if (window.matchMedia?.(DRAG_DISABLED_QUERY)?.matches) return;
		drag = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, originX: offset.x, originY: offset.y };
		handle.setPointerCapture?.(event.pointerId);
		element.classList.add('is-dragging');
		event.preventDefault();
	};
	const move = (event: PointerEvent) => {
		if (!drag || drag.pointerId !== event.pointerId) return;
		apply(clamp({ x: drag.originX + (event.clientX - drag.startX), y: drag.originY + (event.clientY - drag.startY) }));
	};
	const up = (event: PointerEvent) => {
		if (!drag || drag.pointerId !== event.pointerId) return;
		drag = null;
		handle.releasePointerCapture?.(event.pointerId);
		element.classList.remove('is-dragging');
		writeOffset(id, offset);
	};
	const reset = () => {
		drag = null;
		element.classList.remove('is-dragging');
		apply({ x: 0, y: 0 });
		writeOffset(id, offset);
	};
	const keepOnScreen = () => {
		const clamped = clamp(offset);
		if (clamped.x !== offset.x || clamped.y !== offset.y) apply(clamped);
		else resnap();
	};

	apply(offset);
	requestAnimationFrame(keepOnScreen);
	// A new size (the next news item, a font that arrived) can move the window off the grid again.
	const resized = new ResizeObserver(() => resnap());
	resized.observe(element);
	document.fonts?.ready.then(resnap);
	handle.addEventListener('pointerdown', down);
	handle.addEventListener('pointermove', move);
	handle.addEventListener('pointerup', up);
	handle.addEventListener('pointercancel', up);
	handle.addEventListener('dblclick', reset);
	window.addEventListener('resize', keepOnScreen);

	return () => {
		handle.removeEventListener('pointerdown', down);
		handle.removeEventListener('pointermove', move);
		handle.removeEventListener('pointerup', up);
		handle.removeEventListener('pointercancel', up);
		handle.removeEventListener('dblclick', reset);
		window.removeEventListener('resize', keepOnScreen);
		resized.disconnect();
	};
};
