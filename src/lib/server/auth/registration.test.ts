import { describe, expect, it } from 'vitest';
import { MAX_START_AMOUNT, passwordProblems, phpRegex, REGISTRATION_LOOKS, startAmount, usernameFormatError, validateRegistration, type RegistrationInput } from './registration';

const valid: RegistrationInput = {
	username: 'Alice_01',
	mail: 'alice@example.test',
	password: 'Correct-Horse-9',
	passwordConfirmation: 'Correct-Horse-9',
	terms: true,
	gender: 'F',
	look: REGISTRATION_LOOKS.F[1],
	betaCode: '',
	referralCode: ''
};

describe('registration rules', () => {
	it('accepts a valid registration', () => {
		expect(validateRegistration(valid, phpRegex(undefined))).toEqual({});
	});

	it('requires AtomCMS password strength (12+, mixed case, number, symbol) and a matching repeat', () => {
		expect(passwordProblems('short')).toHaveLength(4);
		expect(passwordProblems('alllowercase1!')).toHaveLength(1);
		expect(validateRegistration({ ...valid, passwordConfirmation: 'other' }, /./).password).toMatch('confirmation');
	});

	it('checks the username against the hotel pattern and length', () => {
		expect(validateRegistration({ ...valid, username: 'bad name!' }, phpRegex('/^[a-zA-Z0-9_.-]+$/')).username).toBeDefined();
		expect(validateRegistration({ ...valid, username: 'x'.repeat(26) }, /./).username).toBeDefined();
	});

	it('only takes the offered looks for the chosen gender', () => {
		expect(validateRegistration({ ...valid, gender: 'M' }, /./).look).toBeDefined();
		expect(validateRegistration({ ...valid, look: 'hd-1.ch-2' }, /./).look).toBeDefined();
		expect(validateRegistration({ ...valid, look: '' }, /./).look).toBeUndefined();
	});

	it('needs terms and a real mail address', () => {
		expect(validateRegistration({ ...valid, terms: false }, /./).terms).toBeDefined();
		expect(validateRegistration({ ...valid, mail: 'nope' }, /./).mail).toBeDefined();
	});

	it('reads PHP regex settings, falling back when unreadable', () => {
		expect(phpRegex('/^[a-z]+$/i').test('ABC')).toBe(true);
		expect(phpRegex('not a regex').source).toBe('^[a-zA-Z0-9_.-]+$');
		expect(phpRegex('/(unclosed/').source).toBe('^[a-zA-Z0-9_.-]+$');
	});

	it('checks the form of a name the same way for the live check and for registering', () => {
		const pattern = phpRegex('/^[a-zA-Z0-9_.-]+$/');
		expect(usernameFormatError('Fresh.Name99', pattern)).toBeNull();
		expect(usernameFormatError('', pattern)).toBe('The username field is required.');
		expect(usernameFormatError('bad name!', pattern)).toBe('The username field format is invalid.');
		expect(usernameFormatError('x'.repeat(26), pattern)).toBe('The username field must not be greater than 25 characters.');
		expect(validateRegistration({ ...valid, username: 'bad name!' }, pattern).username).toBe(usernameFormatError('bad name!', pattern));
	});
});

describe('what a new player starts with', () => {
	it('takes 0 as none, and the fallback only without a usable value', () => {
		expect(startAmount('0', 1000)).toBe(0);
		expect(startAmount(' 250 ', 1000)).toBe(250);
		for (const unset of [undefined, '', 'many', '-5']) expect(startAmount(unset, 1000)).toBe(1000);
		expect(startAmount('99999999999', 0)).toBe(MAX_START_AMOUNT);
	});
});
