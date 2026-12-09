/**
 * What an error page says (themes' pages/Error.svelte): a heading and a line for the status, and the error's own
 * message when it says more than the heading ("Ticket not found"); never the text of a server error.
 */
const GENERIC = /^(not found|page not found|internal error|forbidden)(:.*)?$/i;

export const errorText = (status: number, message: string) => {
	const kind = status === 404 ? 'missing' : status === 403 ? 'denied' : status >= 500 && status !== 503 ? 'broken' : 'other';
	const heading = kind === 'missing' ? 'Page not found' : kind === 'denied' ? 'No access' : 'Something went wrong';
	const line =
		kind === 'missing'
			? 'This page does not exist (any more). Check the address, or go back to the front page.'
			: kind === 'denied'
				? 'You are not allowed to see this page.'
				: 'The hotel could not show this page. Please try again in a moment.';
	const detail = kind !== 'broken' && message && !GENERIC.test(message.trim()) ? message : null;
	return { kind, heading, line, detail };
};
