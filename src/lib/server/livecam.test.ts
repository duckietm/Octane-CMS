import { describe, expect, it } from 'vitest';
import { livecamClientUrl, parseLivecamTicket } from './livecam';

describe('livecam', () => {
	const ticket = `livecam.${'a'.repeat(43)}`;

	it('takes the ticket out of the emulator answer', () => {
		expect(parseLivecamTicket(JSON.stringify({ ticket }))).toBe(ticket);
	});

	it('refuses anything that is not a livecam ticket', () => {
		expect(parseLivecamTicket('The livecam is off or too many tickets are waiting')).toBeNull();
		expect(parseLivecamTicket(JSON.stringify({ ticket: 'some-sso-ticket' }))).toBeNull();
		expect(parseLivecamTicket(JSON.stringify({ ticket: 'livecam.<script>' }))).toBeNull();
		expect(parseLivecamTicket('null')).toBeNull();
	});

	it('opens the client on nitro_path with the ticket', () => {
		expect(livecamClientUrl('/client/nitro/', ticket)).toBe(`/client/nitro/index.html?livecam=${ticket}`);
		expect(livecamClientUrl('https://hotel.example/client', ticket)).toBe(`https://hotel.example/client/index.html?livecam=${ticket}`);
	});
});
