import { describe, expect, it } from 'vitest';
import { cleanHtml } from './html';

describe('cleanHtml', () => {
	it('keeps formatting, links and images', () => {
		expect(cleanHtml('<p><strong>Hi</strong> <a href="https://x.test">x</a><img src="/a.png" alt="a"></p>')).toBe(
			'<p><strong>Hi</strong> <a href="https://x.test" rel="noopener noreferrer nofollow">x</a><img src="/a.png" alt="a" /></p>'
		);
	});

	it('drops scripts, handlers, javascript: links and foreign frames', () => {
		const out = cleanHtml('<p onclick="x()">a</p><script>alert(1)</script><a href="javascript:alert(1)">b</a><iframe src="https://evil.test/x"></iframe><img src=x onerror=alert(1)>');
		expect(out).not.toMatch(/script|onclick|onerror|javascript:|evil\.test/);
	});

	it('keeps YouTube embeds and safe styles only', () => {
		expect(cleanHtml('<iframe src="https://www.youtube.com/embed/abc"></iframe>')).toContain('youtube.com/embed/abc');
		expect(cleanHtml('<p style="color:#f00;position:fixed">x</p>')).toBe('<p style="color:#f00">x</p>');
	});

	it('drops class, so staff text cannot borrow the site\'s own looks', () => {
		expect(cleanHtml('<div class="fixed inset-0 hk-card"><span class="x">a</span></div>')).toBe('<div><span>a</span></div>');
	});
});
