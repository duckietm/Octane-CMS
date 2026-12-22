import { SNOW, snowArena, snowDirection, snowHeight, snowToTile, snowWalk, type SnowArena, type SnowArenaName, type SnowGameView, type SnowPlayerView, type SnowTile } from './snowStorm';
import { SNOW_ALIASES, SNOW_SPRITES } from './snowStormArt';
import type { SnowThing } from './snowStormArenas';

/**
 * The drawing of SnowStorm: the arena with what stands on it, the players (their suit from the hotel's own SnowStorm
 * pictures, with the head of their avatar on it) and the snowballs. The canvas shows the part of the arena around
 * you. Between two answers of the server everybody walks on along their path, and the snowballs fly by themselves.
 */
const SHEET = '/assets/games/snowstorm/sw-sprites.png';

/** The arenas' backdrops, from the hotel's own pictures: how wide they are drawn, how high, and where tile (x, y) is on them. While one is not there (or does not come) the ground is drawn. */
const BACKDROPS: Record<SnowArenaName, { url: string; width: number; height: number; at: [x: number, y: number]; tile: SnowTile }> = {
	arctic: { url: 'https://images.habbo.com/c_images/DEV_tests/snst_bg_1_a_big.png', width: 2000, height: 1222, at: [1011, 647], tile: [26.5, 25] },
	dragon: { url: 'https://images.habbo.com/c_images/DEV_tests/snst_bg_2_big.png', width: 2000, height: 1222, at: [992, 626], tile: [25.5, 25.5] },
	fight: { url: 'https://images.habbo.com/c_images/DEV_tests/snst_bg_3_noscale.png', width: 1800, height: 1100, at: [899, 607], tile: [25.5, 25.5] }
};

export const SNOW_TEAM_COLOURS = ['#55b9ee', '#ef665f'] as const;

/** Each way one can face, as one of the five that are drawn, mirrored or not. */
const FACING: [cast: number, mirrored: boolean][] = [
	[0, false],
	[1, false],
	[2, false],
	[3, false],
	[2, true],
	[1, true],
	[0, true],
	[7, false]
];
/** Where the neck of the avatar is on the imager's picture of the head, for each way it faces. */
const NECK: Record<number, SnowTile> = { 0: [20, 45], 1: [24, 45], 2: [22, 44], 3: [21, 44], 7: [22, 47] };
/** The head of who falls: where the neck is and how far it is turned, for the first moment of a fall forward and back. */
const FALLING: Record<number, [x: number, y: number, degrees: number][]> = {
	0: [
		[1, -22, 0],
		[-5, -20, 0]
	],
	2: [
		[5, -21, 0],
		[-5, -20, 0]
	]
};

/** A block of ice on another is drawn this much higher. */
const LEVEL = 13;
/** Pixels up for one tile (3200 units) of height. */
const UP = 13;

/** The middle of a place (in tiles) on the drawing. */
const iso = (x: number, y: number): [number, number] => [(x - y) * 16, (x + y) * 8];

interface Track {
	x: number;
	y: number;
	moving: boolean;
	direction: number;
	view: SnowPlayerView;
}

interface Flake {
	x: number;
	y: number;
	vx: number;
	vy: number;
	until: number;
}

export class SnowStage {
	private readonly ctx: CanvasRenderingContext2D;
	private readonly sheet = new Image();
	private ready = false;
	private readonly pictures = new Map<string, { image: HTMLImageElement | null; retryAt: number }>();
	private readonly grounds = new Map<SnowArenaName, HTMLCanvasElement>();
	private readonly tracks = new Map<number, Track>();
	private readonly splashes: { x: number; y: number; at: number }[] = [];
	private flakes: Flake[] = [];
	private game: SnowGameView | null = null;
	private userId = 0;
	private last = 0;
	private readonly camera = { x: 0, y: 0, zoom: 1, set: false };
	/** The tile under the mouse, and the one last clicked. */
	hover: SnowTile | null = null;
	private mark: { tile: SnowTile; at: number; red: boolean } | null = null;

	constructor(
		private readonly canvas: HTMLCanvasElement,
		private readonly avatarImager: string
	) {
		this.ctx = canvas.getContext('2d')!;
		this.sheet.onload = () => (this.ready = true);
		this.sheet.src = SHEET;
	}

	// ---- the pictures

	/** A picture of another address, once it is there; asked for again later when it did not come (the imager draws only so many a minute). */
	private picture(url: string, retryMs = 8000): HTMLImageElement | null {
		const known = this.pictures.get(url);
		if (known && (known.image || performance.now() < known.retryAt)) return known.image;
		const entry = { image: null as HTMLImageElement | null, retryAt: Infinity };
		this.pictures.set(url, entry);
		const image = new Image();
		image.onload = () => (entry.image = image);
		image.onerror = () => (entry.retryAt = performance.now() + retryMs);
		image.src = url;
		return null;
	}

	private sprite(name: string, x: number, y: number, { scale = 1, mirrored = false, alpha = 1 } = {}): void {
		const sprite = SNOW_SPRITES[name];
		if (!sprite) return;
		const [sx, sy, width, height, footX, footY] = sprite;
		const { ctx } = this;
		ctx.save();
		ctx.globalAlpha *= alpha;
		ctx.translate(x, y);
		if (mirrored) ctx.scale(-1, 1);
		ctx.drawImage(this.sheet, sx, sy, width, height, -footX * scale, -footY * scale, width * scale, height * scale);
		ctx.restore();
	}

	/** The ground of an arena, for as long as its backdrop is not there. */
	private ground(arena: SnowArena): HTMLCanvasElement {
		let ground = this.grounds.get(arena.name);
		if (!ground) {
			ground = document.createElement('canvas');
			ground.width = arena.size * 32;
			ground.height = arena.size * 16;
			const ctx = ground.getContext('2d')!;
			for (let y = 0; y < arena.size; y++) {
				for (let x = 0; x < arena.size; x++) {
					if (!arena.floor[y * arena.size + x]) continue;
					const [sx, sy] = iso(x, y);
					ctx.fillStyle = (x * 7 + y * 13) % 5 ? '#e9f4fb' : '#dfeefa';
					ctx.beginPath();
					ctx.moveTo(sx + ground.width / 2, sy);
					ctx.lineTo(sx + ground.width / 2 + 16.5, sy + 8);
					ctx.lineTo(sx + ground.width / 2, sy + 16.5);
					ctx.lineTo(sx + ground.width / 2 - 16.5, sy + 8);
					ctx.fill();
				}
			}
			this.grounds.set(arena.name, ground);
		}
		return ground;
	}

	// ---- what the server says

	accept(game: SnowGameView | null, userId: number): void {
		if (game?.id !== this.game?.id || (game?.state === 'countdown' && this.game?.state !== 'countdown')) {
			this.tracks.clear();
			this.splashes.length = 0;
			this.flakes = [];
			this.camera.set = false;
		}
		this.game = game;
		this.userId = userId;
	}

	/** A splash of snow where something was hit, and snow that falls out of a tree. */
	burst(x: number, y: number, z: number, large = false): void {
		const [sx, sy] = iso(x / SNOW.tile, y / SNOW.tile);
		const at = performance.now();
		this.splashes.push({ x: sx, y: sy - (z / SNOW.tile) * UP, at });
		for (let count = 0; count < (large ? 16 : 7); count++) this.flakes.push({ x: sx, y: sy - (z / SNOW.tile) * UP - (large ? 22 : 0), vx: (Math.random() - 0.5) * 70, vy: -20 - Math.random() * 50, until: at + 350 + Math.random() * 350 });
	}

	/** Shows where a click went: to walk to, or (red) to throw at. */
	point(tile: SnowTile, red: boolean): void {
		this.mark = { tile, at: performance.now(), red };
	}

	// ---- from the screen to the arena

	/** The place (in tiles, parts of one too) under a point of the page. */
	placeAt(clientX: number, clientY: number): SnowTile {
		const box = this.canvas.getBoundingClientRect();
		const x = (clientX - box.left - box.width / 2) / this.camera.zoom + this.camera.x;
		const y = (clientY - box.top - box.height / 2) / this.camera.zoom + this.camera.y;
		return [x / 32 + y / 16, y / 16 - x / 32];
	}

	/** The opponent under a point of the page; `room` more pixels around them for a finger. */
	opponentAt(clientX: number, clientY: number, room = 0): SnowPlayerView | null {
		const team = this.game?.players.find((player) => player.id === this.userId)?.team;
		const box = this.canvas.getBoundingClientRect();
		const x = (clientX - box.left - box.width / 2) / this.camera.zoom + this.camera.x;
		const y = (clientY - box.top - box.height / 2) / this.camera.zoom + this.camera.y;
		const more = room / this.camera.zoom;
		let found: SnowPlayerView | null = null;
		let nearest = Infinity;
		for (const track of this.tracks.values()) {
			if (track.view.team === team) continue;
			const [sx, sy] = iso(track.x, track.y);
			if (Math.abs(sx - x) > 12 + more || y < sy - 44 - more || y > sy + 5 + more) continue;
			const far = Math.hypot(sx - x, sy - 20 - y);
			if (far < nearest) {
				nearest = far;
				found = track.view;
			}
		}
		return found;
	}

	// ---- the drawing

	/** Draws the arena as it is at `now`, the server's clock. */
	draw(now: number): void {
		const { ctx, canvas, game } = this;
		const wide = canvas.clientWidth;
		const high = canvas.clientHeight;
		if (!wide || !high) return;
		const sharp = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
		if (canvas.width !== Math.round(wide * sharp) || canvas.height !== Math.round(high * sharp)) {
			canvas.width = Math.round(wide * sharp);
			canvas.height = Math.round(high * sharp);
		}
		const time = performance.now();
		const passed = Math.min(200, time - this.last);
		this.last = time;
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.fillStyle = '#a9d3ee';
		ctx.fillRect(0, 0, canvas.width, canvas.height);
		if (!game || !this.ready) return;

		const arena = snowArena(game.rules.arena);
		this.follow(game, now, passed);
		this.aim(game, wide, high, sharp, passed);

		const { camera } = this;
		ctx.setTransform(camera.zoom * sharp, 0, 0, camera.zoom * sharp, Math.round(canvas.width / 2 - camera.x * camera.zoom * sharp), Math.round(canvas.height / 2 - camera.y * camera.zoom * sharp));

		const back = BACKDROPS[arena.name];
		const backdrop = this.picture(back.url, 60_000);
		ctx.imageSmoothingEnabled = true;
		if (backdrop) {
			const [x, y] = iso(...back.tile);
			ctx.drawImage(backdrop, x - back.at[0], y - back.at[1], back.width, back.height);
		} else ctx.drawImage(this.ground(arena), -arena.size * 16, -8);

		if (this.hover && game.state === 'playing') this.diamond(this.hover, 'rgb(120 195 235 / 0.45)', '#4b9ac1');
		if (this.mark) {
			const age = time - this.mark.at;
			if (age < 450) {
				ctx.globalAlpha = 1 - age / 450;
				this.diamond(this.mark.tile, 'rgb(255 255 255 / 0.5)', this.mark.red ? '#e0433a' : '#2f86b8', 1 - age / 900);
				ctx.globalAlpha = 1;
			} else this.mark = null;
		}

		// What is nearer is drawn later.
		const parts: { depth: number; paint: () => void }[] = [];
		const smooth = Number.isInteger(camera.zoom * sharp * 0.5) ? false : camera.zoom * sharp < 2;
		arena.things.forEach((thing) => {
			const index = thing[0] === 'tree' ? arena.trees.indexOf(thing) : thing[0] === 'machine' ? arena.machines.indexOf(thing) : arena.piles.indexOf(thing);
			parts.push({ depth: thing[1] + thing[2], paint: () => this.thing(thing, thing[0] === 'tree' ? (game.trees[index] ?? 0) : thing[0] === 'machine' ? (game.machines[index] ?? 0) : (game.piles[index] ?? SNOW.pileBalls)) });
		});
		for (const track of this.tracks.values()) parts.push({ depth: track.x + track.y + 0.01, paint: () => this.player(track, now) });
		for (const ball of game.balls) {
			const steps = (now - ball.at) / SNOW.stepMs;
			if (steps < 0) continue;
			const height = snowHeight(ball, steps);
			if (height < -400) continue;
			const [x, y] = [(ball.x + ball.vx * steps) / SNOW.tile, (ball.y + ball.vy * steps) / SNOW.tile];
			parts.push({
				depth: x + y + 0.02,
				paint: () => {
					const [sx, sy] = iso(x, y);
					this.sprite('ballshadow', sx, sy, { alpha: 0.7 });
					this.sprite('ball', sx, sy - (Math.max(0, height) / SNOW.tile) * UP - 2);
				}
			});
		}
		ctx.imageSmoothingEnabled = smooth;
		for (const part of parts.sort((one, other) => one.depth - other.depth)) part.paint();

		for (let index = this.splashes.length - 1; index >= 0; index--) {
			const splash = this.splashes[index];
			const frame = Math.floor((time - splash.at) / 110);
			if (frame > 2) this.splashes.splice(index, 1);
			else this.sprite(`splash${frame + 1}`, splash.x, splash.y);
		}
		this.flakes = this.flakes.filter((flake) => flake.until > time);
		ctx.fillStyle = '#fff';
		for (const flake of this.flakes) {
			flake.vy += passed * 0.22;
			flake.x += (flake.vx * passed) / 1000;
			flake.y += (flake.vy * passed) / 1000;
			ctx.fillRect(flake.x, flake.y, 1.5, 1.5);
		}
		for (const track of this.tracks.values()) this.name(track);
		this.arrows(wide, high, sharp);
	}

	/** Who is out of sight: an arrow in the colour of their team at the edge, that way. */
	private arrows(wide: number, high: number, sharp: number): void {
		const { ctx, camera } = this;
		ctx.setTransform(sharp, 0, 0, sharp, (wide / 2) * sharp, (high / 2) * sharp);
		for (const { x, y, view } of this.tracks.values()) {
			const [sx, sy] = iso(x, y);
			const dx = (sx - camera.x) * camera.zoom;
			const dy = (sy - 18 - camera.y) * camera.zoom;
			const past = Math.max(Math.abs(dx) / (wide / 2 - 16), Math.abs(dy) / (high / 2 - 16));
			if (past < 1.06) continue;
			ctx.save();
			ctx.translate(dx / past, dy / past);
			ctx.rotate(Math.atan2(dy, dx));
			ctx.beginPath();
			ctx.moveTo(11, 0);
			ctx.lineTo(-7, -9);
			ctx.lineTo(-3, 0);
			ctx.lineTo(-7, 9);
			ctx.closePath();
			ctx.fillStyle = SNOW_TEAM_COLOURS[view.team];
			ctx.fill();
			ctx.strokeStyle = '#fff';
			ctx.lineWidth = 2;
			ctx.lineJoin = 'round';
			ctx.stroke();
			ctx.restore();
		}
	}

	/** Where everybody is by now: from where the server had them, on along their path. */
	private follow(game: SnowGameView, now: number, passed: number): void {
		for (const id of this.tracks.keys()) if (!game.players.some((player) => player.id === id)) this.tracks.delete(id);
		if (game.state === 'waiting') return this.tracks.clear();
		for (const player of game.players) {
			const place = { x: player.x, y: player.y };
			const path = player.path.map((tile): SnowTile => [...tile]);
			const steps = Math.min(40, Math.max(0, (now - game.tick) / SNOW.stepMs));
			if (game.state === 'playing' && player.doing !== 'stunned' && player.doing !== 'making') snowWalk(place, path, steps);
			const x = place.x / SNOW.tile;
			const y = place.y / SNOW.tile;
			let track = this.tracks.get(player.id);
			if (!track || Math.hypot(track.x - x, track.y - y) > 3) this.tracks.set(player.id, (track = { x, y, moving: false, direction: player.direction, view: player }));
			const pull = 1 - Math.exp(-passed / 70);
			track.x += (x - track.x) * pull;
			track.y += (y - track.y) * pull;
			track.moving = path.length > 0 || Math.hypot(x - track.x, y - track.y) > 0.08;
			track.direction = path.length ? snowDirection(path[0][0] - x, path[0][1] - y, player.direction) : player.direction;
			track.view = player;
		}
	}

	/** The camera stays on you, within the backdrop; without you it shows the middle. */
	private aim(game: SnowGameView, wide: number, high: number, sharp: number, passed: number): void {
		const { camera } = this;
		const back = BACKDROPS[game.rules.arena];
		const [atX, atY] = iso(...back.tile);
		const [left, top] = [atX - back.at[0], atY - back.at[1]];
		// Whole pixels of the screen for each of the pictures' where that can be, never past the edges of the backdrop.
		const wanted = Math.min(2, Math.max(1, wide / 560, high / 420));
		camera.zoom = Math.max(Math.round(wanted * sharp) / sharp, wide / back.width, high / back.height);
		const you = this.tracks.get(this.userId);
		const [toX, toY] = you ? iso(you.x, you.y) : [atX, atY];
		const half = [wide / camera.zoom / 2, high / camera.zoom / 2];
		const inside = (value: number, from: number, to: number) => Math.min(Math.max(value, from), to);
		const x = inside(toX, left + half[0], left + back.width - half[0]);
		const y = inside(toY - 15, top + half[1], top + back.height - half[1]);
		const pull = camera.set ? 1 - Math.exp(-passed / 120) : 1;
		camera.x += (x - camera.x) * pull;
		camera.y += (y - camera.y) * pull;
		camera.set = true;
	}

	private diamond([x, y]: SnowTile, fill: string, stroke: string, size = 1): void {
		const { ctx } = this;
		const [sx, sy] = iso(x, y);
		ctx.beginPath();
		ctx.moveTo(sx, sy - 8 * size);
		ctx.lineTo(sx + 16 * size, sy);
		ctx.lineTo(sx, sy + 8 * size);
		ctx.lineTo(sx - 16 * size, sy);
		ctx.closePath();
		ctx.fillStyle = fill;
		ctx.fill();
		ctx.strokeStyle = stroke;
		ctx.lineWidth = 1;
		ctx.stroke();
	}

	/** state: how often a tree was hit, how many snowballs a machine or pile has. */
	private thing([what, x, y, direction, high]: SnowThing, state: number): void {
		const [sx, sy] = iso(x, y);
		if (what === 'tree') {
			const scale = 0.5;
			this.sprite('tree1_sd_0_0', sx, sy, { scale, alpha: 0.25 });
			this.sprite('tree1_a_0_0', sx, sy, { scale });
			this.sprite(`tree1_b_0_${Math.min(2, state)}`, sx, sy, { scale });
			// Shot bare: no snowball stops at it any more.
			if (state >= SNOW.treeHits) this.sprite('tree1_b_0_7', sx, sy, { scale });
		} else if (what === 'machine') {
			this.sprite('machine_sd', sx, sy, { alpha: 0.18 });
			this.sprite(`machine_a_0_${Math.min(5, state)}`, sx, sy);
			this.sprite(`machine_b_0_${state ? 1 : 0}`, sx, sy);
		} else if (what === 'ballpile') {
			// The fuller, the more of its snowballs lie there.
			if (!state) return;
			for (const [name, dx, dy] of [
				['ballpile_a_0_8', 0, 0],
				...(state > 4 ? [['ballpile_a_0_8', -5, -3]] : []),
				...(state > 7 ? [['ballpile_a_0_8', 5, -3]] : []),
				...(state > 10 ? [['ballpile_a_0_8', 0, -7]] : [])
			] as [string, number, number][]) this.sprite(name, sx + dx, sy + dy, { scale: 0.75 });
		} else if (what === 'fence') {
			const mirrored = direction % 4 === 2;
			this.sprite('fence_a_0_0', sx, sy, { mirrored });
			this.sprite('fence_b_0_0', sx, sy, { mirrored });
		} else {
			const scale = 0.5;
			const way = direction - (direction % 2);
			if (what === 'block') {
				this.sprite('block1_sd_0_0', sx, sy, { scale, alpha: 0.25 });
				this.sprite(`block1_a_${way}_0`, sx, sy, { scale });
				this.sprite(`block1_b_${way}_0`, sx, sy, { scale });
				for (let level = 1; level < high; level++) this.sprite(`block1_a_${way}_0`, sx, sy - level * LEVEL, { scale });
			} else for (let level = 0; level < high; level++) this.sprite(`iceblock_a_${way % 4}_0`, sx, sy - level * LEVEL, { scale });
		}
	}

	/** A head of the imager (twice as large as the suits) with its neck at (x, y). */
	private head(look: string, direction: number, x: number, y: number, degrees = 0): void {
		const [cast, mirrored] = FACING[direction];
		const image = look ? this.picture(`${this.avatarImager}${look}&headonly=1&direction=${cast}&head_direction=${cast}&size=n`) : null;
		if (!image) return;
		const { ctx } = this;
		// Some hats make the picture larger: it grows up and to both sides.
		const [neckX, neckY] = NECK[cast];
		ctx.save();
		ctx.translate(x, y);
		if (mirrored) ctx.scale(-1, 1);
		if (degrees) ctx.rotate((degrees * Math.PI) / 180);
		ctx.drawImage(image, -(neckX + (image.naturalWidth - 54) / 2) / 2, -(neckY + image.naturalHeight - 62) / 2, image.naturalWidth / 2, image.naturalHeight / 2);
		ctx.restore();
	}

	private player({ x, y, moving, direction, view }: Track, now: number): void {
		const { ctx } = this;
		const [sx, sy] = iso(x, y);
		const thrown = now - view.thrownAt;
		let action = 'std';
		let frame = 0;
		if (view.doing === 'stunned') {
			action = 'swdie';
			frame = (view.until - now > SNOW.stunSteps * SNOW.stepMs - 200 ? 0 : 1) + (view.back ? 2 : 0);
		} else if (view.doing === 'making') action = 'swpick';
		else if (view.thrownAt && thrown < 400) {
			action = 'swthrow';
			frame = thrown < 120 ? 0 : 1;
		} else if (moving) {
			action = 'swrun';
			frame = 3 - (Math.floor(now / 100) % 4);
		}

		ctx.save();
		ctx.fillStyle = SNOW_TEAM_COLOURS[view.team];
		ctx.globalAlpha = 0.55;
		ctx.beginPath();
		ctx.ellipse(sx, sy, 11, 5.5, 0, 0, Math.PI * 2);
		ctx.fill();
		if (view.id === this.userId) {
			ctx.globalAlpha = 1;
			ctx.strokeStyle = '#fff';
			ctx.lineWidth = 1.2;
			ctx.stroke();
		}
		ctx.restore();

		let cast = direction;
		let mirrored = false;
		if (direction >= 4 && direction <= 6) {
			cast = 6 - direction;
			mirrored = true;
		}
		let name = `${view.team}_${action}_${cast}_${frame}`;
		if (!SNOW_SPRITES[name] && SNOW_ALIASES[name]) {
			const [other, flip] = SNOW_ALIASES[name];
			name = other;
			mirrored = mirrored !== flip;
		}

		ctx.save();
		if (view.doing === 'safe') ctx.globalAlpha = 0.6 + 0.3 * Math.sin(now / 60);
		if (action === 'swdie') {
			ctx.translate(sx, sy);
			if (mirrored) ctx.scale(-1, 1);
			this.sprite(name, 0, 0);
			// Lying down, the suit's own picture has the head, full of snow.
			const side = Number(name.split('_')[2]) === 0 ? 0 : 2;
			if (frame % 2 === 0) this.head(view.look, side, ...FALLING[side][view.back ? 1 : 0]);
		} else {
			this.sprite(name, sx, sy, { mirrored });
			this.head(view.look, direction, sx, sy - 20 + (action === 'swpick' ? 1.5 : 0));
		}
		ctx.restore();

		// Making a snowball: how far it is.
		if (view.doing === 'making') {
			const done = Math.min(1, Math.max(0, 1 - (view.until - now) / (SNOW.makeSteps * SNOW.stepMs)));
			ctx.fillStyle = 'rgb(20 70 100 / 0.7)';
			ctx.fillRect(sx - 11, sy - 50, 22, 4);
			ctx.fillStyle = '#fff';
			ctx.fillRect(sx - 10, sy - 49, 20 * done, 2);
		}
	}

	private name({ x, y, view }: Track): void {
		const { ctx } = this;
		const [sx, sy] = iso(x, y);
		const you = view.id === this.userId;
		const top = sy - (view.doing === 'stunned' ? 22 : view.doing === 'making' ? 53 : 47);
		ctx.font = 'bold 7px Verdana, sans-serif';
		ctx.textAlign = 'center';
		ctx.lineJoin = 'round';
		ctx.lineWidth = 2.5;
		ctx.strokeStyle = view.team === 0 ? 'rgb(16 74 112 / 0.9)' : 'rgb(130 28 24 / 0.9)';
		ctx.strokeText(view.name, sx, top);
		ctx.fillStyle = you ? '#ffe45c' : '#fff';
		ctx.fillText(view.name, sx, top);
		// How much they can still take.
		if (view.doing === 'stunned' || view.health >= SNOW.health) return;
		ctx.fillStyle = 'rgb(20 50 70 / 0.8)';
		ctx.fillRect(sx - 11, top + 1.5, 22, 3);
		ctx.fillStyle = view.health > 2 ? '#8ef000' : '#ff5b3a';
		ctx.fillRect(sx - 10.5, top + 2, (21 * view.health) / SNOW.health, 2);
	}

	/** Where somebody is on the arena, by tile (for the arrow keys). */
	tileOf(id: number): SnowTile | null {
		const track = this.tracks.get(id);
		return track ? [snowToTile(track.x * SNOW.tile), snowToTile(track.y * SNOW.tile)] : null;
	}
}
