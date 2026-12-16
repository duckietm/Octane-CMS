import { describe, expect, it } from 'vitest';
import { isVerificationToken } from './mailVerification';

describe('mail verification links', () => {
	it('accepts only a token of the shape it sends (32 random bytes, base64url)', () => {
		expect(isVerificationToken('a'.repeat(43))).toBe(true);
		expect(isVerificationToken('Ab-_0'.repeat(8) + 'xyz')).toBe(true);
		expect(isVerificationToken('a'.repeat(42))).toBe(false);
		expect(isVerificationToken('a'.repeat(44))).toBe(false);
		expect(isVerificationToken(`${'a'.repeat(42)}=`)).toBe(false);
		expect(isVerificationToken("'; DROP TABLE users; --")).toBe(false);
	});
});
