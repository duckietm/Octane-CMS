/**
 * The water of Lido Diving. It is put together on a picture of its own, as large as the room's artwork: the bottom that
 * wavers, light that plays over it, what of the swimmers is under water, and on top of that the ripples. Everything is
 * cut to the shape of the water and drawn before the players, so no ripple ever runs across somebody.
 */

/** Somebody in the water: where the water meets their body, and what of them is under it. */
export interface LidoBather {
	id: number;
	x: number;
	y: number;
	/** How far to the front of the room. */
	depth: number;
	moving: boolean;
	/** Draws all of them; only what is below the waterline is used. */
	paint: (ctx: CanvasRenderingContext2D) => void;
}

export interface LidoRipple {
	kind: 'ring' | 'wake';
	x: number;
	y: number;
	at: number;
	life: number;
	/** How far a ring grows (from, to); of a wake the way swum, as a step of length 1. */
	a: number;
	b: number;
	strength: number;
}

/** A small splash, of somebody who goes in or comes out. */
export interface LidoSplash {
	x: number;
	y: number;
	depth: number;
	at: number;
	/** Of who comes out: only the last, small pictures of it. */
	small: boolean;
}

const LIGHT = '#e4fdff';
const FOAM = '#b9f3f6';
const SPLASH_MS = 700;
const RING_EVERY = 1300;
const WAKE_EVERY = 90;
const MOST = 160;

/** The ripples there are, worked out from who is where. No canvas in here. */
export class LidoRipples {
	ripples: LidoRipple[] = [];
	splashes: LidoSplash[] = [];
	private readonly bathers = new Map<number, { x: number; y: number; depth: number; ringAt: number; wakeAt: number }>();
	private dives = new Set<number>();
	private seenAt = -Infinity;

	clear(): void {
		this.ripples = [];
		this.splashes = [];
		this.bathers.clear();
		this.dives.clear();
		this.seenAt = -Infinity;
	}

	/** `dived` is the dive that has just gone into the water, whose diver the big splash is for. */
	take(bathers: Pick<LidoBather, 'id' | 'x' | 'y' | 'depth' | 'moving'>[], dived: { id: number; userId: number; x: number; y: number; at: number } | null, now: number): void {
		// Just opened, or back from another tab: who is in the water then has not jumped in now.
		const first = now - this.seenAt > 1000;
		this.seenAt = now;
		this.ripples = this.ripples.filter((each) => now - each.at < each.life);
		this.splashes = this.splashes.filter((each) => now - each.at < SPLASH_MS);

		if (dived && !this.dives.has(dived.id)) {
			this.dives.add(dived.id);
			for (let index = 0; index < 5; index++) this.add({ kind: 'ring', x: dived.x, y: dived.y, at: dived.at + 150 + index * 260, life: 2600, a: 10, b: 105 - index * 9, strength: 0.95 - index * 0.12 });
		}

		for (const { id, x, y, depth, moving } of bathers) {
			const before = this.bathers.get(id);
			if (!before) {
				if (!first && id !== dived?.userId) this.splash(x, y, depth, now, false);
				this.bathers.set(id, { x, y, depth, ringAt: now + (id % 7) * 90, wakeAt: now });
				continue;
			}
			if (moving) {
				const [dx, dy] = [x - before.x, y - before.y];
				const way = Math.hypot(dx, dy);
				if (now - before.wakeAt >= WAKE_EVERY && way > 0.5) {
					this.add({ kind: 'wake', x, y, at: now, life: 1100, a: dx / way, b: dy / way, strength: 0.8 });
					Object.assign(before, { x, y, depth, wakeAt: now });
				}
				before.ringAt = now + 250;
			} else {
				Object.assign(before, { x, y, depth });
				if (now >= before.ringAt) {
					this.add({ kind: 'ring', x, y, at: now, life: 2300, a: 10, b: 27, strength: 0.6 });
					before.ringAt = now + RING_EVERY;
				}
			}
		}
		for (const [id, { x, y, depth }] of this.bathers) {
			if (bathers.some((each) => each.id === id)) continue;
			this.bathers.delete(id);
			if (!first) this.splash(x, y, depth, now, true);
		}
	}

	private splash(x: number, y: number, depth: number, now: number, small: boolean): void {
		this.splashes.push({ x, y, depth, at: now, small });
		for (const delay of small ? [0] : [100, 320]) this.add({ kind: 'ring', x, y, at: now + delay, life: 1700, a: 8, b: 36, strength: 0.8 });
	}

	private add(ripple: LidoRipple): void {
		this.ripples.push(ripple);
		if (this.ripples.length > MOST) this.ripples.shift();
	}
}

// ---- the light on the bottom: lines between cells that drift, on a tile that fits to itself, in pictures that come round again

const TILE = [168, 84] as const;
const PICTURES = 36;
const PICTURE_MS = 110;
const LINES_AT_ONCE = 14;
/** A number from 0 to 1 that is always the same for the same index. */
const chance = (index: number): number => {
	const value = Math.sin(index * 127.1 + 11.7) * 43758.5453;
	return value - Math.floor(value);
};
const CELLS = Array.from({ length: 20 }, (_, index) => ({ x: ((index % 5) + chance(index)) / 5, y: (Math.floor(index / 5) + chance(index + 50)) / 4, turn: chance(index + 90) * Math.PI * 2, way: index % 2 ? 1 : -1 }));

const layer = (width: number, height: number): CanvasRenderingContext2D => {
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	return canvas.getContext('2d')!;
};

export class LidoWater {
	readonly ripples = new LidoRipples();
	private readonly light: (CanvasPattern | null)[] = [];
	private making: { ctx: CanvasRenderingContext2D; picture: ImageData; line: number } | null = null;
	private lit = 0;
	private litAt = -Infinity;
	private readonly mix: CanvasRenderingContext2D;
	private readonly under: CanvasRenderingContext2D;
	private readonly rooms = new Map<string, { still: HTMLCanvasElement; shape: HTMLCanvasElement; left: number; top: number; right: number; bottom: number }>();
	private readonly calm: boolean;
	private mixed: { room: string; at: number } = { room: '', at: -Infinity };

	constructor(
		private readonly width: number,
		private readonly height: number
	) {
		this.mix = layer(width, height);
		this.under = layer(96, 64);
		// Who asked for less motion gets still water.
		this.calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
	}

	/** Draws the water of a room as it is at this moment. `still` draws the room's floor with the water on it, `shape` the water alone. */
	draw(ctx: CanvasRenderingContext2D, room: string, still: (ctx: CanvasRenderingContext2D) => void, shape: (ctx: CanvasRenderingContext2D) => void, bathers: LidoBather[], now: number): void {
		// Thirty times a second is enough for water, and half the work for a phone.
		const { still: floor, shape: water, left, top, right, bottom } = this.room(room, still, shape);
		const [width, height] = [right - left, bottom - top];
		if (this.mixed.room !== room || Math.abs(now - this.mixed.at) >= 30) {
			this.mixed = { room, at: now };
			this.stir(floor, water, left, top, width, height, bathers, now);
		}
		ctx.drawImage(this.mix.canvas, left, top, width, height, left, top, width, height);
	}

	/** Only the part of the room with water in it is touched: it is a third of the picture, and a phone notices. */
	private stir(floor: HTMLCanvasElement, water: HTMLCanvasElement, left: number, top: number, width: number, height: number, bathers: LidoBather[], now: number): void {
		const bottom = top + height;
		const { mix } = this;
		mix.save();
		mix.beginPath();
		mix.rect(left, top, width, height);
		mix.clip();
		mix.clearRect(left, top, width, height);

		// The bottom, line by line: each a pixel to the left or the right of its place.
		mix.drawImage(floor, left, top, width, height, left, top, width, height);
		if (!this.calm) {
			for (let y = top; y < bottom; ) {
				const from = y;
				const shift = this.shift(y, now);
				while (++y < bottom && this.shift(y, now) === shift);
				if (shift) mix.drawImage(floor, left, from, width, y - from, left + shift, from, width, y - from);
			}
		}
		const light = this.shine(now);
		if (light) {
			mix.fillStyle = light;
			mix.fillRect(left, top, width, height);
		}
		for (const bather of bathers) this.below(bather, now);
		if (!this.calm) this.glints(top, bottom, now);
		for (const { x, y, moving } of bathers) if (!moving) this.ring(x, y, 9.5 + (this.calm ? 0 : Math.sin(now / 380) * 0.8), 0.85, 3, now / 900);
		if (!this.calm) for (const ripple of this.ripples.ripples) this.ripple(ripple, now);

		mix.globalAlpha = 1;
		mix.globalCompositeOperation = 'destination-in';
		mix.drawImage(water, left, top, width, height, left, top, width, height);
		mix.restore();
	}

	private room(name: string, still: (ctx: CanvasRenderingContext2D) => void, shape: (ctx: CanvasRenderingContext2D) => void) {
		let known = this.rooms.get(name);
		if (!known) {
			const water = layer(this.width, this.height);
			shape(water);
			const floor = layer(this.width, this.height);
			still(floor);
			// Beside the water its own colour, so a line that moves aside brings no piece of the edge along.
			floor.globalCompositeOperation = 'destination-in';
			floor.drawImage(water.canvas, 0, 0);
			const { data } = water.getImageData(0, 0, this.width, this.height);
			let [left, top, right, bottom] = [this.width, this.height, 0, 0];
			for (let index = 3; index < data.length; index += 4) {
				if (!data[index]) continue;
				const x = ((index - 3) / 4) % this.width;
				const y = Math.floor(index / 4 / this.width);
				left = Math.min(left, x);
				right = Math.max(right, x + 1);
				top = Math.min(top, y);
				bottom = y + 1;
			}
			known = { still: floor.canvas, shape: water.canvas, left, top, right, bottom };
			this.rooms.set(name, known);
		}
		return known;
	}

	private shift(y: number, now: number): number {
		return Math.round(Math.sin(y * 0.21 + now / 620) * 0.75 + Math.sin(y * 0.083 - now / 940) * 0.7);
	}

	/** The light as it is now. Its pictures are made a few lines at a time, so the game never waits for them. */
	private shine(now: number): CanvasPattern | null {
		const [width, height] = TILE;
		if (this.light.length < PICTURES) {
			this.making ??= { ctx: layer(width, height), picture: new ImageData(width, height), line: 0 };
			const { ctx, picture } = this.making;
			// The first one at once: there is light from the start.
			const until = this.light.length ? Math.min(height, this.making.line + LINES_AT_ONCE) : height;
			while (this.making.line < until) this.lightLine(picture, this.making.line++, (this.light.length / PICTURES) * Math.PI * 2);
			if (until === height) {
				ctx.putImageData(picture, 0, 0);
				this.light.push(this.mix.createPattern(ctx.canvas, 'repeat'));
				this.making = null;
			}
		}
		// On to the next one when it is there.
		const next = (this.lit + 1) % PICTURES;
		if (!this.calm && now - this.litAt >= PICTURE_MS && next < this.light.length) {
			this.lit = next;
			this.litAt = now;
		}
		return this.light[this.lit];
	}

	private lightLine({ data }: ImageData, y: number, turn: number): void {
		const [width, height] = TILE;
		// Bent, or the lines would be straight.
		const bend = Math.sin((y / height) * Math.PI * 6 + turn) * 3.5;
		const cells = CELLS.map((cell) => [(cell.x + Math.cos(cell.turn + turn * cell.way) * 0.06) * width, (cell.y + Math.sin(cell.turn + turn * cell.way) * 0.08) * height]);
		for (let x = 0; x < width; x++) {
			const rise = Math.sin((x / width) * Math.PI * 8 - turn) * 2;
			let [near, next] = [Infinity, Infinity];
			for (const [cellX, cellY] of cells) {
				// The shortest way, also over the edge; twice as far up and down, as all in the room.
				const dx = Math.abs(x + bend - cellX) % width;
				const dy = Math.abs(y + rise - cellY) % height;
				const wide = Math.min(dx, width - dx);
				const high = Math.min(dy, height - dy) * 2;
				const far = wide * wide + high * high;
				if (far < near) [near, next] = [far, near];
				else if (far < next) next = far;
			}
			const edge = Math.sqrt(next) - Math.sqrt(near);
			const at = (y * width + x) * 4;
			data[at] = 214;
			data[at + 1] = 250;
			data[at + 2] = 252;
			data[at + 3] = edge < 1.5 ? 70 : edge < 4 ? 28 : edge < 7 ? 10 : 0;
		}
	}

	/** The part of a swimmer under water: faint, and wavering as the bottom does. */
	private below({ x, y, paint }: LidoBather, now: number): void {
		const { under, mix } = this;
		const [left, top] = [Math.round(x) - 48, Math.round(y)];
		under.setTransform(1, 0, 0, 1, 0, 0);
		under.clearRect(0, 0, 96, 64);
		under.imageSmoothingEnabled = false;
		under.translate(-left, -top);
		paint(under);
		mix.globalAlpha = 0.38;
		for (let line = 0; line < 40; line++) mix.drawImage(under.canvas, 0, line, 96, 1, left + (this.calm ? 0 : this.shift((top + line) * 2, now)), top + line, 96, 1);
		mix.globalAlpha = 1;
	}

	/** Sunlight that flashes up on the water here and there. */
	private glints(top: number, bottom: number, now: number): void {
		const { mix } = this;
		mix.fillStyle = '#fff';
		for (let index = 0; index < 26; index++) {
			const time = now / 1500 + chance(index + 200);
			const round = Math.floor(time);
			const part = (time - round) / 0.45;
			if (part >= 1) continue;
			const x = Math.floor(chance(round * 31 + index) * this.width);
			const y = Math.floor(top + chance(round * 17 + index + 400) * (bottom - top));
			mix.globalAlpha = Math.sin(part * Math.PI) * 0.9;
			mix.fillRect(x - 1, y, 3, 1);
			if (part > 0.3 && part < 0.7) mix.fillRect(x, y - 1, 1, 3);
		}
		mix.globalAlpha = 1;
	}

	/** A ring lying on the water, in pixels, with openings in it: water, not a hoop. */
	private ring(x: number, y: number, size: number, alpha: number, openings: number, turn: number): void {
		const { mix } = this;
		const steps = Math.max(24, Math.ceil(size * 7));
		let last = '';
		for (let step = 0; step < steps; step++) {
			const angle = (step / steps) * Math.PI * 2;
			const wave = Math.sin(angle * openings + turn) + Math.sin(angle * (openings + 2) - turn * 0.7) * 0.6;
			if (wave < -0.35) continue;
			const wide = size + wave * 0.5;
			const px = Math.round(x + Math.cos(angle) * wide);
			const py = Math.round(y + Math.sin(angle) * wide * 0.5);
			// Open in front of who is in the middle: not over their legs under water either.
			if (py >= y && py < y + 24 && Math.abs(px - x) < 9) continue;
			if (last === `${px},${py}`) continue;
			last = `${px},${py}`;
			mix.globalAlpha = alpha * Math.min(1, 0.45 + (wave + 0.35) * 0.6);
			mix.fillStyle = LIGHT;
			mix.fillRect(px, py, 1, 1);
			// The dark side of the wave.
			mix.globalAlpha *= 0.3;
			mix.fillStyle = '#065f6b';
			mix.fillRect(px, py + 1, 1, 1);
		}
		mix.globalAlpha = 1;
	}

	private ripple({ kind, x, y, at, life, a, b, strength }: LidoRipple, now: number): void {
		const part = (now - at) / life;
		if (part < 0 || part >= 1) return;
		if (kind === 'ring') {
			this.ring(x, y, a + (b - a) * (1 - (1 - part) ** 1.7), strength * (1 - part), 3 + (Math.round(at) % 3), at / 300 + part * 2);
			return;
		}
		// The trail behind a swimmer: two lines that part, and foam between them while it is new.
		const { mix } = this;
		const apart = 4 + part * 13;
		for (const side of [-1, 1]) {
			const px = Math.round(x - a * 7 - b * apart * side);
			const py = Math.round(y - b * 7 + a * apart * side * 0.5);
			mix.globalAlpha = strength * (1 - part);
			mix.fillStyle = LIGHT;
			mix.fillRect(px - 1, py, 3, 1);
			mix.globalAlpha *= 0.3;
			mix.fillStyle = '#065f6b';
			mix.fillRect(px - 1, py + 1, 3, 1);
		}
		if (part < 0.45) {
			mix.fillStyle = FOAM;
			for (let index = 0; index < 3; index++) {
				mix.globalAlpha = (0.45 - part) * 1.8;
				mix.fillRect(Math.round(x - a * 10 + (chance(at + index) - 0.5) * 9), Math.round(y - b * 10 + (chance(at + index + 7) - 0.5) * 4), 1, 1);
			}
		}
		mix.globalAlpha = 1;
	}
}

/** Which of the ten pictures of a small splash is due; null once it is over. */
export const lidoSplashPicture = (splash: LidoSplash, now: number): number | null => {
	const index = Math.floor(((now - splash.at) / SPLASH_MS) * 10) + (splash.small ? 6 : 0);
	return index >= 0 && index < 10 ? index : null;
};
