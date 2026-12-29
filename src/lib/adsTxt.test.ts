import { describe, expect, it } from 'vitest';
import { adsTxt, isPublisherId } from './adsTxt';

describe('ads.txt', () => {
	it('makes the line of Google AdSense, also from the ID as the ad code has it', () => {
		const line = 'google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n';
		expect(adsTxt('pub-1234567890123456')).toBe(line);
		expect(adsTxt(' ca-pub-1234567890123456 ')).toBe(line);
	});

	it('takes nothing else', () => {
		for (const bad of ['', 'pub-123', '1234567890123456', 'pub-1234567890123456\nevil.example, 1, DIRECT', 'pub-12345678901234567']) {
			expect(isPublisherId(bad), bad).toBe(false);
			expect(adsTxt(bad), bad).toBeNull();
		}
	});
});
