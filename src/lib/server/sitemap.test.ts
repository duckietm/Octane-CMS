import { describe, expect, it } from 'vitest';
import { sitemapXml } from './sitemap';

describe('the sitemap', () => {
	it('gives full addresses, and the day of a change when it is known', () => {
		const xml = sitemapXml('https://hotel.test', [{ path: '/games' }, { path: '/community/article/a&b', changed: new Date('2026-02-03T10:00:00Z') }, { path: '/x', changed: null }]);
		expect(xml).toContain('<url><loc>https://hotel.test/games</loc></url>');
		expect(xml).toContain('<url><loc>https://hotel.test/community/article/a&#38;b</loc><lastmod>2026-02-03</lastmod></url>');
		expect(xml).toContain('<url><loc>https://hotel.test/x</loc></url>');
	});
});
