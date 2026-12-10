/**
 * `{@attach imageError(handler)}` on an <img>: runs the handler when the picture cannot be loaded. Used instead of
 * `onerror={…}` (and of `use:`), for which Svelte writes an inline handler into the page that the Content Security
 * Policy blocks. A picture that already failed before the page's code started is caught too.
 */
export const imageError = (handler: (event: Event) => void) => (node: HTMLImageElement) => {
	node.addEventListener('error', handler);
	if (node.complete && node.naturalWidth === 0 && node.getAttribute('src')) node.dispatchEvent(new Event('error'));

	return () => node.removeEventListener('error', handler);
};
