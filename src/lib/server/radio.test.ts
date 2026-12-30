import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { openStreams } from './radio.ts';
import { readForm, resource } from './housekeeping/resources';

const stations = resource('radio', 'community')!;
const save = (url: string, logo = '') => {
	const form = new FormData();
	for (const [key, value] of Object.entries({ name: 'My Station', kind: 'always', genre: 'Hotel Radio', url, logo, sort_order: '1', enabled: 'on' })) form.append(key, value);
	return readForm(stations, form);
};

describe('the radio stations staff add', () => {
	it('take the address of a stream', async () => {
		expect(await save('https://stream.hotel.test:8000/live.mp3?x=1')).toEqual({ values: { name: 'My Station', kind: 'always', genre: 'Hotel Radio', url: 'https://stream.hotel.test:8000/live.mp3?x=1', logo: null, sort_order: 1, enabled: 1 } });
	});

	it('refuse anything that is not a web address', async () => {
		for (const url of ['', 'http://stream.hotel.test/live.mp3', 'javascript:alert(1)', 'data:audio/mp3;base64,xx', '/local.mp3', 'https://a.test/"onerror=']) expect(Object.keys((await save(url) as { errors: object }).errors ?? {}), url).toEqual(['url']);
		expect(await save('https://a.test/x', 'javascript:alert(1)')).toHaveProperty('errors.logo');
	});
});

describe('the texts of the radio on the website', () => {
	it('are in every lang file', () => {
		const files = ['../components/RadioBooth.svelte', '../components/RadioDock.svelte', '../components/RadioWeek.svelte', '../../../themes/Atom-Theme/pages/Radio.svelte', '../../../themes/Atom-Theme/pages/RadioDesk.svelte', './radio.ts', '../../routes/api/radio/+server.ts', '../../routes/(site)/community/radio/desk/+page.server.ts'];
		const texts = [...new Set(files.flatMap((file) => [...readFileSync(new URL(file, import.meta.url), 'utf8').matchAll(/\bt(?:\(\))?\('([^']+)'/g)].map((match) => match[1])))];
		expect(texts.length).toBeGreaterThan(50);
		const dir = new URL('./i18n/lang/', import.meta.url);
		for (const file of readdirSync(dir).filter((name) => name.endsWith('.json'))) {
			const lang = JSON.parse(readFileSync(new URL(file, dir), 'utf8'));
			expect(texts.filter((text) => !lang[text]), file).toEqual([]);
		}
	});
});

describe('the radio of the themes', () => {
	it('is on the website of every theme but simple-theme', async () => {
		const { themeManifests } = await import('./themeSettings');
		for (const theme of themeManifests()) expect(theme.settings.some((setting) => setting.key === 'radio'), theme.name).toBe(theme.name !== 'simple-theme');
	});
});

describe('the texts of the radio', () => {
	it('are in every lang file', () => {
		const page = readFileSync(new URL('../../../themes/Atom-Theme/pages/Game.svelte', import.meta.url), 'utf8');
		const radio = page.slice(page.indexOf('<section id="client-radio"'), page.indexOf('</section>'));
		const texts = [...new Set([...radio.matchAll(/t\(\)\('([^']+)'/g)].map((match) => match[1]))];
		expect(texts.length).toBeGreaterThanOrEqual(9);
		const dir = new URL('./i18n/lang/', import.meta.url);
		for (const file of readdirSync(dir).filter((name) => name.endsWith('.json'))) {
			const messages = JSON.parse(readFileSync(new URL(file, dir), 'utf8')) as Record<string, string>;
			expect(texts.filter((text) => !messages[text]), file).toEqual([]);
		}
	});
});

describe('the DJ / live streams', () => {
	const start = new Date('2026-01-02T20:00:00Z');
	it('are in the player while a show runs or a DJ is live, and gone when the DJ ends', () => {
		expect([...openStreams([], [], null)]).toEqual([]);
		expect([...openStreams([{ stationId: 2, start }], [], null)]).toEqual([2]);
		expect([...openStreams([{ stationId: 2, start }], [{ stationId: 2, at: new Date('2026-01-02T20:30:00Z') }], null)]).toEqual([]);
		// Yesterday's broadcast, or one on another stream, does not close this show.
		expect([...openStreams([{ stationId: 2, start }], [{ stationId: 2, at: new Date('2026-01-01T21:00:00Z') }, { stationId: 3, at: new Date('2026-01-02T20:30:00Z') }], null)]).toEqual([2]);
		expect([...openStreams([], [], 3)]).toEqual([3]);
	});
});
