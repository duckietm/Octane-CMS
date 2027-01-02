import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseFigure } from './figure';
import { clothes } from './fixtures';
import { parseQuery, queryKey } from './params';

const FIGURE_DATA = { palettes: [{ id: 1, colors: [{ id: 5, hexCode: 'FF8000' }] }], setTypes: [{ type: 'hd', paletteId: 1, sets: [{ id: 180, parts: [{ id: 1, type: 'bd', index: 0, colorindex: 1 }] }] }] };
const FIGURE_MAP = { libraries: [{ id: 'body', revision: 1, parts: [{ id: 1, type: 'bd' }] }] };

let root = '';
beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), 'imager-'));
	await mkdir(join(root, 'clothes'));
	await writeFile(join(root, 'figuredata.json'), JSON.stringify(FIGURE_DATA));
	await writeFile(join(root, 'figuremap.json'), JSON.stringify(FIGURE_MAP));
	await writeFile(join(root, 'clothes', 'body.hab'), clothes('body', { h_std_bd_1_2_0: [255, 255, 255] }));
	vi.stubEnv('AVATAR_FIGUREDATA', join(root, 'figuredata.json'));
	vi.stubEnv('AVATAR_FIGUREMAP', join(root, 'figuremap.json'));
	vi.stubEnv('AVATAR_CLOTHES', join(root, 'clothes'));
	vi.stubEnv('AVATAR_ACTIONS', '');
	vi.stubEnv('AVATAR_EFFECTMAP', '');
	vi.stubEnv('AVATAR_EFFECTS', '');
	vi.stubEnv('STORAGE_DIR', join(root, 'storage'));
	// Each test starts with nothing in memory.
	vi.resetModules();
	vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(async () => {
	vi.useRealTimers();
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
	await rm(root, { recursive: true, force: true });
});

const ask = async (imager: typeof import('./imager')) => {
	const query = parseQuery(new URLSearchParams('figure=hd-180-5&frame=0'));
	const figure = parseFigure('hd-180-5')!;
	return (await imager.avatarImage(query, figure, queryKey(query, figure), () => true))!;
};
const onDisk = async () => (await readdir(join(root, 'storage', 'avatars'), { recursive: true }).catch(() => [])).filter((name) => name.endsWith('.png')).length;

describe('the pictures that are kept', () => {
	it('draws one again once the library it missed can be read', async () => {
		vi.useFakeTimers({ toFake: ['Date'] });
		const imager = await import('./imager');
		const file = join(root, 'clothes', 'body.hab');
		await writeFile(file, 'half a download');

		const broken = await ask(imager);
		expect(broken).toMatchObject({ drawn: true, complete: false });
		expect(await ask(imager)).toMatchObject({ drawn: false, complete: false, etag: broken.etag });

		await writeFile(file, clothes('body', { h_std_bd_1_2_0: [255, 255, 255] }));
		vi.setSystemTime(Date.now() + 6 * 60_000);
		const whole = await ask(imager);
		expect(whole).toMatchObject({ drawn: true, complete: true });
		expect(whole.etag).not.toBe(broken.etag);
		expect(whole.png.equals(broken.png)).toBe(false);
		await vi.waitFor(async () => expect(await onDisk()).toBe(1));
	});

	it('keeps one without a library the hotel does not have', async () => {
		await rm(join(root, 'clothes', 'body.hab'));
		expect(await ask(await import('./imager'))).toMatchObject({ drawn: true, complete: true });
	});

	it('draws them again when the clothes are somewhere else', async () => {
		vi.stubEnv('AVATAR_CLOTHES', join(root, 'nowhere'));
		const wrong = await ask(await import('./imager'));
		await vi.waitFor(async () => expect(await onDisk()).toBe(1));
		vi.stubEnv('AVATAR_CLOTHES', join(root, 'clothes'));
		vi.resetModules();
		const right = await ask(await import('./imager'));
		expect(right.drawn).toBe(true);
		expect(right.png.equals(wrong.png)).toBe(false);
	});

	it('reads the figure data again for a version it does not have, once', async () => {
		const { getGamedata } = await import('./renderer');
		const first = await getGamedata();
		await writeFile(join(root, 'figuremap.json'), JSON.stringify({ ...FIGURE_MAP, extra: 1 }));
		expect(await getGamedata()).toBe(first);
		const second = await getGamedata('another');
		expect(second.version).not.toBe(first.version);
		await writeFile(join(root, 'figuremap.json'), JSON.stringify({ ...FIGURE_MAP, extra: 2 }));
		expect(await getGamedata('another')).toBe(second);
	});

	it('reads figure data with comments in it, as the client does', async () => {
		await writeFile(join(root, 'figuremap.json'), `// our clothes\n${JSON.stringify(FIGURE_MAP).replace(']}', '],}')}`);
		expect(await ask(await import('./imager'))).toMatchObject({ complete: true });
	});
});

describe('the drawing workers', () => {
	it('are told the version, and are free again after a picture that could not be sent', async () => {
		const file = join(root, 'worker.mjs');
		await writeFile(file, `import { parentPort } from 'node:worker_threads';\nparentPort.on('message', (task) => parentPort.postMessage({ id: task.id, png: new Uint8Array([1]), complete: true, version: task.version }));`);
		const { ImagerPool } = await import('./imagerPool');
		const pool = new ImagerPool(pathToFileURL(file), 1, 4, () => new Error('busy'));
		const query = parseQuery(new URLSearchParams('figure=hd-180-5'));
		const figure = parseFigure('hd-180-5')!;
		await expect(pool.draw({ ...query, gesture: (() => undefined) as unknown as string }, figure, 'v1')).rejects.toThrow();
		await expect(pool.draw(query, figure, 'v2')).resolves.toMatchObject({ complete: true, version: 'v2' });
	});
});

describe('the answer', () => {
	const answer = async (etag?: string) => {
		const { avatarImageResponse } = await import('./response');
		const url = new URL('http://hotel.example/habbo-imaging/avatarimage?figure=hd-180-5&frame=0');
		const request = new Request(url, { headers: etag ? { 'if-none-match': etag } : {} });
		return avatarImageResponse({ url, request, getClientAddress: () => '10.1.1.1' } as unknown as Parameters<typeof avatarImageResponse>[0]);
	};

	it('knows its own picture behind a proxy that compresses', async () => {
		const first = await answer();
		expect(first.status).toBe(200);
		expect(first.headers.get('cache-control')).toContain('max-age=86400');
		const etag = first.headers.get('etag')!;
		expect((await answer(`W/${etag}`)).status).toBe(304);
		expect((await answer(`"other", ${etag}`)).status).toBe(304);
		expect((await answer('"other"')).status).toBe(200);
	});

	it('lets nobody keep a picture that misses something for a day', async () => {
		await writeFile(join(root, 'clothes', 'body.hab'), 'half a download');
		expect((await answer()).headers.get('cache-control')).toBe('public, max-age=300');
	});
});
