import { describe, expect, it } from 'vitest';
import { buildId, stampCss, stampSource } from './cacheBust.ts';

describe('the cache number of a build', () => {
	it('stamps the static file addresses in source', () => {
		expect(stampSource(`const a = '/assets/games/x.png';`, 'b1')).toBe(`const a = '/assets/games/x.png?v=b1';`);
		expect(stampSource(`<img src="/images/shop/y.gif" alt="">`, 'b1')).toBe(`<img src="/images/shop/y.gif?v=b1" alt="">`);
		expect(stampSource(`background: url(/themes/a/b.png) no-repeat;`, 'b1')).toBe(`background: url(/themes/a/b.png?v=b1) no-repeat;`);
		expect(stampSource('background: url("/assets/c.jpg");', 'b1')).toBe('background: url("/assets/c.jpg?v=b1");');
		expect(stampSource('fetch(`/assets/d.json`)', 'b1')).toBe('fetch(`/assets/d.json?v=b1`)');
	});

	it("stamps the game page's own scripts and styles, so an update is not held back by a cached copy", () => {
		expect(stampSource('<script src="/octane/client-games.js" defer></script>', 'b1')).toBe('<script src="/octane/client-games.js?v=b1" defer></script>');
		expect(stampSource('<link rel="stylesheet" href="/octane/client-overlay.css" />', 'b1')).toBe('<link rel="stylesheet" href="/octane/client-overlay.css?v=b1" />');
	});

	it("stamps a game's folder of pictures", () => {
		expect(stampSource('src={`${assets}/ff-logo.png`}', 'b1')).toBe('src={`${assets}/ff-logo.png?v=b1`}');
		expect(stampSource('`url(${assets}/bg.jpg)`', 'b1')).toBe('`url(${assets}/bg.jpg?v=b1)`');
		expect(stampSource('<img src="{assets}/lm-logo.png" alt="">', 'b1')).toBe('<img src="{assets}/lm-logo.png?v=b1" alt="">');
	});

	it('leaves other addresses alone', () => {
		for (const code of [
			`'/assets/x.png?v=abc'`,
			'`${assets}/lm-pet.png?v=${PET.version}`',
			`'/assets/games/'`,
			`'/storage/a.png'`,
			`'https://example.com/assets/x.png'`,
			`import a from './a.js';`,
			'`https://discord.com/api/guilds/${id}/widget.json`',
			'`/assets/${name}.png`',
			"import.meta.glob('/themes/*/theme.json', { eager: true })",
			"import.meta.glob<Messages>('/themes/*/lang/*.json', { eager: true })"
		]) {
			expect(stampSource(code, 'b1')).toBe(code);
		}
	});

	it('stamps the static files in a built style sheet', () => {
		expect(stampCss('a{background:url(../../../assets/images/bg.jpg) no-repeat}', 'b1')).toBe('a{background:url(../../../assets/images/bg.jpg?v=b1) no-repeat}');
		expect(stampCss('a{background:url("/themes/x/y.png")}', 'b1')).toBe('a{background:url("/themes/x/y.png?v=b1")}');
		for (const css of ['a{background:url(./bg.Ab12Cd34.png)}', 'a{background:url(/_app/immutable/assets/x.png)}', 'a{background:url(/assets/x.png?v=a)}', 'a{background:url(https://x.example/assets/y.png)}']) {
			expect(stampCss(css, 'b1')).toBe(css);
		}
	});

	it('is new on every build unless BUILD_ID sets it', () => {
		expect(buildId(' abc123 ')).toBe('abc123');
		expect(buildId('a b/c')).toBe('abc');
		expect(buildId('')).toMatch(/^[0-9a-z]+$/);
	});
});
