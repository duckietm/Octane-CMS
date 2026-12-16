import { beforeEach, describe, expect, it, vi } from 'vitest';

let stored = new Map<string, string>();
const written: { key: string; value: string }[] = [];

vi.mock('./settings', async (original) => ({
	...(await original<typeof import('./settings')>()),
	settings: async () => stored,
	forgetSettings: () => {}
}));
vi.mock('./database', () => ({
	db: () => ({
		insertInto: () => ({
			values: (row: { key: string; value: string }) => ({
				onDuplicateKeyUpdate: () => ({
					execute: async () => {
						written.push({ key: row.key, value: row.value });
						stored = new Map(stored).set(row.key, row.value);
					}
				})
			})
		})
	})
}));

const { saveSeasons, seasonSwitches, seasons, SEASON_KEYS } = await import('./seasons');

describe('seasons', () => {
	beforeEach(() => {
		stored = new Map();
		written.length = 0;
	});

	it('is off until X-Mas is switched on; then snow, lights, the hat and the presents all show unless switched off', async () => {
		expect(await seasons()).toEqual({ snow: false, lights: false, hat: false, presents: false });
		stored = new Map([[SEASON_KEYS.xmas, '1']]);
		expect(await seasons()).toEqual({ snow: true, lights: true, hat: true, presents: true });
		stored.set(SEASON_KEYS.lights, '0');
		expect(await seasons()).toEqual({ snow: true, lights: false, hat: true, presents: true });
		// Off wins over its parts.
		stored = new Map([
			[SEASON_KEYS.xmas, '0'],
			[SEASON_KEYS.snow, '1']
		]);
		expect(await seasons()).toEqual({ snow: false, lights: false, hat: false, presents: false });
	});

	it('reads the ways AtomCMS stores a flag', async () => {
		for (const on of ['1', 'true', 'on']) {
			stored = new Map([[SEASON_KEYS.xmas, on]]);
			expect((await seasons()).snow, on).toBe(true);
		}
	});

	it('writes only what changed, and says what it was', async () => {
		expect(await saveSeasons({ xmas: true, snow: true, lights: true, hat: true, presents: true })).toEqual([{ key: SEASON_KEYS.xmas, from: '', to: '1' }]);
		expect(await saveSeasons({ xmas: true, snow: true, lights: true, hat: true, presents: true })).toEqual([]);
		expect(await saveSeasons({ xmas: true, snow: true, lights: false, hat: true, presents: true })).toEqual([{ key: SEASON_KEYS.lights, from: '', to: '0' }]);
		expect(await seasonSwitches()).toEqual({ xmas: true, snow: true, lights: false, hat: true, presents: true });
		expect(written).toEqual([
			{ key: SEASON_KEYS.xmas, value: '1' },
			{ key: SEASON_KEYS.lights, value: '0' }
		]);
	});
});
