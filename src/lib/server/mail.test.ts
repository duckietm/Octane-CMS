import { createServer, type Server } from 'node:net';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

/** A mail server that takes everything and keeps what it got. */
const got: { from: string; to: string[]; body: string }[] = [];
let server: Server;

beforeAll(async () => {
	server = createServer((socket) => {
		let buffer = '';
		let inBody = false;
		let mail = { from: '', to: [] as string[], body: '' };
		const say = (line: string) => socket.write(`${line}\r\n`);
		socket.on('error', () => {});
		socket.on('data', (chunk) => {
			buffer += chunk;
			for (;;) {
				const end = buffer.indexOf(inBody ? '\r\n.\r\n' : '\r\n');
				if (end < 0) return;
				const line = buffer.slice(0, end);
				buffer = buffer.slice(end + (inBody ? 5 : 2));
				if (inBody) {
					got.push({ ...mail, body: line });
					mail = { from: '', to: [], body: '' };
					inBody = false;
					say('250 ok');
				} else if (line.startsWith('DATA')) {
					inBody = true;
					say('354 go on');
				} else {
					if (line.startsWith('MAIL FROM:')) mail.from = line.slice(10);
					if (line.startsWith('RCPT TO:')) mail.to.push(line.slice(8));
					say('250 ok');
				}
			}
		});
		say('220 test');
	});
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	vi.stubEnv('MAIL_HOST', '127.0.0.1');
	vi.stubEnv('MAIL_PORT', String((server.address() as AddressInfo).port));
	vi.stubEnv('MAIL_ENCRYPTION', '');
	vi.stubEnv('MAIL_USERNAME', '');
	vi.stubEnv('MAIL_FROM_ADDRESS', 'noreply@hotel.test');
	vi.stubEnv('MAIL_FROM_NAME', 'Hotel');
});
afterAll(() => {
	vi.unstubAllEnvs();
	server.close();
});

describe('sendMail', () => {
	it('sends a mail to the player', async () => {
		const { sendMail } = await import('./mail');
		await sendMail({ to: 'player@mail.test', subject: 'Reset', text: 'https://hotel.test/reset', html: '<p>Reset</p>' });
		expect(got).toHaveLength(1);
		expect(got[0]).toMatchObject({ from: '<noreply@hotel.test>', to: ['<player@mail.test>'] });
		expect(got[0].body).toContain('From: Hotel <noreply@hotel.test>');
	});

	it('sends to one address only', async () => {
		const { sendMail } = await import('./mail');
		for (const to of ['a@x.test,b@y.test', 'a@x.test;b@y.test', 'Name<a@x.test>']) await expect(sendMail({ to, subject: 's', text: 't', html: 'h' }), to).rejects.toThrow();
		expect(got).toHaveLength(1);
	});
});
