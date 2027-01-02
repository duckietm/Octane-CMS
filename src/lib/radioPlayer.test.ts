import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RadioNow } from './server/radio';

/** The browser's locks, as far as the radio uses them: one holder, and who waits. */
class Locks {
	held: { mine: object; lose: (why: Error) => void } | null = null;
	waiting: (() => void)[] = [];
	query = async () => ({ held: this.held ? [{ name: 'octane.radio' }] : [] });
	request = (_name: string, options: { steal?: boolean; signal?: AbortSignal }, run: () => Promise<unknown>) =>
		new Promise((resolve, reject) => {
			const take = () => {
				const mine = {};
				this.held?.lose(new Error('stolen'));
				this.held = { mine, lose: reject };
				void Promise.resolve(run()).then((value) => {
					if (this.held?.mine === mine) this.free();
					resolve(value);
				});
			};
			if (options.steal || !this.held) take();
			else {
				this.waiting.push(take);
				options.signal?.addEventListener('abort', () => {
					this.waiting = this.waiting.filter((each) => each !== take);
					reject(new Error('aborted'));
				});
			}
		});
	free() {
		this.held = null;
		this.waiting.shift()?.();
	}
}

class FakeAudio extends EventTarget {
	static last: FakeAudio;
	static broken = false;
	src = '';
	volume = 1;
	paused = true;
	currentTime = 0;
	readyState = 4;
	ended = false;
	error = null;
	constructor() {
		super();
		FakeAudio.last = this;
	}
	play = async () => {
		if (FakeAudio.broken) throw new Error('no internet');
		this.paused = false;
		this.dispatchEvent(new Event('playing'));
	};
	pause = () => void (this.paused = true);
	load = () => undefined;
	removeAttribute = () => void (this.src = '');
}

const station = { id: 1, name: 'Hotel', genre: null, url: 'https://stream.test/live', logo: null, kind: 'always' as const };
const now: RadioNow = { live: null, next: null, stations: [station] };
let locks: Locks;
let page: EventTarget;

const open = async () => {
	vi.resetModules();
	const { radio } = await import('./radio.svelte');
	radio.sync({ autostart: true, now }, false);
	await vi.advanceTimersByTimeAsync(10);
	return radio;
};

beforeEach(() => {
	vi.useFakeTimers();
	locks = new Locks();
	page = new EventTarget();
	FakeAudio.broken = false;
	const kept = new Map<string, string>();
	vi.stubGlobal('localStorage', { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value) });
	vi.stubGlobal('navigator', { locks, userActivation: { hasBeenActive: true } });
	vi.stubGlobal('window', page);
	vi.stubGlobal('document', { visibilityState: 'hidden' });
	vi.stubGlobal('Audio', FakeAudio);
	vi.stubGlobal('HTMLMediaElement', { HAVE_FUTURE_DATA: 3 });
});
afterEach(() => {
	vi.clearAllTimers();
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('the radio of the website', () => {
	it('starts by itself when no other window plays', async () => {
		const radio = await open();
		expect(radio.playing).toBe(true);
		expect(locks.held).not.toBeNull();
	});

	it('does not stop the radio in the hotel when a page is opened, and goes on when the hotel closes', async () => {
		const lost = vi.fn();
		locks.held = { mine: {}, lose: lost };
		const radio = await open();
		expect(lost).not.toHaveBeenCalled();
		expect([radio.playing, radio.away]).toEqual([false, true]);

		locks.free();
		await vi.advanceTimersByTimeAsync(1000);
		expect([radio.playing, radio.away]).toEqual([true, false]);
	});

	it('does take the sound when the player presses play', async () => {
		const lost = vi.fn();
		locks.held = { mine: {}, lose: lost };
		const radio = await open();
		radio.toggle();
		await vi.advanceTimersByTimeAsync(10);
		expect(lost).toHaveBeenCalled();
		expect(radio.playing).toBe(true);
	});

	it('is on again when the internet is back after all tries', async () => {
		FakeAudio.broken = true;
		const radio = await open();
		await vi.advanceTimersByTimeAsync(20_000);
		expect([radio.on, radio.failed]).toEqual([false, true]);

		FakeAudio.broken = false;
		page.dispatchEvent(new Event('online'));
		await vi.advanceTimersByTimeAsync(10);
		expect([radio.playing, radio.failed]).toEqual([true, false]);
	});
});
