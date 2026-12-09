import { describe, expect, it } from 'vitest';
import { errorText } from './errorPage.ts';

describe('errorText', () => {
	it('names a missing page and keeps a specific message', () => {
		expect(errorText(404, 'Ticket not found')).toMatchObject({ kind: 'missing', heading: 'Page not found', detail: 'Ticket not found' });
	});

	it('drops generic messages (SvelteKit\'s "Not Found: /path" too)', () => {
		expect(errorText(404, 'Not Found: /nope').detail).toBeNull();
		expect(errorText(404, 'Not found').detail).toBeNull();
		expect(errorText(403, 'Forbidden')).toMatchObject({ kind: 'denied', heading: 'No access', detail: null });
	});

	it('never shows the text of a server error', () => {
		expect(errorText(500, 'Table hotel.x does not exist')).toMatchObject({ kind: 'broken', heading: 'Something went wrong', detail: null });
	});

	it('shows the message of other errors (a client that is not set up, too many requests)', () => {
		expect(errorText(503, 'The game client is not configured correctly.').detail).toBe('The game client is not configured correctly.');
		expect(errorText(429, 'Too many attempts. Please wait a minute and try again.').kind).toBe('other');
	});
});
