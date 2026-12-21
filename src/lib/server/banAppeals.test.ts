import { describe, expect, it } from 'vitest';
import { appealState, checkAppealMessage, type Appeal } from './banAppeals';

const at = 1_800_000_000;
const appeal = (status: Appeal['status'], retryAfter: number | null = null): Appeal => ({ id: 1, status, message: 'x'.repeat(30), reply: null, retryAfter, createdAt: at - 100 });

describe('what a banned player may do about a ban', () => {
	it('may appeal when there is no appeal yet', () => {
		expect(appealState([], at)).toEqual({ kind: 'open', last: null });
	});

	it('waits while the newest appeal is open', () => {
		expect(appealState([appeal('pending')], at).kind).toBe('pending');
	});

	it('may not appeal again after a final rejection', () => {
		expect(appealState([appeal('rejected')], at)).toMatchObject({ kind: 'rejected', again: null });
	});

	it('waits until a rejection with a date runs out, then may appeal again', () => {
		expect(appealState([appeal('rejected', at + 60)], at)).toMatchObject({ kind: 'rejected', again: at + 60 });
		expect(appealState([appeal('rejected', at)], at).kind).toBe('open');
	});

	it('only looks at the newest appeal', () => {
		expect(appealState([appeal('pending'), appeal('rejected')], at).kind).toBe('pending');
	});
});

describe('the appeal text', () => {
	it('needs at least 20 and at most 2000 characters', () => {
		expect(checkAppealMessage('too short')).not.toBeNull();
		expect(checkAppealMessage('x'.repeat(20))).toBeNull();
		expect(checkAppealMessage('x'.repeat(2001))).not.toBeNull();
	});
});

describe('the texts a banned player reads', () => {
	it('are in every lang file', async () => {
		const { readdirSync, readFileSync } = await import('node:fs');
		const dir = new URL('./i18n/lang/', import.meta.url);
		// Every t()('...') of the ban page's appeal box, and the messages the appeal form can answer with.
		const sources = [readFileSync(new URL('../components/BanAppeal.svelte', import.meta.url), 'utf8'), readFileSync(new URL('./banAppeals.ts', import.meta.url), 'utf8').split('// ---')[0], readFileSync(new URL('../../routes/(site)/banned/+page.server.ts', import.meta.url), 'utf8')];
		const texts = new Set(sources.flatMap((source) => [...source.matchAll(/(?:t\(\)\(|Error\(|translate\(event\.locals\.locale, |return )'([^']+)'/g)].map((match) => match[1])));
		expect(texts.size).toBeGreaterThanOrEqual(13);
		for (const file of readdirSync(dir).filter((name) => name.endsWith('.json'))) {
			const messages = JSON.parse(readFileSync(new URL(file, dir), 'utf8')) as Record<string, string>;
			expect([...texts].filter((text) => !(text in messages)), file).toEqual([]);
		}
	});
});
