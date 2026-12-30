import { describe, expect, it } from 'vitest';
import { adsGroup, ALL_COOKIES, COOKIE_GROUPS, CONSENT_TEXTS, MANDATORY_ONLY, parseConsent, serializeConsent } from './consent';

describe('cookie consent', () => {
	it('reads back what it writes, and nothing else', () => {
		for (const consent of [ALL_COOKIES, MANDATORY_ONLY, { functional: true, performance: false, targeting: true }]) {
			expect(parseConsent(serializeConsent(consent))).toEqual(consent);
		}
		for (const raw of [undefined, null, '', 'v1:11', 'v2:111', 'v1:121', 'true']) expect(parseConsent(raw)).toBeNull();
	});

	it('has every text in every lang file', async () => {
		const { readdirSync, readFileSync } = await import('node:fs');
		const dir = new URL('./server/i18n/lang/', import.meta.url);
		const texts = new Set([...CONSENT_TEXTS, 'Advertisements']);
		for (const group of [...COOKIE_GROUPS, adsGroup(true), adsGroup(false)]) {
			texts.add(group.title);
			texts.add(group.text);
			for (const cookie of group.cookies) {
				texts.add(cookie.purpose);
				texts.add(cookie.lifetime);
			}
		}
		for (const file of readdirSync(dir).filter((name) => name.endsWith('.json'))) {
			const messages = JSON.parse(readFileSync(new URL(file, dir), 'utf8')) as Record<string, string>;
			expect([...texts].filter((text) => !(text in messages)), file).toEqual([]);
		}
	});
});
