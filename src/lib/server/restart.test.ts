import { beforeEach, describe, expect, it } from 'vitest';
import { cancelRestart, closedForRestart, planRestart, restartAt } from './restart';

describe('a restart of the website that staff announced', () => {
	beforeEach(cancelRestart);

	it('closes new games, not the games that are going on', () => {
		expect(closedForRestart('create', 1000)).toBe(false);
		expect(planRestart(5, 1000)).toBe(301_000);
		for (const action of ['create', 'robot', 'join', 'start', 'play']) expect(closedForRestart(action, 2000)).toBe(true);
		for (const action of ['walk', 'throw', 'move', 'leave', 'vote']) expect(closedForRestart(action, 2000)).toBe(false);
	});

	it('takes only the times offered', () => {
		for (const minutes of [0, -5, 3, NaN, 1e9]) expect(planRestart(minutes, 1000)).toBeNull();
		expect(restartAt(1000)).toBeNull();
	});

	it('ends when it is cancelled, or ten minutes after a restart that never came', () => {
		planRestart(2, 0);
		cancelRestart();
		expect(restartAt(1)).toBeNull();
		planRestart(2, 0);
		expect(restartAt(12 * 60_000)).toBe(120_000);
		expect(restartAt(12 * 60_000 + 1)).toBeNull();
		expect(closedForRestart('create', 12 * 60_000 + 1)).toBe(false);
	});
});

describe('the texts of a restart', () => {
	it('are in every lang file', async () => {
		const { readdirSync, readFileSync } = await import('node:fs');
		const dir = new URL('./i18n/lang/', import.meta.url);
		const { SNOW_REFUSALS } = await import('#lib/games/snowStorm.ts');
		const notice = readFileSync(new URL('../components/RestartNotice.svelte', import.meta.url), 'utf8');
		const texts = [SNOW_REFUSALS.restarting, ...[...notice.matchAll(/t\(\)\('([^']+)'/g)].map((match) => match[1])];
		expect(texts).toHaveLength(3);
		for (const file of readdirSync(dir).filter((name) => name.endsWith('.json'))) {
			const messages = JSON.parse(readFileSync(new URL(file, dir), 'utf8')) as Record<string, string>;
			expect(texts.filter((text) => !messages[text]), file).toEqual([]);
		}
	});
});
