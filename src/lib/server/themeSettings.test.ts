import { describe, expect, it } from 'vitest';
import { playerHome, themeManifests, validThemeValue } from './themeSettings';

describe('theme settings', () => {
	it('reads every theme and its settings from theme.json', () => {
		const themes = Object.fromEntries(themeManifests().map((theme) => [theme.name, theme.settings.map((setting) => setting.key)]));
		expect(themes['simple-theme']).toEqual(['hotel_view', 'hotel_view_assets', 'background', 'drape', 'left', 'right', 'background_colour', 'help_articles', 'changelog', 'events', 'battlepass', 'games', 'livecam', 'achievements']);
		expect(themes['habbo-template']).toContain('hero_image');
		expect(themes['habbo-origins']).toEqual(expect.arrayContaining(['help_articles', 'help_banner', 'community_news']));
		expect(themes['Atom-Theme']).toContain('background_light');
	});

	it('takes only values that cannot break out of a CSS url() or an attribute', () => {
		for (const good of ['', '/storage/themes/a.png', 'https://example.com/b.png']) expect(validThemeValue('image', good), good).toBe(true);
		for (const bad of ['javascript:alert(1)', '//evil.example/x.png', '/x.png") ; background:red', "/a'b.png", 'data:image/png;base64,xx', '/a b.png']) {
			expect(validThemeValue('image', bad), bad).toBe(false);
		}
		expect(validThemeValue('color', '#6eadc8')).toBe(true);
		for (const bad of ['red', '#fff', '#6eadc8; x', 'url(x)']) expect(validThemeValue('color', bad), bad).toBe(false);
		expect(validThemeValue('text', 'Hello')).toBe(true);
		expect(validThemeValue('text', '<script>')).toBe(false);
		for (const good of ['', '0', '1']) expect(validThemeValue('toggle', good), good).toBe(true);
		for (const bad of ['yes', 'true', '2']) expect(validThemeValue('toggle', bad), bad).toBe(false);
	});

	it('has the changelog off for the public themes (prime-theme, when it is here, has it on)', () => {
		const changelog = Object.fromEntries(themeManifests().map((theme) => [theme.name, theme.settings.find((setting) => setting.key === 'changelog')?.default]));
		expect(changelog).toMatchObject({ 'Atom-Theme': '0', 'habbo-origins': '0', 'habbo-template': '0', 'simple-theme': '0' });
		if ('prime-theme' in changelog) expect(changelog['prime-theme']).toBe('1');
	});
});

describe('playerHome', () => {
	it("is the theme's start page, else the dashboard", () => {
		expect(playerHome('simple-theme')).toBe('/game/nitro');
		expect(playerHome('Atom-Theme')).toBe('/user/me');
		expect(playerHome('no-such-theme')).toBe('/user/me');
	});
});
