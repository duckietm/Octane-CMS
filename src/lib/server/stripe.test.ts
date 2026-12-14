import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';

vi.mock('./database', () => ({ db: () => ({}) }));
vi.mock('./settings', () => ({ settings: async () => new Map() }));

const { checkoutUrl, judgeSession, readSession, stripeKey, verifySignature } = await import('./stripe');
const { parseMoney, readPackage } = await import('./topup');

const KEY = 'abcdefghij1234567890';

describe('Stripe keys', () => {
	it('takes only keys of the mode it runs in', () => {
		expect(stripeKey(`sk_test_${KEY}`, 'test')).toBe(`sk_test_${KEY}`);
		expect(stripeKey(`rk_live_${KEY}`, 'live')).toBe(`rk_live_${KEY}`);
		expect(stripeKey(`sk_test_${KEY}`, 'live')).toBeNull();
		expect(stripeKey(`sk_live_${KEY}`, 'test')).toBeNull();
		expect(stripeKey('pk_live_publishable', 'live')).toBeNull();
		expect(stripeKey('', 'test')).toBeNull();
	});

	it('sends players only to checkout.stripe.com over https', () => {
		expect(checkoutUrl('https://checkout.stripe.com/c/pay/cs_test_1')).toBe('https://checkout.stripe.com/c/pay/cs_test_1');
		expect(checkoutUrl('http://checkout.stripe.com/c/pay')).toBeNull();
		expect(checkoutUrl('https://checkout.stripe.com.evil.example/c')).toBeNull();
		expect(checkoutUrl(42)).toBeNull();
	});
});

describe('Stripe webhook signature', () => {
	const secret = 'whsec_test';
	const body = '{"id":"evt_1","type":"checkout.session.completed"}';
	const sign = (t: number, payload = body) => `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${payload}`).digest('hex')}`;

	it('accepts a fresh signature over the exact body', () => {
		expect(verifySignature(body, sign(1_000), secret, 1_100)).toBe(true);
		expect(verifySignature(body, `t=1000,v1=00,${sign(1_000).split(',')[1]}`, secret, 1_000)).toBe(true);
	});

	it('refuses an old, altered, missing or foreign signature', () => {
		expect(verifySignature(body, sign(1_000), secret, 1_400)).toBe(false);
		expect(verifySignature(`${body} `, sign(1_000), secret, 1_000)).toBe(false);
		expect(verifySignature(body, null, secret, 1_000)).toBe(false);
		expect(verifySignature(body, sign(1_000), 'whsec_other', 1_000)).toBe(false);
		expect(verifySignature(body, sign(1_000), '', 1_000)).toBe(false);
	});
});

describe('what a Stripe session means for its payment', () => {
	const row = { reference: 'ref-1', amount: 499, currency: 'EUR', credited: false, paymentIntent: null };
	const session = readSession({ id: 'cs_1', payment_status: 'paid', status: 'complete', client_reference_id: 'ref-1', amount_total: 499, currency: 'eur', payment_intent: 'pi_1' }, 'cs_1');

	it('reads Stripe\'s answer', () => {
		expect(session).toEqual({ id: 'cs_1', paymentStatus: 'paid', status: 'complete', reference: 'ref-1', amount: 499, currency: 'EUR', paymentIntent: 'pi_1' });
		expect(readSession({ payment_intent: { id: 'pi_2' } }, 'cs_2').paymentIntent).toBe('pi_2');
	});

	it('credits a paid session that matches, once', () => {
		expect(judgeSession(row, session)).toEqual({ action: 'credit' });
		expect(judgeSession({ ...row, credited: true, paymentIntent: 'pi_1' }, session)).toEqual({ action: 'already' });
	});

	it('waits, fails or expires as Stripe says', () => {
		expect(judgeSession(row, { ...session, paymentStatus: 'unpaid' })).toEqual({ action: 'wait' });
		expect(judgeSession(row, session, true)).toEqual({ action: 'fail' });
		expect(judgeSession(row, { ...session, status: 'expired', paymentStatus: 'unpaid' })).toEqual({ action: 'expire' });
	});

	it('holds anything that does not match for a person', () => {
		expect(judgeSession(row, { ...session, reference: 'ref-2' })).toMatchObject({ action: 'review' });
		expect(judgeSession(row, { ...session, amount: 1 })).toMatchObject({ action: 'review' });
		expect(judgeSession(row, { ...session, currency: 'USD' })).toMatchObject({ action: 'review' });
		expect(judgeSession(row, { ...session, paymentIntent: null })).toMatchObject({ action: 'review' });
		expect(judgeSession({ ...row, credited: true, paymentIntent: 'pi_other' }, session)).toMatchObject({ action: 'review' });
	});
});

describe('top-up packages', () => {
	const form = (fields: Record<string, string>) => {
		const data = new FormData();
		for (const [key, value] of Object.entries(fields)) data.set(key, value);
		return data;
	};

	it('reads prices as staff type them', () => {
		expect(parseMoney('4.99')).toBe(499);
		expect(parseMoney('4,9')).toBe(490);
		expect(parseMoney('10')).toBe(1000);
		expect(parseMoney('4.999')).toBeNull();
		expect(parseMoney('-1')).toBeNull();
	});

	it('reads a package and refuses one the providers would not take', () => {
		expect(readPackage(form({ price: '9.99', bonus: '1', position: '2', active: 'on' }))).toEqual({ price: 999, bonus: 100, position: 2, active: true });
		expect(readPackage(form({ price: '5', position: '0' }))).toEqual({ price: 500, bonus: 0, position: 0, active: false });
		expect(readPackage(form({ price: '0.49', position: '0' }))).toMatch(/price/);
		expect(readPackage(form({ price: '1', bonus: '11', position: '0' }))).toMatch(/bonus/);
	});
});
