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

const { saveXmas, seasons, XMAS_KEY } = await import('./seasons');

describe('seasons', () => {
	beforeEach(() => {
		stored = new Map();
		written.length = 0;
	});

	it('is off until switched on, and reads the ways AtomCMS stores a flag', async () => {
		expect(await seasons()).toEqual({ xmas: false });
		for (const on of ['1', 'true', 'on']) {
			stored = new Map([[XMAS_KEY, on]]);
			expect((await seasons()).xmas, on).toBe(true);
		}
	});

	it('writes only a change, and says what it was', async () => {
		expect(await saveXmas(true)).toEqual({ key: XMAS_KEY, from: '', to: '1' });
		expect(await saveXmas(true)).toBeNull();
		expect(await saveXmas(false)).toEqual({ key: XMAS_KEY, from: '1', to: '0' });
		expect(written).toEqual([
			{ key: XMAS_KEY, value: '1' },
			{ key: XMAS_KEY, value: '0' }
		]);
	});
});
