/**
 * The games' sounds, through Web Audio rather than a new <audio> each time.
 *
 * Safari (every browser on an iPhone) plays no sound that does not start in a tap, and a game's sounds start
 * when something happens in the game. A Web Audio context woken up once by a tap plays any sound after that, and
 * its volume works too (an <audio>'s volume cannot be changed on an iPhone). Like the phone's other games, it is
 * silent while the phone's silent switch is on.
 */

type Webkit = Window & { webkitAudioContext?: typeof AudioContext };

let context: AudioContext | null | undefined;
const buffers = new Map<string, Promise<AudioBuffer | null>>();

const audio = (): AudioContext | null => {
	if (context !== undefined) return context;
	const Context = window.AudioContext ?? (window as Webkit).webkitAudioContext;
	try {
		context = Context ? new Context() : null;
	} catch {
		context = null;
	}
	return context;
};

const load = (url: string): Promise<AudioBuffer | null> => {
	let buffer = buffers.get(url);
	if (!buffer) {
		const ctx = audio();
		buffer = ctx
			? fetch(url)
					.then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(String(response.status)))))
					.then((data) => ctx.decodeAudioData(data))
					.catch(() => {
						// Tried again the next time: one bad moment would leave the game without this sound.
						buffers.delete(url);
						return null;
					})
			: Promise.resolve(null);
		buffers.set(url, buffer);
	}
	return buffer;
};

/** Loads the sounds now, so that the first time each plays it plays at once. */
export const preloadSounds = (urls: string[]): void => {
	for (const url of urls) void load(url);
};

/**
 * Wakes the sound up on the page's taps and keys (the first one, and again after the phone has put it to sleep:
 * another app, a call, the screen locked). Returns what stops listening.
 */
export const unlockSound = (): (() => void) => {
	const wake = () => {
		const ctx = audio();
		if (!ctx || ctx.state === 'running') return;
		void ctx.resume().catch(() => undefined);
		// An empty sound played in the tap itself: older iPhones need one before they play any other.
		const source = ctx.createBufferSource();
		source.buffer = ctx.createBuffer(1, 1, 22050);
		source.connect(ctx.destination);
		source.start(0);
	};
	const events = ['pointerdown', 'touchend', 'keydown', 'click'] as const;
	for (const event of events) window.addEventListener(event, wake, { capture: true, passive: true });
	return () => {
		for (const event of events) window.removeEventListener(event, wake, { capture: true });
	};
};

const start = (ctx: AudioContext, buffer: AudioBuffer, volume: number, loop: boolean): AudioBufferSourceNode => {
	const source = ctx.createBufferSource();
	const gain = ctx.createGain();
	source.buffer = buffer;
	source.loop = loop;
	gain.gain.value = volume;
	source.connect(gain).connect(ctx.destination);
	source.start(0);
	return source;
};

/** Plays a sound once. Before the first tap there is no sound (rather than all of them at once on the first tap). */
export const playSound = (url: string, volume = 1): void => {
	const ctx = audio();
	if (!ctx) {
		const element = new Audio(url);
		element.volume = volume;
		void element.play().catch(() => undefined);
		return;
	}
	if (ctx.state !== 'running') return;
	const asked = ctx.currentTime;
	void load(url).then((buffer) => {
		// Still loading after a second: too late for what it was for.
		if (buffer && ctx.state === 'running' && ctx.currentTime - asked < 1) start(ctx, buffer, volume, false);
	});
};

/** Plays a sound over and over (music) until stopped; it waits for the first tap if it has to. */
export const loopSound = (url: string, volume = 1): { stop: () => void } => {
	const ctx = audio();
	let stopped = false;

	if (!ctx) {
		const element = new Audio(url);
		element.loop = true;
		element.volume = volume;
		void element.play().catch(() => undefined);
		return { stop: () => element.pause() };
	}

	let source: AudioBufferSourceNode | null = null;
	const begin = () => {
		if (stopped || source || ctx.state !== 'running') return;
		void load(url).then((buffer) => {
			if (buffer && !stopped && !source && ctx.state === 'running') source = start(ctx, buffer, volume, true);
		});
	};
	ctx.addEventListener('statechange', begin);
	begin();

	return {
		stop: () => {
			stopped = true;
			ctx.removeEventListener('statechange', begin);
			source?.stop();
			source = null;
		}
	};
};

/** A sound made on the spot rather than loaded: a tone that slides from one pitch to another, or a burst of noise. */
export interface Synth {
	/** 'noise': a splash or a whoosh, filtered around `from` Hz (sliding to `to`). */
	wave: OscillatorType | 'noise';
	from: number;
	to?: number;
	ms: number;
	volume?: number;
	/** Starts this long after the call. */
	delayMs?: number;
}

/** Plays made-up sounds (the games without sound files of their own). Silent before the first tap, as playSound. */
export const playSynth = (parts: Synth[]): void => {
	const ctx = audio();
	if (!ctx || ctx.state !== 'running') return;

	for (const part of parts) {
		const at = ctx.currentTime + (part.delayMs ?? 0) / 1000;
		const end = at + part.ms / 1000;
		const gain = ctx.createGain();
		gain.gain.setValueAtTime(0.0001, at);
		gain.gain.exponentialRampToValueAtTime(part.volume ?? 0.3, at + Math.min(0.02, part.ms / 4000));
		gain.gain.exponentialRampToValueAtTime(0.0001, end);
		gain.connect(ctx.destination);

		if (part.wave === 'noise') {
			const length = Math.max(1, Math.floor((ctx.sampleRate * part.ms) / 1000));
			const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
			const data = buffer.getChannelData(0);
			for (let index = 0; index < length; index++) data[index] = Math.random() * 2 - 1;
			const source = ctx.createBufferSource();
			const filter = ctx.createBiquadFilter();
			source.buffer = buffer;
			filter.type = 'bandpass';
			filter.Q.value = 0.8;
			filter.frequency.setValueAtTime(part.from, at);
			filter.frequency.exponentialRampToValueAtTime(part.to ?? part.from, end);
			source.connect(filter).connect(gain);
			source.start(at);
			source.stop(end);
		} else {
			const oscillator = ctx.createOscillator();
			oscillator.type = part.wave;
			oscillator.frequency.setValueAtTime(part.from, at);
			oscillator.frequency.exponentialRampToValueAtTime(part.to ?? part.from, end);
			oscillator.connect(gain);
			oscillator.start(at);
			oscillator.stop(end);
		}
	}
};
