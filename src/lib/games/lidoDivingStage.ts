import { LIDO, LIDO_DRY, LIDO_BOOTHS, LIDO_CROWD, LIDO_JURY, LIDO_SEATS, lidoHeight, lidoPoint, lidoTileAt, lidoTrickOf, lidoWade, lidoWhere, LIDO_WATER_DEEP, pressLidoDive, stepLidoDive, type LidoArea, type LidoBest, type LidoCut, type LidoDive, type LidoPlayerView, type LidoResult, type LidoTile, type LidoView } from './lidoDiving';
import { LIDO_ALIASES, LIDO_PICTURES, LIDO_SPLASH_MIDDLE, LIDO_SPRITES } from './lidoDivingArt';
import { CHEER_HEIGHT, CHEER_WIDTH, cheerPixels } from './lidoDivingCheers';
import { LIDO_ROOMS } from './lidoDivingRooms';
import { LidoWater, lidoSplashPicture, type LidoBather } from './lidoDivingWater';

/**
 * The drawing of Lido Diving: the two rooms, the tower, the swimmers (their body in the hotel's own swimming
 * pictures, with the head of their avatar on it) and the big screen that shows the dive going on. Everything is
 * drawn at the size of the artwork, 722 pixels wide; the canvas makes it as large as the page has room for.
 */

const SHEET = '/assets/games/lidodiving/lido-sprites.png';
const WIDTH = 722;
const HEIGHT = 493;
const TOWER_HEIGHT = 558;
const SKIN = '#f0c79c';
/** The pictures of the big splash, and when the diver shows up in it. */
const BIG_SPLASH_MS = 75;
const DIVER_UP_MS = 4 * BIG_SPLASH_MS;

/** Which picture of the sheet a sign with these points is (below 4 there is none: a thumb down). */
const SIGNS: Record<number, string> = { 4: 'sign1', 5: 'sign2', 6: 'sign3', 7: 'sign4', 8: 'sign5', 9: 'sign6', 10: 'sign7' };
const POOR_SIGN = 'sign10';

/** The head on the body: where the neck of the avatar is on its picture, for each way it faces. */
const NECK: Record<number, [x: number, y: number]> = { 0: [20, 45], 1: [24, 45], 2: [22, 44], 3: [21, 44], 7: [22, 47] };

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

/** The tile behind somebody, for each way they face. */
const BEHIND: LidoTile[] = [
	[0, 1],
	[-1, 1],
	[-1, 0],
	[-1, -1],
	[0, -1],
	[1, -1],
	[1, 0],
	[1, 1]
];

/** How many pictures each trick has, the right way up and upside down. */
const FRAMES: Record<string, [up: number, down: number]> = { a: [5, 8], d: [7, 6], s: [4, 4] };

export interface LidoSwimmer {
	look: string;
	suit: string;
	cut: LidoCut;
}

export type LidoScene = LidoArea | 'tower';

/** The glass of the big screen on the picture of the room. */
const SCREEN = { left: 607, top: 22, width: 108, height: 102 };
/** The strip under the picture of a dive, with who dives. */
const STRIP = 13;

/** How long the big screen keeps the points of a dive before it shows the dive again. */
const REPLAY_AT = 5200;
/** A dive seen, to show again: how it was at each moment, and when that is shown (`at`, from the start): slower at the jump and at the end. */
interface Replay {
	id: number;
	player: LidoPlayerView;
	/** When it went into the water. */
	landed: number;
	frames: { at: number; seen: number; dive: LidoDive }[];
	ms: number;
}
/** The splash at the end of it, slowed down too. */
const REPLAY_SPLASH_MS = 1400;

export class LidoStage {
	private readonly ctx: CanvasRenderingContext2D;
	private readonly sheet = new Image();
	private ready = false;
	private readonly tinted = new Map<string, HTMLCanvasElement>();
	private readonly pictures = new Map<string, { image: HTMLImageElement | null; retryAt: number }>();
	private readonly skins = new Map<string, string>();
	private readonly water = new LidoWater(WIDTH, HEIGHT);
	/** Who is in the water of the room that is drawn. */
	private bathers: LidoBather[] = [];
	private scene: LidoScene | null = null;
	private readonly camera = { x: 0, y: 0, scale: 1 };
	/** The camera on the diver, whose picture is on the big screen: the middle of what it sees, and how close. */
	private readonly tv = { id: 0, tower: true, x: 0, y: 0, zoom: 1 };
	private taped: { seen: number; dive: LidoDive }[] = [];
	private replay: Replay | null = null;
	/** The words on the big screen, in the language of the page. */
	words = { record: '', replay: '' };
	/** The tile under the mouse. */
	hover: LidoTile | null = null;

	constructor(
		private readonly canvas: HTMLCanvasElement,
		private readonly avatarImager: string
	) {
		this.ctx = canvas.getContext('2d')!;
		this.sheet.onload = () => (this.ready = true);
		this.sheet.src = SHEET;
	}

	// ---- the avatars

	/** A picture of the imager, once it is there; asked for again later when it did not come (the imager draws only so many a minute). */
	private avatar(query: string): HTMLImageElement | null {
		const known = this.pictures.get(query);
		if (known && (known.image || performance.now() < known.retryAt)) return known.image;
		const entry = { image: null as HTMLImageElement | null, retryAt: Infinity };
		this.pictures.set(query, entry);
		const image = new Image();
		image.onload = () => (entry.image = image);
		image.onerror = () => (entry.retryAt = performance.now() + 8000);
		image.src = `${this.avatarImager}${query}`;
		return null;
	}

	private head(look: string, cast: number): HTMLImageElement | null {
		return look ? this.avatar(`${look}&headonly=1&direction=${cast}&head_direction=${cast}&size=n`) : null;
	}

	/** The colour of a player's skin: the most seen colour of their bare head (the last one of a look counts, as in the hotel). */
	private skin(look: string): string {
		const bare = look.split('.').findLast((part) => part.startsWith('hd-')) ?? '';
		const known = this.skins.get(bare);
		if (known) return known;
		const image = bare ? this.head(bare, 2) : null;
		if (!image) return SKIN;
		let found = SKIN;
		try {
			const sheet = document.createElement('canvas');
			sheet.width = image.naturalWidth;
			sheet.height = image.naturalHeight;
			const ctx = sheet.getContext('2d', { willReadFrequently: true })!;
			ctx.drawImage(image, 0, 0);
			const { data } = ctx.getImageData(0, 0, sheet.width, sheet.height);
			const seen = new Map<string, number>();
			for (let index = 0; index < data.length; index += 4) {
				if (data[index + 3] < 200 || data[index] + data[index + 1] + data[index + 2] < 90) continue;
				const colour = `rgb(${data[index]} ${data[index + 1]} ${data[index + 2]})`;
				seen.set(colour, (seen.get(colour) ?? 0) + 1);
			}
			found = [...seen].sort((one, other) => other[1] - one[1])[0]?.[0] ?? SKIN;
		} catch {
			// An imager of another site: its pictures can be shown, not read.
		}
		this.skins.set(bare, found);
		return found;
	}

	// ---- the pictures of the sheet

	private tint(name: string, colour: string): HTMLCanvasElement {
		const key = `${name} ${colour}`;
		let canvas = this.tinted.get(key);
		if (!canvas) {
			if (this.tinted.size > 6000) this.tinted.clear();
			const [x, y, width, height] = LIDO_SPRITES[name];
			canvas = document.createElement('canvas');
			canvas.width = width;
			canvas.height = height;
			const ctx = canvas.getContext('2d')!;
			ctx.drawImage(this.sheet, x, y, width, height, 0, 0, width, height);
			ctx.globalCompositeOperation = 'multiply';
			ctx.fillStyle = colour;
			ctx.fillRect(0, 0, width, height);
			ctx.globalCompositeOperation = 'destination-in';
			ctx.drawImage(this.sheet, x, y, width, height, 0, 0, width, height);
			this.tinted.set(key, canvas);
		}
		return canvas;
	}

	private sprite(ctx: CanvasRenderingContext2D, name: string, x: number, y: number, { alpha = 1, mirrored = false, colour = '' } = {}): void {
		if (!LIDO_SPRITES[name] && LIDO_ALIASES[name]) {
			const [other, flip] = LIDO_ALIASES[name];
			name = other;
			mirrored = mirrored !== flip;
		}
		const sprite = LIDO_SPRITES[name];
		if (!sprite) return;
		const [sx, sy, width, height, regX, regY] = sprite;
		const tinted = colour ? this.tint(name, colour) : null;
		ctx.save();
		if (alpha < 1) ctx.globalAlpha *= alpha;
		ctx.translate(Math.round(x), Math.round(y));
		if (mirrored) ctx.scale(-1, 1);
		if (tinted) ctx.drawImage(tinted, -regX, -regY);
		else ctx.drawImage(this.sheet, sx, sy, width, height, -regX, -regY, width, height);
		ctx.restore();
	}

	// ---- the swimmers

	/** A swimmer with the feet at (x, y); `hands` is one of the two pictures of both hands up in the air (of one, with `one`), null for not. */
	pose(ctx: CanvasRenderingContext2D, swimmer: LidoSwimmer, x: number, y: number, action = 'std', frame = 0, up = true, direction = 2, hands: 0 | 1 | null = null, one = false): void {
		if (!this.ready) return;
		const [cast, mirrored] = FACING[direction];
		// In the middle of a flip the head is round before the body is.
		const [headCast, headMirrored] = FACING[action === 'jus' && frame === 2 ? 6 : direction];
		const colour = this.skin(swimmer.look);
		const model = (part: string) => (part === 'ch' && swimmer.cut === 'trunks' ? 's02' : 's01');
		const nameOf = (part: string) => [`sh_${action}_${part}_${model(part)}_${cast}_${frame}`, `sh_${action}_${part}_${model(part)}_${cast}_0`, `sh_std_${part}_${model(part)}_${cast}_0`].find((name) => LIDO_SPRITES[name]);

		ctx.save();
		ctx.translate(Math.round(x) - 26, Math.round(y) + (up ? -56 : 56));
		if (!up) ctx.scale(1, -1);
		const turned = (flip: boolean, paint: () => void) => {
			ctx.save();
			if (flip) {
				ctx.translate(52, 0);
				ctx.scale(-1, 1);
			}
			paint();
			ctx.restore();
		};
		const part = (name: string) => {
			const found = nameOf(name);
			if (found) turned(mirrored, () => this.sprite(ctx, found, 10, 52, { colour: name === 'ch' ? swimmer.suit : colour }));
		};
		// Only one raised arm is drawn: the other is the same one, mirrored, at the other shoulder.
		const raised = (at: number, flip: boolean) => turned(mirrored, () => this.sprite(ctx, `sh_wav_lh_s01_${cast}_${hands}`, at, 52, { colour, mirrored: flip }));
		part('bd');
		if (hands !== null) raised(10, false);
		else part('lh');
		const head = this.head(swimmer.look, headCast);
		const standing = LIDO_SPRITES[`sh_std_bd_s01_${headCast}_0`];
		if (head && standing) {
			// The avatar's pictures are twice the size of these swimmers. Some hats make them larger: they grow up and to both sides.
			const [neckX, neckY] = NECK[headCast];
			const left = 10 - standing[4] + (5 - neckX - (head.naturalWidth - 54) / 2) / 2;
			const top = 52 - standing[5] + (7 - neckY - (head.naturalHeight - 62)) / 2;
			turned(headMirrored, () => ctx.drawImage(head, left, top, head.naturalWidth / 2, head.naturalHeight / 2));
		}
		part('ch');
		if (hands !== null && !one) raised(42, true);
		else part('rh');
		ctx.restore();
	}

	/** A player in their own clothes, with the feet at (x, y). */
	private clothed(ctx: CanvasRenderingContext2D, look: string, x: number, y: number, direction: number, frame: number | null, sits = false, hand: 0 | 1 | null = null, ready = false): void {
		const [cast, mirrored] = FACING[direction];
		const query = (extra: string) => `${look}&direction=${cast}&head_direction=${cast}&size=n${extra}`;
		const still = sits ? '&action=sit' : '';
		const wave = (up: 0 | 1) => query(`&action=${sits ? 'sit,' : ''}wav&frame=${up}`);
		// Your own wave is fetched before you do: it takes the imager a moment.
		if (ready && frame === null) for (const up of [0, 1] as const) this.avatar(wave(up));
		const image = (frame !== null ? this.avatar(query(`&action=wlk&frame=${frame}`)) : hand !== null ? this.avatar(wave(hand)) : null) ?? this.avatar(query(still));
		if (!image) return;
		ctx.save();
		ctx.translate(Math.round(x), Math.round(y));
		if (mirrored) ctx.scale(-1, 1);
		ctx.drawImage(image, -image.naturalWidth / 4, 4 - image.naturalHeight / 2, image.naturalWidth / 2, image.naturalHeight / 2);
		ctx.restore();
	}

	private name(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, you: boolean): void {
		ctx.font = 'bold 8px Verdana, sans-serif';
		ctx.textAlign = 'center';
		ctx.lineJoin = 'round';
		ctx.lineWidth = 2.5;
		ctx.strokeStyle = 'rgb(18 50 66 / 0.85)';
		ctx.strokeText(text, x, y);
		ctx.fillStyle = you ? '#ffe45c' : '#fff';
		ctx.fillText(text, x, y);
	}

	/** The hand of who waves, up and down. */
	private waving(player: LidoPlayerView, now: number): 0 | 1 | null {
		return player.cheer?.kind === 'wave' && now - player.cheer.at < LIDO.cheerMs ? ((Math.floor(now / 180) % 2) as 0 | 1) : null;
	}

	/** The cheer of a player in a balloon over their head. */
	private balloon(ctx: CanvasRenderingContext2D, player: LidoPlayerView, now: number): void {
		const gone = player.cheer ? now - player.cheer.at : Infinity;
		if (!player.cheer || gone >= LIDO.cheerMs) return;
		const at = lidoWhere(player, now);
		const [x, y] = lidoPoint(player.area, at.x, at.y, at.z);
		const [width, height] = [CHEER_WIDTH + 8, CHEER_HEIGHT + 7];
		ctx.save();
		ctx.globalAlpha = Math.min(1, Math.max(0, gone) / 120, (LIDO.cheerMs - gone) / 300);
		// It pops up, and its picture jumps for a moment.
		ctx.translate(Math.round(x), Math.round(y - (at.sits ? 58 : 64) + Math.max(0, 6 - gone / 25)));
		ctx.fillStyle = '#1b2a33';
		ctx.beginPath();
		ctx.roundRect(-width / 2 - 1, -height - 1, width + 2, height + 2, 5);
		ctx.fill();
		ctx.fillRect(-3, 0, 7, 2);
		ctx.fillRect(-1, 2, 3, 2);
		ctx.fillStyle = '#fff';
		ctx.beginPath();
		ctx.roundRect(-width / 2, -height, width, height, 4);
		ctx.fill();
		ctx.fillRect(-2, -1, 5, 2);
		ctx.fillRect(0, 1, 1, 2);
		const hop = gone < 1600 && Math.floor(gone / 160) % 2 ? 1 : 0;
		for (const run of cheerPixels(player.cheer.kind)) {
			ctx.fillStyle = run.colour;
			ctx.fillRect(run.x - CHEER_WIDTH / 2, run.y - height + 3 + hop, run.width, 1);
		}
		ctx.restore();
	}

	/** All of a player in the water, also what is under it. Who stays in one place goes up and down a little. */
	private swim(ctx: CanvasRenderingContext2D, player: LidoPlayerView, now: number): void {
		const at = lidoWhere(player, now);
		const [x, y] = lidoPoint(player.area, at.x, at.y, at.z);
		// Upright while going in or coming out, and off the side: lying down, the legs would be on the edge.
		const [backX, backY] = BEHIND[at.direction];
		const free = (lidoHeight(player.area, Math.round(at.x) + backX, Math.round(at.y) + backY) ?? LIDO_DRY) < LIDO_DRY;
		const swims = at.moving && free && !lidoWade(player, now)?.edge;
		const frame = swims ? Math.floor(now / 100) % 4 : Math.floor(now / 250) % 4;
		this.pose(ctx, { look: player.look, suit: player.suit!, cut: player.cut }, x, y + (at.moving ? 0 : Math.round(Math.sin(now / 520 + player.id))), swims ? 'swm' : 'sws', frame, true, at.direction, swims ? null : this.waving(player, now), true);
	}

	/** Where the water is to a player: the middle of it around them, on its surface. Who steps in or out has it at the tile in the water. */
	private surface(player: LidoPlayerView, now: number): { x: number; y: number; depth: number } | null {
		const wade = player.suit ? lidoWade(player, now) : null;
		if (!wade || wade.deep <= 0) return null;
		const at = lidoWhere(player, now);
		const [tileX, tileY, z] = wade.edge ? [...wade.tile, lidoHeight(player.area, ...wade.tile) ?? 0] : [at.x, at.y, at.z];
		const [x, y] = lidoPoint(player.area, tileX, tileY, z);
		return { x, y: Math.round(y) - LIDO_WATER_DEEP * 8, depth: (tileX + tileY) * 1000 };
	}

	/** Who is in the water now, and the ripples that gives. */
	private bathe(area: LidoArea, players: LidoPlayerView[], dive: LidoDive | null, now: number): void {
		const inWater = players.flatMap((player) => {
			const water = player.area === area ? this.surface(player, now) : null;
			return water ? [{ player, water }] : [];
		});
		// A diver is in the water once the splash is falling back.
		const under = (player: LidoPlayerView) => player.id === dive?.userId && !(dive.phase === 'splash' && now - dive.phaseAt >= DIVER_UP_MS);
		this.bathers = inWater
			.filter(({ player }) => !under(player))
			.map(({ player, water }) => ({ id: player.id, ...water, moving: lidoWhere(player, now).moving, paint: (ctx) => this.swim(ctx, player, now) }));
		const diver = area === 'diving' && dive?.phase === 'splash' ? inWater.find(({ player }) => player.id === dive.userId) : undefined;
		this.water.ripples.take(this.bathers, diver && dive ? { id: dive.id, userId: diver.player.id, x: diver.water.x, y: diver.water.y, at: dive.phaseAt } : null, now);
	}

	private player(ctx: CanvasRenderingContext2D, player: LidoPlayerView, you: boolean, now: number, place = 0): void {
		const at = lidoWhere(player, now);
		const [x, y] = lidoPoint(player.area, at.x, at.y, at.z);
		const frame = Math.floor(now / 100) % 4;
		const hand = this.waving(player, now);
		// Wow: a jump or two.
		const since = player.cheer?.kind === 'wow' && !at.moving && !at.sits ? now - player.cheer.at : Infinity;
		const hop = since < 900 ? Math.abs(Math.sin((since / 450) * Math.PI)) * 7 : 0;
		if (player.suit) {
			const swimmer = { look: player.look, suit: player.suit, cut: player.cut };
			const water = this.surface(player, now);
			if (water) {
				// Above the water only: the rest of them, and the ripples around them, are in the picture of the water.
				ctx.save();
				ctx.beginPath();
				ctx.rect(x - 42, water.y - 100, 84, 100);
				ctx.clip();
				this.swim(ctx, player, now);
				ctx.restore();
			} else if (at.sits) this.pose(ctx, swimmer, x, y + 1, 'sit', 0, true, at.direction, hand, true);
			else if (lidoWade(player, now)?.edge === 'in') {
				// Off the edge with a hop.
				const air = Math.min(1, (LIDO_DRY - at.z) / (LIDO_DRY - LIDO_WATER_DEEP));
				this.pose(ctx, swimmer, x, y - Math.sin(air * Math.PI) * 5, 'std', 0, true, at.direction);
			} else this.pose(ctx, swimmer, x, y - hop, at.moving ? 'wlk' : 'std', at.moving ? frame : 0, true, at.direction, hand, true);
		} else this.clothed(ctx, player.look, x, y - hop, at.direction, at.moving ? frame : null, at.sits, hand, you);
		this.name(ctx, place > 0 ? `${place}. ${player.name}` : player.name, x, y - (at.sits ? 48 : 54), you);
	}

	/** One of the jury on their bench, with the sign up in both hands once they have made up their mind. */
	private jury(ctx: CanvasRenderingContext2D, index: number, last: LidoResult | null, now: number): void {
		const judge = LIDO_JURY[index];
		const [x, y] = lidoPoint('diving', judge.x, judge.y, 8);
		const shown = last && now >= last.at + this.juryAt(index) && now < last.until;
		// The sign first: the hands go around it and the pole is behind the head.
		if (shown) this.sprite(ctx, SIGNS[last.jury[index]] ?? POOR_SIGN, x - 24, y + 12 - Math.min(6, (now - last.at - this.juryAt(index)) / 40));
		this.pose(ctx, judge, x, y + 1, 'sit', 0, true, judge.direction, shown ? 0 : null);
	}

	/** One of the spectators: once the first sign is up they wave and bounce; for a poor dive only half of them. */
	private spectator(ctx: CanvasRenderingContext2D, index: number, last: LidoResult | null, now: number): void {
		const { x: tileX, y: tileY, direction, ...swimmer } = LIDO_CROWD[index];
		const [x, y] = lidoPoint('diving', tileX, tileY, lidoHeight('diving', tileX, tileY) ?? 8);
		const cheers = last && now >= last.at + this.juryAt(0) + index * 60 && now < Math.min(last.until, last.at + this.juryAt(LIDO_JURY.length) + 4500) && (last.score >= 5 || index % 2 === 0);
		const beat = now / 150 + index * 1.7;
		this.pose(ctx, swimmer, x, y + 1 - (cheers ? Math.abs(Math.sin(beat)) * 4 : 0), 'sit', 0, true, direction, cheers ? ((Math.floor(beat) % 2) as 0 | 1) : null);
	}

	/** How long after the splash each of the jury holds up the sign. */
	juryAt(index: number): number {
		return 1000 + index * 350;
	}

	// ---- the dive

	private dive(ctx: CanvasRenderingContext2D, dive: LidoDive, players: LidoPlayerView[], now: number): void {
		const player = players.find((each) => each.id === dive.userId);
		if (!player?.suit) return;
		if (dive.phase === 'splash') {
			const index = Math.max(0, Math.floor((now - dive.phaseAt) / BIG_SPLASH_MS));
			const at = lidoWhere(player, now);
			const [x, y] = lidoPoint('diving', at.x, at.y, at.z);
			if (now - dive.phaseAt >= DIVER_UP_MS) this.player(ctx, player, false, now);
			const splash = LIDO_SPRITES[`big_splash_${index}`];
			if (!splash) return;
			// The middle of the splash on the water around the swimmer.
			const [middleX, middleY] = LIDO_SPLASH_MIDDLE[index];
			this.sprite(ctx, `big_splash_${index}`, x + splash[4] - middleX, y - LIDO_WATER_DEEP * 8 + splash[5] - middleY, { alpha: 0.85 });
			return;
		}
		const trick = lidoTrickOf(dive.action);
		let frame = 0;
		if (dive.phase === 'run') frame = Math.floor(now / 100) % 4;
		else if (dive.action === 'jmp') frame = dive.velocity > 0 ? 2 : 0;
		else if (trick) frame = Math.floor(Math.max(0, now - dive.poseAt) / 100) % (FRAMES[trick]?.[dive.up ? 0 : 1] ?? 2);
		this.pose(ctx, { look: player.look, suit: player.suit, cut: player.cut }, dive.x, dive.y + (dive.up ? 26 : -26), dive.action, frame, dive.up, dive.up ? 4 : 0);
	}

	// ---- the scenes

	private floor(ctx: CanvasRenderingContext2D, scene: LidoScene, now: number): void {
		if (scene === 'tower') {
			const sky = ctx.createLinearGradient(0, 0, 0, TOWER_HEIGHT);
			sky.addColorStop(0, '#6fb6f2');
			sky.addColorStop(1, '#cdeaff');
			ctx.fillStyle = sky;
			ctx.fillRect(0, 0, WIDTH, TOWER_HEIGHT);
			for (let index = 1; index <= 5; index++) this.sprite(ctx, `pilvi${index}`, ((now * 0.006 * (1 + index * 0.13) + index * 211) % 900) - 90, 26 + ((index * 67) % 210), { alpha: 0.85 });
			this.sprite(ctx, 'pelle_bg3', 1, 0);
			this.sprite(ctx, 'pomppulauta_4', 489, 131);
			return;
		}
		for (const [name, x, y, layer] of LIDO_PICTURES[scene]) {
			if (layer === 0) this.sprite(ctx, name, x, y);
			if (layer === 1) this.sprite(ctx, name, x, y, { alpha: 0.68 });
		}
	}

	/** The floor of a room, with its water moving on it. */
	private ground(ctx: CanvasRenderingContext2D, area: LidoArea, now: number): void {
		this.floor(ctx, area, now);
		const shape = (water: CanvasRenderingContext2D) => {
			for (const [name, x, y, layer] of LIDO_PICTURES[area]) if (layer === 1) this.sprite(water, name, x, y);
		};
		this.water.draw(ctx, area, (still) => this.floor(still, area, now), shape, this.bathers, now);
	}

	private room(ctx: CanvasRenderingContext2D, area: LidoArea, view: NonNullable<LidoView['pool']>, dive: LidoDive | null, { userId, best, record }: LidoView, now: number): void {
		this.bathe(area, view.players, dive, now);
		this.ground(ctx, area, now);
		if (this.hover) {
			const [x, y] = lidoPoint(area, this.hover[0], this.hover[1], Number(LIDO_ROOMS[area].heights[this.hover[1]]?.[this.hover[0]] ?? 0));
			ctx.strokeStyle = '#fff';
			ctx.lineWidth = 1;
			ctx.beginPath();
			ctx.moveTo(x - 16, y);
			ctx.lineTo(x, y - 8);
			ctx.lineTo(x + 16, y);
			ctx.lineTo(x, y + 8);
			ctx.closePath();
			ctx.stroke();
		}
		this.contents(ctx, area, view, dive, userId, now);
		if (area !== 'diving') return;
		if (dive && !dive.tower) this.dive(ctx, dive, view.players, now);
		this.screen(ctx, view, dive, best[0], record, userId, now);
	}

	/** All that stands, sits, swims and falls in a room, the furthest first. */
	private contents(ctx: CanvasRenderingContext2D, area: LidoArea, view: NonNullable<LidoView['pool']>, dive: LidoDive | null, userId: number, now: number): void {
		const things: { depth: number; paint: () => void }[] = [];
		for (const [sprite, x, y, z, direction] of LIDO_ROOMS[area].furniture) {
			const [px, py] = lidoPoint(area, x, y, z);
			for (const layer of ['a', 'b']) {
				const name = `${sprite}_${layer}_0_${direction}_0`;
				// A picture starts at the left corner of its tile, a mirrored one at the right corner.
				const side = LIDO_ALIASES[name]?.[1] ? 16 : -16;
				things.push({ depth: (x + y) * 1000 + (layer === 'b' ? 1 : 0), paint: () => this.sprite(ctx, name, px + side, py + 2) });
			}
		}
		// A stall in use has its curtain closed.
		const closed = LIDO_BOOTHS.map(([x, y]) => view.players.some((player) => player.area === area && !player.path.length && player.x === x && player.y === y));
		let curtain = LIDO_BOOTHS.length;
		for (const [name, x, y, layer, depth, mirrored] of LIDO_PICTURES[area]) {
			if (layer !== 2) continue;
			let shown = name;
			if (name === 'verhot auki' && closed[--curtain]) shown = 'verho kiinni';
			if (name.startsWith('towerdoor')) shown = dive && dive.phase !== 'splash' ? 'towerdoor_0' : 'towerdoor_2';
			if (name === 'fuse_screen') continue;
			things.push({ depth, paint: () => this.sprite(ctx, shown, x, y, { mirrored: mirrored === 1 }) });
		}
		for (const player of view.players) {
			if (player.area !== area || player.id === dive?.userId) continue;
			const at = lidoWhere(player, now);
			// Who is in the water, or steps in or out, is in front of the ladder: its picture stands half a tile further.
			const wade = lidoWade(player, now);
			const front = wade ? Math.max(at.x + at.y, wade.edge ? wade.tile[0] + wade.tile[1] : 0) + 1 : at.x + at.y;
			// Who sits is between the seat and its back.
			things.push({ depth: front * 1000 + (at.sits ? 0.5 : 500), paint: () => this.player(ctx, player, player.id === userId, now, view.queue.indexOf(player.id) + 1) });
		}
		for (const player of view.players) if (player.cheer && player.area === area && player.id !== dive?.userId) things.push({ depth: Infinity, paint: () => this.balloon(ctx, player, now) });
		for (const splash of this.water.ripples.splashes) {
			const index = lidoSplashPicture(splash, now);
			if (index === null) continue;
			const [, , width, height, regX, regY] = LIDO_SPRITES[`splash_${index}`];
			// On the water, in front of who made it.
			things.push({ depth: splash.depth + 1600, paint: () => this.sprite(ctx, `splash_${index}`, splash.x + regX - width / 2, splash.y + 5 + regY - height, { alpha: 0.85 }) });
		}
		if (area === 'diving') LIDO_JURY.forEach((judge, index) => things.push({ depth: (judge.x + judge.y) * 1000 + 600, paint: () => this.jury(ctx, index, view.last, now) }));
		if (area === 'diving') LIDO_CROWD.forEach((each, index) => things.push({ depth: (each.x + each.y) * 1000 + 600, paint: () => this.spectator(ctx, index, view.last, now) }));
		for (const thing of things.sort((one, other) => (one.depth === other.depth ? 0 : one.depth - other.depth))) thing.paint();
	}

	/** Remembers a dive as it goes; once it is in the water it can be shown again. */
	private tape(dive: LidoDive | null, players: LidoPlayerView[], now: number): void {
		const { taped } = this;
		if (!dive || (taped.length && taped[0].dive.id !== dive.id)) this.taped = [];
		if (!dive || dive.phase === 'lift') return;
		if (dive.phase !== 'splash') {
			this.taped.push({ seen: now, dive: { ...dive } });
			// Only the last of the run.
			if (dive.phase === 'run') while (now - this.taped[0].seen > 900) this.taped.shift();
			return;
		}
		if (this.replay?.id === dive.id || !taped.length) return;
		const player = players.find((each) => each.id === dive.userId);
		const jump = taped.find((each) => each.dive.phase === 'air')?.seen;
		// Somebody who looked elsewhere has not seen all of it.
		if (!player?.suit || jump === undefined || taped.some((each, index) => index > 0 && each.seen - taped[index - 1].seen > 600)) return;
		const end = taped[taped.length - 1].seen;
		let at = 0;
		const frames = taped.map(({ seen, dive: each }, index) => {
			const slow = (seen > jump && seen < jump + 700) || seen > end - 1000 ? 2.2 : 1;
			at += index ? (seen - taped[index - 1].seen) * slow : 0;
			return { at, seen, dive: each };
		});
		this.replay = { id: dive.id, player: { ...player }, landed: dive.phaseAt, frames, ms: at };
		this.taped = [];
	}

	/** What the big screen shows now of the dive before; null when there is nothing to show again. */
	private again(now: number): { player: LidoPlayerView; dive: LidoDive; at: number; splash: number } | null {
		if (!this.replay) return null;
		const { player, frames, landed, ms } = this.replay;
		const gone = now - landed - REPLAY_AT;
		if (gone < 0 || gone > ms + REPLAY_SPLASH_MS) return null;
		const frame = frames.findLast((each) => each.at <= gone) ?? frames[0];
		return { player, dive: frame.dive, at: frame.seen, splash: gone - ms };
	}

	/** The dive shown again, when that is what the big screen is for now: a dive going on is first, but not for who made the one before. */
	private feed(live: LidoDive | null, userId: number, now: number): ReturnType<LidoStage['again']> {
		const again = this.again(now);
		return again && (!live || live.phase === 'splash' || again.player.id === userId) ? again : null;
	}

	/** Lets the camera follow the diver: all of the board while they are on it, then the fall along the tower. */
	private film(dive: LidoDive): void {
		const onBoard = dive.phase === 'lift' || dive.phase === 'run';
		const aim = onBoard ? { x: 482, y: 138, zoom: 0.5 } : { x: dive.x + (dive.tower ? 44 : 0), y: dive.y + 14, zoom: 0.54 };
		const { tv } = this;
		const cut = tv.id !== dive.id || tv.tower !== dive.tower;
		if (cut) Object.assign(tv, aim, { id: dive.id, tower: dive.tower });
		else {
			tv.x += (aim.x - tv.x) * 0.2;
			tv.y += (aim.y - tv.y) * 0.2;
			tv.zoom += (aim.zoom - tv.zoom) * 0.08;
		}
	}

	/** What the camera sees of the dive, with who it is under it. */
	private live(ctx: CanvasRenderingContext2D, view: NonNullable<LidoView['pool']>, live: LidoDive | null, userId: number, now: number): void {
		const again = this.feed(live, userId, now);
		const dive = again?.dive ?? live;
		if (!dive) return;
		const at = again?.at ?? now;
		const players = again ? [again.player] : view.players;
		const { left, top, width, height } = SCREEN;
		const { zoom } = this.tv;
		const [seenWide, seenHigh] = [width / zoom, (height - STRIP) / zoom];
		const x = Math.max(0, Math.min(WIDTH - seenWide, this.tv.x - seenWide / 2));
		const y = Math.max(0, Math.min((dive.tower ? TOWER_HEIGHT : HEIGHT) - seenHigh, this.tv.y - seenHigh / 2));
		ctx.save();
		ctx.beginPath();
		ctx.rect(left, top, width, height);
		ctx.clip();
		ctx.save();
		ctx.translate(left, top);
		ctx.scale(zoom, zoom);
		ctx.translate(-x, -y);
		// Smaller than the artwork: its pixels do not fit those of the screen.
		ctx.imageSmoothingEnabled = true;
		if (dive.tower) {
			this.floor(ctx, 'tower', now);
			this.dive(ctx, dive, players, at);
		} else {
			// The diver of a dive shown again swims there by now: still water, without anybody under it.
			if (again) this.floor(ctx, 'diving', now);
			else this.ground(ctx, 'diving', now);
			this.contents(ctx, 'diving', view, dive, userId, now);
			if (!again || again.splash <= 0) this.dive(ctx, dive, players, at);
			else {
				const index = Math.floor(again.splash / (BIG_SPLASH_MS * 1.6));
				const splash = LIDO_SPRITES[`big_splash_${index}`];
				if (splash) this.sprite(ctx, `big_splash_${index}`, dive.x + splash[4] - LIDO_SPLASH_MIDDLE[index][0], dive.y + 26 - LIDO_WATER_DEEP * 8 + splash[5] - LIDO_SPLASH_MIDDLE[index][1], { alpha: 0.85 });
			}
		}
		ctx.restore();

		ctx.fillStyle = '#22343c';
		ctx.fillRect(left, top + height - STRIP, width, STRIP);
		const middle = top + height - STRIP / 2;
		ctx.fillStyle = again ? '#ffe45c' : now % 1000 < 600 ? '#ff4b3e' : '#8c3a35';
		ctx.beginPath();
		if (again) {
			// Two arrows back.
			for (const x of [left + 4, left + 8]) {
				ctx.moveTo(x + 4, middle - 3);
				ctx.lineTo(x, middle);
				ctx.lineTo(x + 4, middle + 3);
			}
		} else ctx.arc(left + 7, middle, 2.5, 0, Math.PI * 2);
		ctx.fill();
		ctx.textAlign = 'left';
		ctx.fillStyle = '#fff';
		ctx.font = 'bold 8px Verdana, sans-serif';
		const label = again ? this.words.replay : 'LIVE';
		ctx.fillText(label, left + 14, top + height - 3.5, 50);
		const taken = Math.min(50, ctx.measureText(label).width) + 22;
		ctx.textAlign = 'right';
		ctx.fillStyle = '#9fe3f5';
		ctx.fillText(players.find((player) => player.id === dive.userId)?.name ?? '', left + width - 4, top + height - 3.5, width - taken);
		ctx.restore();
	}

	/** The big screen again in the corner, where a small screen shows too little of the pool to have it in the picture. */
	private corner(view: NonNullable<LidoView['pool']>, dive: LidoDive | null, userId: number, now: number, seenWide: number, density: number, below: number): void {
		const { ctx, camera } = this;
		const { left, top, width, height } = SCREEN;
		if (left >= camera.x && left + width <= camera.x + seenWide && top - camera.y >= 0 && top - camera.y < this.canvas.clientHeight / camera.scale - height) return;
		// First the points of the dive before: the jury sits behind it.
		if (view.last && now >= view.last.at && now < view.last.at + LIDO.nextMs) return;
		// As wide as a good third of the page, whatever the pool is drawn at.
		const size = (Math.max(130, Math.min(190, this.canvas.clientWidth * 0.36)) / width) * (density / camera.scale);
		ctx.setTransform(size, 0, 0, size, this.canvas.width - (left + width + 7) * size, (below * density) / camera.scale + (7 - top) * size);
		ctx.fillStyle = '#4b5a60';
		ctx.fillRect(left - 3, top - 3, width + 6, height + 6);
		ctx.fillStyle = '#c3ccd0';
		ctx.fillRect(left - 2, top - 2, width + 4, height + 4);
		this.live(ctx, view, dive, userId, now);
	}

	/** The big screen: the dive going on, until it is in the water; after it the points and the dive once more, else the best dives. */
	private screen(ctx: CanvasRenderingContext2D, view: NonNullable<LidoView['pool']>, dive: LidoDive | null, best: LidoBest | undefined, record: LidoBest | null, userId: number, now: number): void {
		if ((dive && dive.phase !== 'splash') || this.feed(dive, userId, now)) return this.live(ctx, view, dive, userId, now);
		const { left, top, width, height } = SCREEN;
		ctx.fillStyle = '#22343c';
		ctx.fillRect(left, top, width, height);
		ctx.textAlign = 'center';
		ctx.fillStyle = '#9fe3f5';
		ctx.font = 'bold 11px Verdana, sans-serif';
		ctx.fillText('LIDO DIVING', left + width / 2, top + 20);
		const { last } = view;
		if (last && now >= last.at + this.juryAt(LIDO_JURY.length)) {
			ctx.fillStyle = '#fff';
			ctx.font = '9px Verdana, sans-serif';
			ctx.fillText(last.name, left + width / 2, top + 40, width - 8);
			ctx.fillStyle = '#ffe45c';
			ctx.font = 'bold 28px Verdana, sans-serif';
			ctx.fillText(last.score.toFixed(1), left + width / 2, top + 74);
			return;
		}
		// The best dive of today and the best ever, by turns.
		const ever = record !== null && (!best || now % 12_000 >= 6000);
		const shown = ever ? record : best;
		if (!shown) return;
		ctx.fillStyle = ever ? '#ffe45c' : '#fff';
		ctx.font = '9px Verdana, sans-serif';
		ctx.fillText(ever ? this.words.record : '★ ★ ★', left + width / 2, top + 40, width - 8);
		ctx.fillStyle = '#fff';
		ctx.fillText(shown.name, left + width / 2, top + 56, width - 8);
		ctx.fillStyle = '#ffe45c';
		ctx.font = 'bold 20px Verdana, sans-serif';
		ctx.fillText(shown.score.toFixed(1), left + width / 2, top + 80);
	}

	/**
	 * A picture of what is going on. `dive` is the dive as it is at this very moment; on a small screen `closest` is
	 * the least a pixel of the artwork may be there, and the picture follows the player. `cover` leaves no edges (behind
	 * a menu), `low` is how much of the lower part lies under the buttons, `below` where the words over the pool end.
	 */
	draw(view: LidoView, dive: LidoDive | null, now: number, { closest = 0, low = 0, cover = false, below = 0 } = {}): LidoScene | null {
		const { canvas, ctx } = this;
		const wide = canvas.clientWidth;
		const high = canvas.clientHeight;
		if (!wide || !high) return null;

		const you = view.pool?.players.find((player) => player.id === view.userId) ?? null;
		const yours = dive && dive.userId === view.userId && dive.phase !== 'splash' ? dive : null;
		const scene: LidoScene = yours ? (yours.tower ? 'tower' : 'diving') : (you?.area ?? 'diving');
		const tall = scene === 'tower' ? TOWER_HEIGHT : HEIGHT;

		const scale = Math.max(cover ? Math.max(wide / WIDTH, high / HEIGHT) : Math.min(wide / WIDTH, high / HEIGHT), closest);
		const seenWide = wide / scale;
		const seenHigh = high / scale;
		// In whole pixels of the artwork, a little finer than the screen: the page then makes it fit.
		const density = Math.min(4, Math.max(1, Math.ceil(scale * (window.devicePixelRatio || 1))));
		const width = Math.round(seenWide * density);
		const height = Math.round(seenHigh * density);
		if (canvas.width !== width || canvas.height !== height) {
			canvas.width = width;
			canvas.height = height;
		}

		let [x, y] = [WIDTH / 2, tall / 2];
		if (yours) [x, y] = [yours.x, yours.y];
		else if (you) {
			const at = lidoWhere(you, now);
			[x, y] = lidoPoint(you.area, at.x, at.y, at.z);
			y -= 25;
			// The jury holds up its signs: a small screen looks there, unless you walk on.
			const last = view.pool?.last;
			if (last && you.area === 'diving' && !at.moving && now > last.at + 800 && now < last.at + 6500) [x, y] = [405, 110];
		}
		const within = (middle: number, seen: number, all: number) => (seen >= all ? (all - seen) / 2 : Math.max(0, Math.min(all - seen, middle - seen / 2)));
		// The thumbs are on the lower part: what matters stays above them.
		const target = { x: within(x, seenWide, WIDTH), y: within(y + low / scale / 2, seenHigh, tall + low / scale) };
		if (this.scene !== scene) {
			Object.assign(this.camera, target);
			this.water.ripples.clear();
		}
		else {
			this.camera.x += (target.x - this.camera.x) * 0.15;
			this.camera.y += (target.y - this.camera.y) * 0.15;
		}
		this.scene = scene;
		this.camera.scale = scale;

		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.fillStyle = '#12323f';
		ctx.fillRect(0, 0, width, height);
		if (!this.ready) return scene;
		const falls = dive && dive.phase !== 'splash' ? dive : null;
		this.tape(dive, view.pool?.players ?? [], now);
		const film = this.feed(dive, view.userId, now)?.dive ?? falls;
		if (film) this.film(film);
		ctx.setTransform(density, 0, 0, density, -Math.round(this.camera.x * density), -Math.round(this.camera.y * density));
		ctx.imageSmoothingEnabled = false;
		ctx.save();
		ctx.beginPath();
		ctx.rect(0, 0, WIDTH, tall);
		ctx.clip();
		if (scene === 'tower') {
			this.floor(ctx, 'tower', now);
			this.dive(ctx, yours!, view.pool!.players, now);
		} else this.room(ctx, scene, view.pool ?? { players: [], queue: [], dive: null, tick: now, last: null, changing: false, going: false }, dive, view, now);
		ctx.restore();
		if (scene === 'diving' && !yours && you && view.pool && film) this.corner(view.pool, falls, view.userId, now, seenWide, density, below);
		return scene;
	}

	/** The tile (or the way to the other room) under a point of the page. */
	tileAt(clientX: number, clientY: number): { tile: LidoTile; door: boolean } | null {
		if (!this.scene || this.scene === 'tower') return null;
		const box = this.canvas.getBoundingClientRect();
		const x = (clientX - box.left) / this.camera.scale + this.camera.x;
		const y = (clientY - box.top) / this.camera.scale + this.camera.y;
		// The arrow signs to the other room.
		const [signX, signY] = this.scene === 'pool' ? [682, 210] : [40, 217];
		if (Math.abs(x - signX) < 22 && Math.abs(y - signY) < 26) return { tile: [0, 0], door: true };
		// The doorway of the lift.
		if (this.scene === 'diving' && x >= 540 && x <= 580 && y >= 165 && y <= 222) return { tile: [26, 4], door: false };
		// A seat stands up from its tile: the one in front that is pointed at.
		const area = this.scene;
		const seat = LIDO_SEATS[area]
			.filter((each) => {
				const [seatX, seatY] = lidoPoint(area, each.x, each.y, lidoHeight(area, each.x, each.y) ?? 0);
				return Math.abs(x - seatX) <= 13 && y >= seatY - 25 && y <= seatY + 5;
			})
			.sort((one, other) => other.x + other.y - one.x - one.y)[0];
		if (seat) return { tile: [seat.x, seat.y], door: false };
		const tile = lidoTileAt(area, x, y);
		return tile && { tile, door: false };
	}

	/** A swimmer by themselves, for a button or the choice of swimwear. */
	portrait(canvas: HTMLCanvasElement, swimmer: LidoSwimmer, action = 'std', now = 0, up = true): void {
		const ctx = canvas.getContext('2d')!;
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.clearRect(0, 0, canvas.width, canvas.height);
		ctx.setTransform(2, 0, 0, 2, 0, 0);
		ctx.imageSmoothingEnabled = false;
		const trick = lidoTrickOf(action);
		const frames = trick ? (FRAMES[trick]?.[up ? 0 : 1] ?? 2) : 1;
		this.pose(ctx, swimmer, canvas.width / 4, canvas.height / 4 + (up ? 28 : -28), action, Math.floor(now / 160) % frames, up, trick ? (up ? 4 : 0) : 2);
	}
}

// ---- the dive between two answers of the server

/** The dive as it is at a moment, from as it was at `stamp`. */
const onwards = (dive: LidoDive, stamp: number, now: number, held?: boolean): LidoDive => {
	const next = { ...dive };
	const gone = Math.max(0, Math.min(1250, now - stamp));
	const steps = Math.floor(gone / LIDO.tickMs);
	for (let index = 1; index <= steps; index++) stepLidoDive(next, stamp + index * LIDO.tickMs, held);
	const after = { ...next };
	stepLidoDive(after, stamp + (steps + 1) * LIDO.tickMs, held);
	if (after.phase === next.phase && after.tower === next.tower) {
		const part = (gone - steps * LIDO.tickMs) / LIDO.tickMs;
		next.x += (after.x - next.x) * part;
		next.y += (after.y - next.y) * part;
	}
	return next;
};

/**
 * Runs the dive on smoothly in the browser. Your own keys show at once, before the server has heard of them; what
 * the server then says is right, and the picture slides there.
 */
export class LidoMotion {
	private model: LidoDive | null = null;
	private at = 0;
	private own = false;
	private jumpedAt = -Infinity;
	private posed: { action: string; up: boolean; at: number } | null = null;
	private slide: { x: number; y: number; at: number } | null = null;
	held = false;

	take(dive: LidoDive | null, stamp: number, now: number, own: boolean): void {
		if (!dive || this.model?.id !== dive.id) {
			this.model = dive && { ...dive };
			this.at = stamp;
			this.own = own;
			this.jumpedAt = -Infinity;
			this.posed = null;
			this.slide = null;
			return;
		}
		// The jump just made is not known there yet.
		if (own && dive.phase === 'run' && now - this.jumpedAt < 700) return;
		const before = this.now(now);
		const next = onwards(dive, stamp, now, own ? this.held : undefined);
		if (this.posed && (next.action === this.posed.action || now - this.posed.at > 700)) this.posed = null;
		if (this.posed && next.phase === 'air') Object.assign(next, { action: this.posed.action, up: this.posed.up, poseAt: this.posed.at });
		this.model = next;
		this.at = now;
		this.slide = before && before.tower === next.tower && before.phase !== 'splash' && next.phase !== 'splash' ? { x: before.x - next.x, y: before.y - next.y, at: now } : null;
	}

	press(key: string, now: number): void {
		const dive = this.own ? this.now(now) : null;
		if (!dive) return;
		const { phase, action } = dive;
		pressLidoDive(dive, key, now);
		if (dive.phase === phase && dive.action === action) return;
		if (key === 'space') this.jumpedAt = now;
		else this.posed = { action: dive.action, up: dive.up, at: now };
		this.model = dive;
		this.at = now;
		this.slide = null;
	}

	hold(held: boolean, now: number): void {
		const dive = this.own ? this.now(now) : null;
		this.held = held;
		if (!dive) return;
		this.model = dive;
		this.at = now;
		this.slide = null;
	}

	now(now: number): LidoDive | null {
		if (!this.model) return null;
		const dive = onwards(this.model, this.at, now, this.own ? this.held : undefined);
		if (this.slide) {
			const part = Math.max(0, 1 - (now - this.slide.at) / 160);
			dive.x += this.slide.x * part;
			dive.y += this.slide.y * part;
		}
		// Where in the water it ends is for the server to say.
		if (dive.phase === 'splash' && this.model.phase !== 'splash') dive.phase = 'air';
		return dive;
	}
}
