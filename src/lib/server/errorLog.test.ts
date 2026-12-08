import { describe, expect, it } from 'vitest';
import { errorRecord, errorText, groupErrors, scrub } from './errorLog';

describe('error log', () => {
	it('takes secrets out before anything is kept', () => {
		expect(scrub('mysql://hotel:hunter2@db/hotel')).toBe('mysql://[removed]@db/hotel');
		expect(scrub('GET /client?sso=abc123')).toBe('GET /client?[removed]');
		expect(scrub('password=hunter2 token: "xyz"')).toBe('password=[removed] token: [removed]');
		expect(scrub('Authorization: Bearer abc.def')).toContain('[removed]');
		const record = errorRecord('server', 'POST /login', new Error('x'), { password: 'hunter2', path: '/login', body: 'a', count: 3, user: { id: 1 } });
		expect(record.context).toEqual({ password: '[removed]', path: '/login', body: '[removed]', count: 3, user: '[not shown]' });
	});

	it('names a failed connection by its attempts or its code, as its own message is empty', () => {
		expect(errorText(new Error('boom'))).toBe('boom');
		expect(errorText('plain')).toBe('plain');
		expect(errorText(42)).toBe('Unknown error');
		const refused = Object.assign(new Error(''), { code: 'ECONNREFUSED' });
		expect(errorText(new AggregateError([refused, refused], ''))).toBe('ECONNREFUSED');
		expect(errorText(Object.assign(new Error(''), { code: 'ETIMEDOUT' }))).toBe('ETIMEDOUT');
	});

	it('gives the same error the same fingerprint, and a different message or place another', () => {
		const thrown = (message: string) => new Error(message);
		const a = errorRecord('server', 'GET /x', thrown('one'));
		// The same message from the same line is the same error...
		expect(errorRecord('server', 'GET /x', thrown('one')).fingerprint).toBe(a.fingerprint);
		expect(errorRecord('server', 'GET /x', thrown('two')).fingerprint).not.toBe(a.fingerprint);
		// ...from another line of code it is another one, even with the same words.
		expect(errorRecord('server', 'GET /x', new Error('one')).fingerprint).not.toBe(a.fingerprint);
		expect(a.fingerprint).toMatch(/^[a-f0-9]{16}$/);
	});

	it('groups one kind of error, counts it, and opens a handled group again when it happens after', () => {
		const record = (fingerprint: string, at: string, handled: boolean, message = 'boom') => ({
			at, fingerprint, handled, message, source: 'server' as const, event: 'GET /x', stack: '', context: {}
		});
		const groups = groupErrors([
			record('a', '2026-12-08T12:00:00Z', false),
			record('b', '2026-12-08T11:00:00Z', true),
			record('a', '2026-12-08T10:00:00Z', true),
			record('c', '2026-12-08T09:00:00Z', true, 'other')
		]);
		expect(groups).toHaveLength(2);
		expect(groups[0]).toMatchObject({ count: 3, fingerprints: ['a', 'b'], first: '2026-12-08T10:00:00Z', last: '2026-12-08T12:00:00Z', handled: false });
		expect(groups[1]).toMatchObject({ message: 'other', handled: true });
	});
});
