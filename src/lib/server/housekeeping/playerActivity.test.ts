import { describe, expect, it, vi } from 'vitest';

vi.mock('../database', () => ({ db: () => ({}) }));
vi.mock('./reports', () => ({ reportsOf: async () => [] }));
vi.mock('../shop', () => ({ shopHistory: async () => [] }));

const { deviceOf, readTab } = await import('./playerActivity');

describe('player activity', () => {
	it('names a device in a few words, never the whole user agent', () => {
		expect(deviceOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36')).toBe('Chrome · Windows');
		expect(deviceOf('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/140.0 Safari/537.36 Edg/140.0')).toBe('Edge · Windows');
		expect(deviceOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1')).toBe('Safari · iOS');
		expect(deviceOf('Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0')).toBe('Firefox · Linux');
		expect(deviceOf('Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36')).toBe('Chrome · Android');
		expect(deviceOf('curl/8.0')).toBe('Unknown device');
	});

	it('opens only a known tab', () => {
		expect(readTab('rooms')).toBe('rooms');
		expect(readTab('sessions')).toBe('sessions');
		expect(readTab('secrets')).toBeNull();
		expect(readTab(null)).toBeNull();
	});
});
