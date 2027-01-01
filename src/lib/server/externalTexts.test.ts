import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it, vi } from 'vitest';

const files = vi.hoisted(() => ({ texts: '' }));
vi.mock('./env', async (original) => {
	const { env } = await original<typeof import('./env')>();
	return { env: new Proxy(env, { get: (target, key) => (key === 'externalTextsFile' ? files.texts : Reflect.get(target, key)) }) };
});
vi.mock('./database', () => ({ db: () => ({}), now: () => 1000 }));

const { updateExternalTexts } = await import('./drawnBadges');
const folder = await mkdtemp(join(tmpdir(), 'texts-'));
afterAll(() => rm(folder, { recursive: true }));

it('keeps every change of the texts when several are saved at once', async () => {
	files.texts = join(folder, 'ExternalTexts.json');
	await writeFile(files.texts, '{"kept":"yes"}');
	const names = Array.from({ length: 8 }, (_, index) => `badge_name_${index}`);
	expect(await Promise.all(names.map((name) => updateExternalTexts((texts) => void (texts[name] = name))))).toEqual(names.map(() => 'updated'));
	expect(Object.keys(JSON.parse(await readFile(files.texts, 'utf8')))).toEqual(['kept', ...names]);
});
