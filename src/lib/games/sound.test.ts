import { afterEach, describe, expect, it, vi } from 'vitest';

class Context {
	state = 'running';
	currentTime = 0;
	destination = {};
	static started = 0;
	createGain = () => ({ gain: { value: 1 }, connect: () => undefined });
	createBufferSource = () => ({ connect: (to: unknown) => to, start: () => void Context.started++ });
	decodeAudioData = async () => ({});
}

afterEach(() => vi.unstubAllGlobals());

describe('the sounds of the games', () => {
	it('are loaded again when they failed to load', async () => {
		vi.stubGlobal('window', { AudioContext: Context });
		const fetched = vi
			.fn()
			.mockRejectedValueOnce(new Error('offline'))
			.mockResolvedValue({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) });
		vi.stubGlobal('fetch', fetched);
		const { playSound, preloadSounds } = await import('./sound');

		preloadSounds(['/splash.mp3']);
		await new Promise((resolve) => setTimeout(resolve));
		playSound('/splash.mp3');
		await vi.waitFor(() => expect(Context.started).toBe(1));
		playSound('/splash.mp3');
		await vi.waitFor(() => expect(Context.started).toBe(2));
		expect(fetched).toHaveBeenCalledTimes(2);
	});
});
