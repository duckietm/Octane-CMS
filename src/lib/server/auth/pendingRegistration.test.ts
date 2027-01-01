import { expect, it, vi } from 'vitest';
import { askedDatabase } from '../askedDatabase';
import type { RegistrationInput } from './registration';

const hotel = askedDatabase(() => undefined);
const mails = vi.hoisted(() => [] as string[]);
vi.mock('../database', () => ({ db: () => hotel.database, now: () => 1000 }));
vi.mock('../mail', () => ({ escapeHtml: (text: string) => text, sendMail: async (mail: { to: string }) => void mails.push(mail.to) }));
vi.mock('./registration', () => ({ checkRegistration: async () => ({ mailTaken: false }), createPlayer: async () => 1, RegistrationError: class extends Error {} }));

const { startRegistration } = await import('./pendingRegistration');

it('keeps the link of the last mail when no more mails go out this hour', async () => {
	const text = { subject: '', heading: '', body: '', button: '' };
	const input = { mail: 'a@example.test', username: 'A', gender: 'M', look: '', betaCode: '', referralCode: '' } as RegistrationInput;
	const changes = () => hotel.asked.filter(({ sql }) => sql.startsWith('insert') || sql.includes('`mail` =')).length;
	for (let time = 1; time <= 3; time++) await startRegistration(input, 'hash', '127.0.0.1', { confirm: text, taken: text });
	expect(mails).toHaveLength(3);
	expect(changes()).toBe(6);
	await startRegistration(input, 'hash', '127.0.0.1', { confirm: text, taken: text });
	expect(mails).toHaveLength(3);
	expect(changes()).toBe(6);
});
