import { describe, expect, it } from 'vitest';
import { newPasswordError, passwordProblems, passwordRules, passwordStrength } from './passwordStrength';

describe('password strength', () => {
	it('is weak while a rule is unmet, and grows with each rule', () => {
		const short = passwordStrength('abc');
		const better = passwordStrength('abcdefghijkL');
		expect(short.rating).toBe('weak');
		expect(better.rating).toBe('weak');
		expect(better.score).toBeGreaterThan(short.score);
		expect(passwordStrength('Abcdefghijk1').problems).toEqual(['The password field must contain at least one symbol.']);
	});

	it('is ok once the server would take it, strong from 18 characters', () => {
		expect(passwordStrength('Abcdefghij1!')).toEqual({ score: 70, rating: 'ok', problems: [] });
		expect(passwordStrength('Abcdefghijklmnop1!').rating).toBe('strong');
		expect(passwordStrength('Abcdefghijklmnop1!').score).toBe(100);
	});

	it('uses the same rules as the server', () => {
		for (const password of ['', 'short', 'alllowercase1!', 'Abcdefghij1!', 'ÄÖÜäöü12345€']) {
			expect(passwordStrength(password).problems).toEqual(passwordProblems(password));
		}
	});

	it('lists every rule for the checklist, met exactly when the server has no problem with it', () => {
		for (const password of ['', 'short', 'alllowercase1!', 'Abcdefghij1!', 'Abcdefghijkl', 'ÄÖÜäöü12345€']) {
			const rules = passwordRules(password);
			expect(rules).toHaveLength(4);
			expect(rules.filter((rule) => !rule.met)).toHaveLength(passwordProblems(password).length);
		}
		expect(passwordRules('abc').map((rule) => rule.met)).toEqual([false, false, false, false]);
		expect(passwordRules('Abcdefghij1!').every((rule) => rule.met)).toBe(true);
	});

	it('stops a form on the first unmet rule, then on a repeat that differs', () => {
		expect(newPasswordError('short', 'short')).toBe('The password field must be at least 12 characters.');
		expect(newPasswordError('Abcdefghij1!', 'Abcdefghij1?')).toBe('The two passwords do not match.');
		expect(newPasswordError('Abcdefghij1!', 'Abcdefghij1!')).toBeNull();
	});
});
