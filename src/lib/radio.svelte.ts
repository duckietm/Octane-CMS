import type { RadioNow, RadioStation } from './server/radio';

/**
 * The website's radio, playing on while the player walks from page to page (one per browser window; the booth and the
 * small player only draw it). The radio over the game is its own (static/octane/client-radio.js): both keep the
 * station, the volume and "off" under the same key, and hand the sound over with a browser lock, so only one window
 * plays. When the hotel's window closes, the website goes on.
 */
const KEY = 'octane.radio';
const LOCK = 'octane.radio';
// A stream that breaks is started again after these waits; one that played this long starts counting afresh.
const RETRY_MS = [250, 1000, 3000, 8000];
const STABLE_MS = 10_000;
const ASK_MS = 30_000;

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
	now = $state.raw<RadioNow>({ live: null, next: null });
	stationId = $state(0);
	/** The player wants to hear it (it may still be loading or starting again). */
	on = $state(false);
	playing = $state(false);
	/** Waits for the first click: a browser allows no sound before it. */
	waiting = $state(false);
	/** Another window (the hotel) has the sound. */
	away = $state(false);
	failed = $state(false);
	/** Played since the page was opened: the small player shows. */
	used = $state(false);
	volume = $state(5);
	/** An iPhone leaves the volume to its own buttons. */
	canVolume = $state(true);
	liked = $state(0);

	readonly station = $derived(this.stations.find((each) => each.id === this.stationId) ?? this.stations[0] ?? null);
	/** The live broadcast's own station, when another one is chosen. */
	readonly elsewhere = $derived(this.now.live !== null && this.now.live.stationId !== this.station?.id);
	readonly live = $derived(this.now.live !== null && !this.elsewhere ? this.now.live : null);

	#audio: HTMLAudioElement | null = null;
	#tries = 0;
	#retry: ReturnType<typeof setTimeout> | null = null;
	#poll: ReturnType<typeof setInterval> | null = null;
	#since = 0;
	#release: (() => void) | null = null;
	#queue: AbortController | null = null;
	#quiet = false;
	#resume = false;
	#started = false;

	/** Called by RadioDock whenever the page's data changes: null (logged out, switched off) stops it. */
	sync(data: { stations: RadioStation[]; autostart: boolean; now: RadioNow } | null, quiet: boolean) {
		if (!data) {
			if (this.#started) this.stop();
			this.#started = false;
			this.used = false;
			this.stations = [];
			return;
		}
		this.stations = data.stations;
		this.now = data.now;
		const first = !this.#started;
		if (first) {
			this.#started = true;
			this.#prepare();
			const saved = read();
			this.stationId = data.now.live?.stationId ?? data.stations.find((each) => String(each.id) === saved.station)?.id ?? data.stations[0].id;
			// Where the volume can not be set it would start loud: there only when asked.
			this.#resume = data.autostart && saved.off !== true && this.canVolume;
		}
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
			this.play();
		}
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

		// A stream can hang without an error, or never send any sound: when its time stands still it is started again.
		let last = -1;
		let stuck = 0;
		setInterval(() => {
			if (!this.on || audio.paused || this.#retry !== null) {
				last = -1;
				stuck = 0;
			} else if (audio.currentTime !== last) {
				last = audio.currentTime;
				stuck = 0;
			} else if (++stuck >= 3) {
				stuck = 0;
				this.#again();
			}
		}, 2500);
		setInterval(() => (this.playing || document.visibilityState === 'visible') && this.#started && void this.ask(), ASK_MS);
	}

	/** Asks who is live now. */
	async ask() {
		try {
			const response = await fetch('/api/radio');
			if (response.ok) this.now = (await response.json()) as RadioNow;
		} catch {
			// Offline for a moment: asked again later.
		}
	}

	play(stationId = this.stationId) {
		const chosen = stationId !== this.stationId;
		this.#silence();
		this.#queue?.abort();
		this.#queue = null;
		this.away = false;
		this.stationId = stationId;
		this.on = true;
		this.failed = false;
		this.#tries = 0;
		if (chosen) remember({ station: String(stationId) });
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
		remember({ station: String(stationId), off: false });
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
		if (this.#release || !navigator.locks) return;
		let mine: () => void = () => {};
		const held = new Promise<void>((resolve) => (mine = resolve));
		this.#release = mine;
		navigator.locks.request(LOCK, { steal: true }, () => held).catch(() => {
			// Taken over by the radio in the game, or another window of the website.
			if (this.#release !== mine) return;
			this.#release = null;
			this.#silence();
			this.on = false;
			this.away = true;
			this.#standBy();
		});
	}

	/** Goes on when the window that took over closes, unless the player stopped the radio there. */
	#standBy() {
		const queue = (this.#queue = new AbortController());
		navigator.locks
			.request(LOCK, { signal: queue.signal }, async () => {
				// What the other window wrote last ("off") needs a moment to reach this one.
				await new Promise((resolve) => setTimeout(resolve, 300));
				if (this.#queue !== queue) return;
				this.#queue = null;
				this.away = false;
				const saved = read();
				if (saved.off === true || !this.#started) return;
				if (typeof saved.volume === 'number') this.setVolume(saved.volume, false);
				this.stationId = this.stations.find((each) => String(each.id) === saved.station)?.id ?? this.stationId;
				if (this.#quiet) {
					this.#resume = true;
					return;
				}
				this.on = true;
				this.failed = false;
				this.#tries = 0;
				// Its sound takes the lock again (#claim).
				this.#start();
			})
			.catch(() => {});
	}

	/** A heart for the DJ on the air; the answer is an error to show, or null. */
	async like(): Promise<string | null> {
		const live = this.now.live;
		if (!live) return null;
		const answer = await this.#send({ action: 'like' });
		if (answer.error) return answer.error;
		this.liked = answer.liked ? live.id : 0;
		if (this.now.live?.id === live.id) this.now = { ...this.now, live: { ...this.now.live, likes: answer.likes ?? live.likes } };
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
