/**
 * Sends what broke in this browser to the housekeeping's error log (/api/client-errors). The same error from the same
 * place goes once per page load, and at most twenty in all, so a loop that keeps failing cannot flood the website.
 */
const sent = new Set<string>();
const MAX_REPORTS = 20;

/**
 * A request the network dropped (offline, a page left halfway, the server restarting): the browser's own wording in
 * Chrome, Firefox and Safari. Not a bug in the website, and every player who loses their connection would send one.
 */
export const isNetworkFailure = (error: unknown): boolean =>
	error instanceof TypeError && /^(Failed to fetch|NetworkError when attempting to fetch resource\.?|Load failed)$/.test(error.message);

export const reportError = (error: unknown, where: string): void => {
	if (typeof window === 'undefined' || isNetworkFailure(error)) return;
	const message = error instanceof Error ? error.message : String(error);
	const key = `${where}|${message}`;
	if (sent.has(key) || sent.size >= MAX_REPORTS) return;
	sent.add(key);
	void fetch('/api/client-errors', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({
			where: where.slice(0, 80),
			message: message.slice(0, 1000),
			stack: error instanceof Error ? (error.stack ?? '').slice(0, 4000) : '',
			path: location.pathname.slice(0, 300)
		}),
		// Still sent when the error comes as the page is left.
		keepalive: true
	}).catch(() => {});
};
