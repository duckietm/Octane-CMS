import { createTransport, type Transporter } from 'nodemailer';
import { env } from './env';

let transport: Transporter | null = null;

export const mailConfigured = (): boolean => env.mailHost !== '';

/** SMTP with AtomCMS' MAIL_* settings (MAIL_ENCRYPTION=ssl means implicit TLS, as on port 465). */
const transporter = (): Transporter => {
	transport ??= createTransport({
		host: env.mailHost,
		port: env.mailPort,
		secure: env.mailEncryption === 'ssl' || env.mailPort === 465,
		requireTLS: env.mailEncryption === 'tls',
		auth: env.mailUsername ? { user: env.mailUsername, pass: env.mailPassword } : undefined
	});

	return transport;
};

export interface Mail {
	to: string;
	subject: string;
	text: string;
	html: string;
}

export const sendMail = async (mail: Mail): Promise<void> => {
	if (!mailConfigured()) {
		throw new Error('Mail is not configured (MAIL_HOST is empty)');
	}

	// As an address object it has to be one address and nothing else: "a@x.com,b@y.com" is refused, not sent to both.
	await transporter().sendMail({ ...mail, from: { name: env.mailFromName, address: env.mailFromAddress }, to: { name: '', address: mail.to } });
};

/** For HTML mail bodies. */
export const escapeHtml = (value: string): string =>
	value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char);
