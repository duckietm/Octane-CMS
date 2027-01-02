import type { RadioNow, RadioStation } from './server/radio';

/**
 * The website's radio, playing on while the player walks from page to page (one per browser window; the booth and the
 * small player only draw it). The radio over the game is its own (static/octane/client-radio.js): both keep the
 * station, the volume and "off" under the same key, and hand the sound over with a browser lock (messages between the
 * windows on a plain http:// site), so only one window plays. When the hotel's window closes, the website goes on.
 */
const KEY = 'octane.radio';
const LOCK = 'octane.radio';
// A stream that breaks is started again after these waits; one that played this long starts counting afresh.
const RETRY_MS = [250, 1000, 3000, 8000];
const STABLE_MS = 10_000;
const ASK_MS = 30_000;
// A live MP3 can need long before the browser has enough to start (a minute in some Edges), and starting over would
// throw away what it has; one that played may pause a while.
const START_MS = 90_000;
const STALL_MS = 15_000;
// After this the player tells that it is still loading, or that the sound comes in and this device does not play it.
const SLOW_MS = 4000;

interface Saved {
	station?: string;
	volume?: number;
	off?: boolean;
}

const read = (): Saved & Record<string, unknown> => {
	try {
		return JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {};
	} catch {
		return {};
	}
};
const remember = (values: Saved) => {
	try {
		// Read again: the radio in the game's window writes here too.
		localStorage.setItem(KEY, JSON.stringify({ ...read(), ...values }));
	} catch {
		// A browser that keeps nothing: the radio starts as new the next time.
	}
};

/**
 * "Off" holds until the player logs out: seen as a guest, the next login starts the radio again (here and in the game,
 * where closing the player also hid it). Station, volume and place stay.
 */
export const forgetOff = () => {
	try {
		const { off, hidden, ...rest } = read();
		if (off !== undefined || hidden !== undefined) localStorage.setItem(KEY, JSON.stringify(rest));
	} catch {
		// Nothing is kept in this browser.
	}
};

class Radio {
	stations = $state.raw<RadioStation[]>([]);
	now = $state.raw<RadioNow>({ live: null, next: null, stations: [] });
	stationId = $state(0);
	/** The player wants to hear it (it may still be loading or starting again). */
	on = $state(false);
	playing = $state(false);
	/** Waits for the first click: a browser allows no sound before it. */
	waiting = $state(false);
	/** Another window (the hotel) has the sound. */
	away = $state(false);
	failed = $state(false);
	/** Takes long: still loading, or the sound is there and the device plays none (no speakers, a sound card that hangs). */
	trouble = $state<'' | 'loading' | 'mute'>('');
	/** Played since the page was opened: the small player shows. */
	used = $state(false);
	/** Runs in this browser: from then on the lists here count, not those the page came with. */
	ready = $state(false);
	volume = $state(5);
	/** An iPhone leaves the volume to its own buttons. */
	canVolume = $state(true);

	readonly station = $derived(this.stations.find((each) => each.id === this.stationId) ?? this.stations[0] ?? null);
	/** The live broadcast's own station, when another one is chosen. */
	readonly elsewhere = $derived(this.now.live !== null && this.now.live.stationId !== this.station?.id);
	readonly live = $derived(this.now.live !== null && !this.elsewhere ? this.now.live : null);

	#audio: HTMLAudioElement | null = null;
	#tries = 0;
	#retry: ReturnType<typeof setTimeout> | null = null;
	#poll: ReturnType<typeof setInterval> | null = null;
	#since = 0;
	/** When the time of the sound last moved, and where it was. */
	#moved = 0;
	#last = 0;
	#release: (() => void) | null = null;
	#queue: AbortController | null = null;
	/** Without browser locks (they need https): the windows tell each other who plays. */
	#channel: BroadcastChannel | null = null;
	#claimed = 0;
	#quiet = false;
	#resume = false;
	#started = false;

	/** Called by RadioDock whenever the page's data changes: null (logged out, switched off) stops it. */
	sync(data: { autostart: boolean; now: RadioNow } | null, quiet: boolean) {
		if (!data) {
			if (this.#started) this.stop();
			this.#started = false;
			this.ready = false;
			this.used = false;
			this.stations = [];
			return;
		}
		const first = !this.#started;
		if (first) {
			this.#started = true;
			this.ready = true;
			this.#prepare();
			const saved = read();
			this.now = data.now;
			this.stations = data.now.stations;
			this.stationId = data.now.live?.stationId ?? this.#usual();
			// Where the volume can not be set it would start loud: there only when asked.
			this.#resume = data.autostart && saved.off !== true && this.canVolume && this.stations.length > 0;
		} else this.#take(data.now);
		// The games have their own music: silent there, and on again afterwards.
		if (quiet && !this.#quiet && this.on) {
			this.#resume = true;
			this.#quiet = true;
			this.stop();
			return;
		}
		this.#quiet = quiet;
		if (!quiet && this.#resume) {
			this.#resume = false;
			void this.#playUnlessTaken();
		}
	}

	/**
	 * Starting by itself never takes the sound from a window that plays (the hotel stopped as soon as the player opened
	 * a page of the website): it waits for that one to close. The player's own click does take it.
	 */
	async #playUnlessTaken() {
		const held = await navigator.locks?.query().then((locks) => locks.held ?? []).catch(() => []);
		if (!this.#started || this.on || this.#queue) return;
		if (this.#quiet) {
			this.#resume = true;
			return;
		}
		if (!held?.some((lock) => lock.name === LOCK)) return this.play();
		this.away = true;
		this.#standBy();
	}

	#prepare() {
		if (this.#audio) return;
		const audio = (this.#audio = new Audio());
		audio.preload = 'none';
		const saved = read();
		audio.volume = 0.5;
		this.canVolume = audio.volume === 0.5;
		this.setVolume(typeof saved.volume === 'number' && Number.isFinite(saved.volume) ? saved.volume : 5, false);

		audio.addEventListener('playing', () => {
			if (!this.on) return;
			this.playing = true;
			this.used = true;
			this.#since = Date.now();
			this.#claim();
		});
		audio.addEventListener('ended', () => this.#again());
		audio.addEventListener('error', () => this.#again());
		// Paused from outside (headphones out, the media keys): the radio is off.
		audio.addEventListener('pause', () => {
			if (this.on && this.playing && this.#retry === null && !audio.ended && !audio.error) this.stop();
		});

		if (!navigator.locks && typeof BroadcastChannel !== 'undefined') this.#talk();

		// The internet was gone for longer than the tries took: on again when it is back.
		window.addEventListener('online', () => this.failed && !this.on && this.#started && !this.#quiet && void this.#playUnlessTaken());

		// A stream can hang without an error, or never send any sound: when its time stands still it is started again.
		setInterval(() => {
			if (!this.on || audio.paused || this.#retry !== null || audio.currentTime !== this.#last) {
				this.#last = audio.currentTime;
				this.#moved = Date.now();
				this.trouble = this.on && this.#retry !== null ? 'loading' : '';
				return;
			}
			const still = Date.now() - this.#moved;
			// Enough of the stream is here: loading it again would not help.
			const mute = audio.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA;
			if (still >= SLOW_MS) this.trouble = mute ? 'mute' : 'loading';
			if (!mute && still >= (this.#last > 0 ? STALL_MS : START_MS)) this.#again();
		}, 1000);
		setInterval(() => (this.playing || document.visibilityState === 'visible') && this.#started && void this.ask(), ASK_MS);
	}

	/** The 24/7 station the player listens to: the one chosen last, else the first. */
	#usual(): number {
		const saved = read();
		const always = this.stations.filter((each) => each.kind !== 'live');
		return (always.find((each) => String(each.id) === saved.station) ?? always[0] ?? this.stations[0])?.id ?? 0;
	}

	/** What is on now. A live stream that is over is gone from the list: back to the normal radio. */
	#take(now: RadioNow) {
		const listed = now.stations.some((each) => each.id === this.stationId);
		this.now = now;
		this.stations = now.stations;
		if (listed) return;
		const goOn = this.on && this.stations.length > 0;
		if (this.on && !goOn) this.stop();
		this.stationId = this.#usual();
		if (goOn) this.play();
	}

	/** Asks who is live now. */
	async ask() {
		try {
			const response = await fetch('/api/radio');
			if (response.ok && this.#started) this.#take((await response.json()) as RadioNow);
		} catch {
			// Offline for a moment: asked again later.
		}
	}

	play(stationId = this.stationId) {
		this.#silence();
		this.#queue?.abort();
		this.#queue = null;
		this.away = false;
		this.stationId = stationId;
		this.on = true;
		this.failed = false;
		this.#tries = 0;
		this.#start();
	}

	stop() {
		this.on = false;
		this.failed = false;
		this.away = false;
		this.#queue?.abort();
		this.#queue = null;
		this.#silence();
		this.#release?.();
		this.#release = null;
	}

	/** The play button. */
	toggle() {
		if (this.on && !this.waiting) {
			remember({ off: true });
			this.stop();
		} else {
			this.play();
			remember({ off: false });
		}
	}

	choose(stationId: number) {
		this.play(stationId);
		// A live stream is for now; the player's own station stays the 24/7 one.
		remember(this.station?.kind === 'live' ? { off: false } : { station: String(stationId), off: false });
	}

	step(by: 1 | -1) {
		const at = this.stations.findIndex((each) => each.id === this.station?.id);
		this.choose(this.stations[(at + by + this.stations.length) % this.stations.length].id);
	}

	/** The small player's cross: off and away. */
	dismiss() {
		this.stop();
		this.used = false;
		remember({ off: true });
	}

	setVolume(percent: number, keep = true) {
		this.volume = Math.max(0, Math.min(100, Math.round(percent)));
		if (this.#audio) this.#audio.volume = this.volume / 100;
		if (keep) remember({ volume: this.volume });
	}

	#start() {
		const audio = this.#audio!;
		const wanted = this.station;
		if (!wanted) return;
		this.#last = 0;
		this.#moved = Date.now();
		audio.src = wanted.url;
		audio.play().catch((problem: Error) => {
			// Another station or a stop came in between: that one decides.
			if (!this.on || this.station !== wanted || problem.name === 'AbortError') return;
			if (problem.name !== 'NotAllowedError') this.#again();
			else this.#waitForClick();
		});
	}

	#waitForClick() {
		this.#silence();
		this.waiting = true;
		window.addEventListener('keydown', this.#clicked, true);
		// Clicked before and still not allowed (Safari): it has to start inside a whole click.
		if (navigator.userActivation?.hasBeenActive) {
			window.addEventListener('click', this.#clicked, true);
			return;
		}
		window.addEventListener('pointerdown', this.#clicked, true);
		// A touch only counts for the browser once the finger is up: asked twice a second.
		this.#poll = setInterval(() => navigator.userActivation?.hasBeenActive && this.#clicked(), 500);
	}

	#clicked = (event?: Event) => {
		// The radio's own buttons decide themselves.
		if (event?.target instanceof Element && event.target.closest('[data-radio-ui]')) {
			if (this.#poll) clearInterval(this.#poll);
			return;
		}
		this.#stopWaiting();
		if (this.on) this.#start();
	};

	#stopWaiting() {
		this.waiting = false;
		if (this.#poll) clearInterval(this.#poll);
		this.#poll = null;
		window.removeEventListener('pointerdown', this.#clicked, true);
		window.removeEventListener('click', this.#clicked, true);
		window.removeEventListener('keydown', this.#clicked, true);
	}

	#silence() {
		if (this.#retry) clearTimeout(this.#retry);
		this.#retry = null;
		this.#stopWaiting();
		this.playing = false;
		this.trouble = '';
		if (!this.#audio) return;
		this.#audio.pause();
		// Without an address the browser really stops downloading the stream.
		this.#audio.removeAttribute('src');
		this.#audio.load();
	}

	#again() {
		if (!this.on || this.#retry !== null || this.waiting) return;
		if (this.#since && Date.now() - this.#since >= STABLE_MS) this.#tries = 0;
		this.#since = 0;
		this.playing = false;
		if (this.#tries >= RETRY_MS.length) {
			this.stop();
			this.failed = true;
			return;
		}
		this.#retry = setTimeout(() => {
			this.#retry = null;
			this.#start();
		}, RETRY_MS[this.#tries++]);
	}

	/** Takes the sound over from any other window of the hotel. */
	#claim() {
		if (this.#release) return;
		if (!navigator.locks) {
			if (!this.#channel) return;
			this.#claimed = Date.now() + Math.random();
			this.#release = () => this.#channel?.postMessage({ free: true });
			this.#channel.postMessage({ claimed: this.#claimed });
			return;
		}
		let mine: () => void = () => {};
		const held = new Promise<void>((resolve) => (mine = resolve));
		this.#release = mine;
		navigator.locks.request(LOCK, { steal: true }, () => held).catch(() => {
			// Taken over by the radio in the game, or another window of the website.
			if (this.#release === mine) this.#lost();
		});
	}

	#lost() {
		this.#release = null;
		this.#silence();
		this.on = false;
		this.away = true;
		this.#standBy();
	}

	/** The same without locks: whoever starts last plays, and tells it when it stops or its window closes. */
	#talk() {
		const channel = (this.#channel = new BroadcastChannel(LOCK));
		channel.onmessage = ({ data }: MessageEvent<{ claimed?: number; free?: boolean }>) => {
			// Two that start at the same moment: only the earlier one gives way.
			if (data.claimed && this.#release && data.claimed > this.#claimed) this.#lost();
			else if (data.claimed && this.#queue) this.#standBy();
			else if (data.free && this.#queue) void this.#goOn(this.#queue);
		};
		window.addEventListener('pagehide', () => this.#release?.());
	}

	/** Goes on when the window that took over closes, unless the player stopped the radio there. */
	#standBy() {
		const queue = (this.#queue = new AbortController());
		// Without locks the other window's message calls #goOn.
		navigator.locks?.request(LOCK, { signal: queue.signal }, () => this.#goOn(queue)).catch(() => {
			// Taken by another window just before this one went on: wait again.
			if (this.#queue === queue) this.#standBy();
		});
	}

	async #goOn(queue: AbortController) {
		// What the other window wrote last ("off") needs a moment to reach this one.
		await new Promise((resolve) => setTimeout(resolve, 300));
		if (this.#queue !== queue) return;
		this.#queue = null;
		this.away = false;
		const saved = read();
		if (saved.off === true || !this.#started) return;
		if (typeof saved.volume === 'number') this.setVolume(saved.volume, false);
		if (this.station?.kind !== 'live') this.stationId = this.#usual();
		if (this.#quiet) {
			this.#resume = true;
			return;
		}
		this.on = true;
		this.failed = false;
		this.#tries = 0;
		// Claimed before it sounds: a hotel that was only refreshed claims later, and so keeps the radio.
		this.#claim();
		this.#start();
	}

	/** A heart for the DJ on the air; the answer is an error to show, or null. */
	async like(): Promise<string | null> {
		const live = this.now.live;
		if (!live) return null;
		const answer = await this.#send({ action: 'like' });
		if (answer.error) return answer.error;
		if (this.now.live?.id === live.id) this.now = { ...this.now, live: { ...this.now.live, likes: answer.likes ?? live.likes, liked: answer.liked === true } };
		return null;
	}

	/** A song request or shout-out; the answer is an error to show, or null. */
	async request(kind: string, message: string): Promise<string | null> {
		return (await this.#send({ action: 'ask', kind, message })).error ?? null;
	}

	async #send(body: Record<string, unknown>): Promise<{ error?: string; liked?: boolean; likes?: number }> {
		try {
			const response = await fetch('/api/radio', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
			return await response.json();
		} catch {
			return { error: '…' };
		}
	}
}

/** One for the whole website (on the server it only holds its first, empty state). */
export const radio = new Radio();
