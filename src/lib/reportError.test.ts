import { describe, expect, it } from 'vitest';
import { isNetworkFailure } from './reportError';

describe('browser error reports', () => {
	it('leaves out what the network dropped, in every browser wording, but not real errors', () => {
		expect(isNetworkFailure(new TypeError('Failed to fetch'))).toBe(true);
		expect(isNetworkFailure(new TypeError('NetworkError when attempting to fetch resource.'))).toBe(true);
		expect(isNetworkFailure(new TypeError('Load failed'))).toBe(true);
		expect(isNetworkFailure(new TypeError("Cannot read properties of undefined (reading 'x')"))).toBe(false);
		expect(isNetworkFailure(new Error('Failed to fetch'))).toBe(false);
	});
});
