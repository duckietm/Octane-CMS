import { describe, expect, it } from 'vitest';
import { checkBallot, lines, phaseOf, tally } from './polls';
import { choicesProblem, pollInput } from './housekeeping/polls';

const HOUR = 3_600_000;
const now = Date.parse('2026-12-12T12:00:00Z');

describe('polls', () => {
	it('opens an active poll between its dates; one not started yet is upcoming, not closed', () => {
		const poll = (over: Partial<{ status: string; starts_at: Date | null; ends_at: Date | null }> = {}) => ({ status: 'active', starts_at: null, ends_at: null, ...over });
		expect(phaseOf(poll(), now)).toBe('open');
		expect(phaseOf(poll({ starts_at: new Date(now + HOUR) }), now)).toBe('upcoming');
		expect(phaseOf(poll({ ends_at: new Date(now - HOUR) }), now)).toBe('closed');
		expect(phaseOf(poll({ status: 'closed' }), now)).toBe('closed');
		expect(phaseOf(poll({ status: 'draft' }), now)).toBe('closed');
	});

	it('takes a ballot that answers every question with what it allows', () => {
		const questions = [
			{ id: 1, type: 'single' as const, options: 'Cafe\nPool' },
			{ id: 2, type: 'multiple' as const, options: 'Red\nBlue\nGreen' },
			{ id: 3, type: 'text' as const, options: '' }
		];
		const ok = checkBallot(questions, new Map([[1, ['Cafe']], [2, ['Blue', 'Red', 'Blue']], [3, ['  Nice hotel  ']]]));
		expect(ok).toEqual({ ok: true, rows: [{ questionId: 1, answer: 'Cafe' }, { questionId: 2, answer: 'Blue\nRed' }, { questionId: 3, answer: 'Nice hotel' }] });
		expect(checkBallot(questions, new Map([[1, ['Cafe']], [2, ['Red']]]))).toEqual({ ok: false, reason: 'required' });
		expect(checkBallot(questions, new Map([[1, ['Cafe', 'Pool']], [2, ['Red']], [3, ['x']]]))).toEqual({ ok: false, reason: 'choice' });
		expect(checkBallot(questions, new Map([[1, ['Bar']], [2, ['Red']], [3, ['x']]]))).toEqual({ ok: false, reason: 'choice' });
		expect(checkBallot(questions, new Map([[1, ['Cafe']], [2, ['Red']], [3, ['x'.repeat(501)]]]))).toEqual({ ok: false, reason: 'long' });
		expect(checkBallot(questions, new Map([[1, ['Cafe']], [2, ['Red']], [3, ['x']], [9, ['y']]]))).toEqual({ ok: false, reason: 'question' });
	});

	it('counts each choice of a multiple answer', () => {
		expect(tally({ type: 'single', options: 'A\nB' }, ['A', 'B', 'A'])).toEqual([2, 1]);
		expect(tally({ type: 'multiple', options: 'A\nB\nC' }, ['A\nC', 'C'])).toEqual([1, 0, 2]);
		expect(lines(' A \n\nB\n')).toEqual(['A', 'B']);
	});

	it('refuses a choice question with fewer than two choices or the same one twice, and an end before the start', () => {
		const q = (type: 'single' | 'multiple' | 'text', options: string[]) => [{ question: '?', type, options }];
		expect(choicesProblem(q('single', ['One']))).toBe('choices');
		expect(choicesProblem(q('multiple', ['A', 'A']))).toBe('duplicate');
		expect(choicesProblem(q('text', []))).toBeNull();
		const poll = { title: 'Best room?', description: '', status: 'active', showResults: true, questions: q('text', []) };
		expect(pollInput.safeParse({ ...poll, startsAt: '2026-12-10T10:00:00.000Z', endsAt: '2026-12-09T10:00:00.000Z' }).success).toBe(false);
		expect(pollInput.safeParse({ ...poll, startsAt: null, endsAt: '2026-12-09T10:00:00.000Z' }).success).toBe(true);
	});
});
