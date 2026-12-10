/**
 * The password rules (Laravel's Password::min(12)->mixedCase()->numbers()->symbols(), as AtomCMS requires) and a
 * strength score for the bar under the password field. Shared by the server checks and the forms, so the bar never
 * calls a password fine that the server refuses.
 */
const RULES: { label: string; problem: string; met: (password: string) => boolean }[] = [
	{ label: 'At least 12 characters', problem: 'The password field must be at least 12 characters.', met: (password) => password.length >= 12 },
	{
		label: 'An uppercase and a lowercase letter',
		problem: 'The password field must contain at least one uppercase and one lowercase letter.',
		met: (password) => /\p{Lu}/u.test(password) && /\p{Ll}/u.test(password)
	},
	{ label: 'A number', problem: 'The password field must contain at least one number.', met: (password) => /\p{N}/u.test(password) },
	{ label: 'A symbol, such as ! ? or #', problem: 'The password field must contain at least one symbol.', met: (password) => /[\p{P}\p{S}]/u.test(password) }
];

/** The server's message for each rule the password does not meet, in the order of the rules. */
export const passwordProblems = (password: string): string[] => RULES.filter((rule) => !rule.met(password)).map((rule) => rule.problem);

/** Each rule as a short line for a checklist under the password field, and whether the password meets it. */
export const passwordRules = (password: string): { label: string; met: boolean }[] => RULES.map((rule) => ({ label: rule.label, met: rule.met(password) }));

/**
 * Why a form should not send a new password yet: the first rule it does not meet, or a repeat that differs. Null when
 * the server would take it. The texts are translation keys.
 */
export const newPasswordError = (password: string, repeat: string): string | null =>
	passwordProblems(password)[0] ?? (password !== repeat ? 'The two passwords do not match.' : null);

export type PasswordRating = 'weak' | 'ok' | 'strong';

/**
 * 0..100 and a rating: weak while a rule is unmet (at most 60, growing with each rule met), ok once all rules hold
 * (70 at 12 characters), strong from 18 characters (each character past 12 adds 5, up to 100).
 */
export const passwordStrength = (password: string): { score: number; rating: PasswordRating; problems: string[] } => {
	const problems = passwordProblems(password);

	if (problems.length > 0) {
		const lengthPart = Math.min(password.length, 12) / 12;
		const rulesMet = 3 - problems.filter((problem) => !problem.includes('12 characters')).length;
		return { score: Math.round(10 + lengthPart * 20 + rulesMet * 10), rating: 'weak', problems };
	}

	const score = Math.min(100, 70 + (password.length - 12) * 5);
	return { score, rating: score >= 100 ? 'strong' : 'ok', problems };
};
