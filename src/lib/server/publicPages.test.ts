import { describe, expect, it, vi } from 'vitest';
import type { CompiledQuery } from 'kysely';
import { askedDatabase, type Answer } from './askedDatabase';
import { setHiddenOnline } from './hiddenOnline';

const state = vi.hoisted(() => ({ answer: (_query: CompiledQuery): Answer | undefined => undefined }));
const hotel = askedDatabase((query) => state.answer(query));
const asked = hotel.asked;
vi.mock('./database', () => ({ db: () => hotel.database, now: () => 1_000_000, ensureSchema: async () => undefined }));
vi.mock('./settings', () => ({ settings: async () => new Map(), setting: async () => '' }));
vi.mock('./permissions', () => ({ hasPermission: async () => false }));
const mails = vi.hoisted(() => [] as string[]);
vi.mock('./mail', () => ({ sendMail: async (mail: { to: string }) => void mails.push(mail.to), mailConfigured: () => true }));

const { onlineFriends } = await import('./me');
const { groupPage } = await import('./groups');
const { articleComments } = await import('./community');
const { pruneSessions } = await import('./auth/session');
const { refundedCents, handleWebhook } = await import('./paypal');

describe('players who hide being online', () => {
	it('are not among the friends who are in the hotel', async () => {
		setHiddenOnline([2]);
		state.answer = () => [2, 3, 4].map((id) => ({ id, username: `P${id}`, look: '', motto: '', last_online: 1 }));
		expect((await onlineFriends(1, 1)).map((friend) => friend.username)).toEqual(['P3']);
	});

	it('are shown offline on the page of their group', async () => {
		setHiddenOnline([2]);
		state.answer = ({ sql }) =>
			sql.includes('m.member_since')
				? [2, 3].map((user_id) => ({ user_id, level_id: 2, member_since: 1, username: `P${user_id}`, look: '', online: '1' }))
				: sql.includes('g.date_created')
					? [{ id: 5, name: 'G', description: '', badge: '', state: 0, room_id: 0, date_created: 1, forum: '0', read_forum: 'EVERYONE', user_id: 9, owner: 'O', owner_look: '', room: null }]
					: [];
		expect((await groupPage(5, null))?.members.map((member) => member.online)).toEqual([false, true]);
	});
});

it('shows the newest comments of an article, the oldest of them first', async () => {
	state.answer = ({ sql }) => (sql.includes('website_article_comments') ? [9, 8, 7].map((id) => ({ id, user_id: 1, comment: `c${id}`, created_at: null, username: 'A', look: '', motto: '', online: '0' })) : []);
	asked.length = 0;
	expect((await articleComments(1, null)).map((comment) => comment.id)).toEqual([7, 8, 9]);
	expect(asked[0].sql).toContain('order by `c`.`id` desc');
});

it('forgets sessions that ended by themselves', async () => {
	asked.length = 0;
	await pruneSessions(10_000_000);
	expect(asked[0].sql).toMatch(/^delete from `octane_cms_sessions` where \(`expires_at` < \? or `last_activity` < \?\)$/);
	expect(asked[0].parameters).toEqual([10_000_000, 10_000_000 - 7 * 24 * 3600]);
});

describe('a refund at PayPal', () => {
	const refund = (amount: string, total?: string) => ({
		event_type: 'PAYMENT.CAPTURE.REFUNDED',
		resource: { amount: { value: amount }, ...(total ? { seller_payable_breakdown: { total_refunded_amount: { value: total } } } : {}), links: [{ rel: 'up', href: 'https://api.paypal.com/v2/payments/captures/CAP1' }] }
	});
	const row = { id: 3, user_id: 7, amount: 1000, bonus: 100, status: 'COMPLETED', credited_at: new Date() };
	const run = async (event: Record<string, unknown>, status = 'COMPLETED') => {
		state.answer = ({ sql }) => (sql.startsWith('select') ? [{ ...row, status }] : 1);
		asked.length = 0;
		await handleWebhook(event);
		return asked.filter(({ sql }) => sql.startsWith('update')).map(({ sql, parameters }) => [/update `(\w+)`/.exec(sql)![1], parameters[0]]);
	};

	it('counts what was refunded in all', () => {
		expect(refundedCents(refund('1.00', '3.50').resource)).toBe(350);
		expect(refundedCents(refund('1.00').resource)).toBe(100);
		expect(refundedCents({})).toBeNull();
	});

	it('takes the balance back only when all of it was refunded; a part is for staff to look at', async () => {
		expect(await run(refund('2.50'))).toEqual([['website_paypal_transactions', 'REVIEW']]);
		expect(await run(refund('10.00'))).toEqual([['users', 1100], ['website_paypal_transactions', 'REFUNDED']]);
		// The second half, after a first half that staff are looking at.
		expect(await run(refund('5.00', '10.00'), 'REVIEW')).toEqual([['users', 1100], ['website_paypal_transactions', 'REFUNDED']]);
		expect(await run(refund('5.00'), 'REFUNDED')).toEqual([]);
	});
});
