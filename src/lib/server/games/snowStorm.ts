import {
	SNOW,
	SNOW_DEFAULT_RULES,
	SNOW_THROWS,
	readSnowRules,
	snowArena,
	snowDirection,
	snowFlight,
	snowGoal,
	snowHeight,
	snowIndex,
	snowOverlap,
	snowPath,
	snowPickSpots,
	snowToTile,
	snowWalk,
	snowWalkable,
	type SnowAction,
	type SnowArena,
	type SnowBallView,
	type SnowDoing,
	type SnowEvent,
	type SnowFlight,
	type SnowGameView,
	type SnowRules,
	type SnowState,
	type SnowSummary,
	type SnowThrow,
	type SnowTile,
	type SnowView
} from '#lib/games/snowStorm.ts';
import type { SnowThing } from '#lib/games/snowStormArenas.ts';

/**
 * SnowStorm on the server: the matches are kept in this server's memory and move on in steps of 50 ms whenever somebody
 * asks how theirs stands (no timers). A browser only says where its player wants to go, where to throw and when to make
 * a snowball. The walking, the flight of the snowballs, who is hit, the points and the robots are all decided here.
 *
 * What counts in the scores is decided here too (takeResults), so that nobody climbs them without playing: see there.
 */
export class SnowRefusal extends Error {
	constructor(readonly code: string) {
		super(code);
	}
}

export interface SnowSeat {
	id: number;
	name: string;
	look: string;
}

const LOG_SIZE = 200;
/** What happened longer ago than this is no news. */
const LOG_MS = 2000;
const MAX_GAMES = 20;
/** A player whose browser has not asked for the game for this long has left it. */
const GONE_MS = 20_000;
/** The most a match catches up on at once: more than a player may be silent, so silence never stops the match. */
const MAX_CATCH_UP_MS = GONE_MS + 5000;
/** Somebody who plays sends their player somewhere or throws at least this often a minute; who does less stands still. */
const BUSY_A_MINUTE = 4;
/** ... and throws at least this often: walking about while the robots win is no playing. */
const THROWS_A_MINUTE = 1;
/** Leaving within the first moments is no lost match. */
const LEAVE_FREE_MS = 10_000;
/** The wins a day that count against the same player. */
const WINS_OVER_ONE = 5;
/** The matches a day that give points and achievements against the same player: two accounts can also draw, or lose in turns. */
const MATCHES_OVER_ONE = 10;
/** How far on others see where a player walks (it is asked again long before): enough to draw them, not to know where they are going. */
const SHOWN_AHEAD = 4;
/** A robot throws well this often; else it is a little off. */
const BOT_AIM = 0.5;

const BOT_NAMES = ['Frosty Finn', 'Snowy Sue', 'Icy Ian', 'Chilly Chloe', 'Blizzard Bob', 'Polar Pam', 'Flake Fred', 'Mitten Mia', 'Glacier Gus', 'Winter Wendy'];
const BOT_LOOKS = ['hr-828-45.hd-180-1.ch-3215-92.lg-3023-110.sh-305-62', 'hr-515-33.hd-600-1.ch-635-73.lg-716-82.sh-735-68', 'hr-893-48.hd-180-2.ch-3030-81.lg-275-82.sh-290-91', 'hr-890-45.hd-600-1.ch-665-92.lg-720-82.sh-907-62'];

interface Fighter extends SnowSeat {
	bot: boolean;
	joined: number;
	team: number;
	lastSeen: number;
	x: number;
	y: number;
	path: SnowTile[];
	direction: number;
	health: number;
	balls: number;
	doing: SnowDoing;
	/** Steps left of what they do. */
	left: number;
	thrownAt: number;
	pickIn: number;
	back: boolean;
	points: number;
	hits: number;
	stuns: number;
	/** How often they walked somewhere else or threw this match. */
	moves: number;
	throws: number;
	/** The robot: when it looks around again, and when it throws again. */
	thinkAt: number;
	throwAt: number;
}

interface Ball extends SnowBallView {
	thrower: Fighter;
	steps: number;
}

export interface SnowLine {
	id: number;
	won: boolean;
	points: number;
	/** The opponents they put in the snow; only of who played the match to its end (it counts for the achievements). */
	stuns?: number;
}

export interface SnowResult {
	players: SnowLine[];
	/** Of who played against people (among robots or not): those people. */
	rivals: Record<number, number[]>;
}

export class SnowMatch {
	readonly players: Fighter[] = [];
	state: SnowState = 'waiting';
	private balls: Ball[] = [];
	private log: SnowEvent[] = [];
	private arena: SnowArena;
	private trees: number[] = [];
	private machines: number[] = [];
	private piles: number[] = [];
	private machineIn = 0;
	private endsAt = 0;
	private startedAt = 0;
	private winner = -1;
	private clock = 0;
	private seq = 0;
	private joins = 0;
	private lastBall = 0;
	private nextBotId = -1;
	private recorded = false;
	/** Who started this match, those who left since too. */
	private lineup: Fighter[] = [];
	/** What each team has, of players who left too. */
	private points: [number, number] = [0, 0];
	private quits: SnowLine[] = [];

	constructor(
		readonly id: number,
		public rules: SnowRules,
		private readonly random: () => number = Math.random
	) {
		this.arena = snowArena(rules.arena);
	}

	// ---- before the match

	private get resting(): boolean {
		return this.state === 'waiting' || this.state === 'finished';
	}

	private rest(): void {
		if (!this.resting) throw new SnowRefusal('already_started');
	}

	private requireHost(userId: number): void {
		if (this.hostId() !== userId) throw new SnowRefusal('not_host');
	}

	player(userId: number): Fighter | undefined {
		return this.players.find((player) => player.id === userId);
	}

	/** The host: the first player who came and is still here (robots never host). */
	hostId(): number {
		let host: Fighter | null = null;
		for (const player of this.players) if (!player.bot && (!host || player.joined < host.joined)) host = player;
		return host?.id ?? 0;
	}

	private teamOf(team: number): Fighter[] {
		return this.players.filter((player) => player.team === team);
	}

	private add(seat: SnowSeat, bot: boolean, now: number): void {
		this.rest();
		if (this.players.length >= SNOW.maxPlayers) throw new SnowRefusal('table_full');
		const team = this.teamOf(1).length < this.teamOf(0).length ? 1 : 0;
		this.players.push({ ...seat, bot, joined: ++this.joins, team, lastSeen: now, x: 0, y: 0, path: [], direction: 2, health: SNOW.health, balls: SNOW.maxBalls, doing: 'normal', left: 0, thrownAt: 0, pickIn: 0, back: false, points: 0, hits: 0, stuns: 0, moves: 0, throws: 0, thinkAt: 0, throwAt: 0 });
	}

	join(seat: SnowSeat, now: number): void {
		if (!this.player(seat.id)) this.add(seat, false, now);
	}

	addBot(hostId: number, now: number): void {
		this.requireHost(hostId);
		const taken = new Set(this.players.map((player) => player.name));
		const names = BOT_NAMES.filter((name) => !taken.has(name));
		this.add({ id: this.nextBotId--, name: names[Math.floor(this.random() * names.length)] ?? 'Robot', look: BOT_LOOKS[Math.floor(this.random() * BOT_LOOKS.length)] }, true, now);
	}

	removeBot(hostId: number): void {
		this.requireHost(hostId);
		this.rest();
		const robot = this.players.findLastIndex((player) => player.bot);
		if (robot < 0) throw new SnowRefusal('no_bot');
		this.players.splice(robot, 1);
	}

	setTeam(userId: number, team: unknown): void {
		const player = this.player(userId);
		if (!player) throw new SnowRefusal('no_table');
		this.rest();
		if (player.team === team) return;
		if ((team !== 0 && team !== 1) || this.teamOf(team).length >= SNOW.perTeam) throw new SnowRefusal('team_full');
		player.team = team;
	}

	setRules(hostId: number, rules: SnowRules): void {
		this.requireHost(hostId);
		this.rest();
		this.rules = rules;
		// The arena of a match that is over stays until the next one starts.
		if (this.state === 'waiting') this.arena = snowArena(rules.arena);
	}

	seen(userId: number, now: number): void {
		const player = this.player(userId);
		// Gone too long in the middle of a match: out of it, coming back does not help.
		if (!player || (!this.resting && now - player.lastSeen > GONE_MS)) return;
		player.lastSeen = now;
	}

	leave(userId: number, now: number): void {
		const player = this.player(userId);
		if (!player) return;
		this.players.splice(this.players.indexOf(player), 1);
		// Away in the middle of it: lost, or everybody would leave the matches they are losing.
		if (this.state === 'playing' && !player.bot && this.clock - this.startedAt >= LEAVE_FREE_MS && this.busy(player)) this.quits.push({ id: userId, won: false, points: 0 });
		if (!this.resting && (!this.teamOf(0).length || !this.teamOf(1).length)) this.finish(now);
	}

	start(hostId: number, now: number): void {
		this.requireHost(hostId);
		this.rest();
		if (!this.teamOf(0).length || !this.teamOf(1).length) throw new SnowRefusal('not_enough_players');

		this.arena = snowArena(this.rules.arena);
		this.trees = this.arena.trees.map(() => 0);
		this.machines = this.arena.machines.map(() => 0);
		this.piles = this.arena.piles.map(() => SNOW.pileBalls);
		this.machineIn = SNOW.machineSteps;
		this.balls = [];
		this.log = [];
		this.points = [0, 0];
		this.winner = -1;
		this.recorded = false;
		this.clock = now;
		this.lineup = [...this.players];
		this.place();
		this.state = 'countdown';
		this.endsAt = this.startedAt = now + SNOW.countdownMs;
	}

	/** Each team starts on its own side of the arena (blue left, red right), away from each other. */
	private place(): void {
		const { size } = this.arena;
		const tiles: SnowTile[] = [];
		this.arena.walk.forEach((free, at) => free && tiles.push([at % size, Math.floor(at / size)]));
		const taken: SnowTile[] = [];
		// A few players start nearer to the middle, or they would only be looking for each other.
		const room = 12 + this.players.length;
		for (const player of this.players) {
			const side = tiles.filter(([x, y]) => (player.team === 0 ? y - x : x - y) >= 9 && Math.hypot(x - size / 2, y - size / 2) <= room);
			let best = side[0] ?? tiles[0];
			let most = -1;
			// Of some places the one with the most room around it.
			for (let tries = 0; tries < 12; tries++) {
				const tile = side[Math.floor(this.random() * side.length)] ?? best;
				const apart = Math.min(8, ...taken.map(([x, y]) => Math.hypot(x - tile[0], y - tile[1])));
				if (apart > most) {
					most = apart;
					best = tile;
				}
			}
			taken.push(best);
			Object.assign(player, { x: best[0] * SNOW.tile, y: best[1] * SNOW.tile, path: [], direction: player.team === 0 ? 1 : 5, health: SNOW.health, balls: SNOW.maxBalls, doing: 'normal', left: 0, thrownAt: 0, pickIn: 0, back: false, points: 0, hits: 0, stuns: 0, moves: 0, throws: 0, thinkAt: 0, throwAt: 0 });
		}
	}

	// ---- what a player does

	private playing(userId: number): Fighter {
		const player = this.player(userId);
		if (!player) throw new SnowRefusal('no_table');
		if (this.state !== 'playing') throw new SnowRefusal('not_started');
		return player;
	}

	private tileOf(player: Fighter): SnowTile {
		return [snowToTile(player.x), snowToTile(player.y)];
	}

	/** The tiles others have: the one they stand on, or the one they step to. */
	private takenBy(player: Fighter, standing = false): Set<number> {
		return new Set(this.players.filter((other) => other !== player && (!standing || !other.path.length)).map((other) => snowIndex(...(other.path[0] ?? this.tileOf(other)))));
	}

	walk(userId: number, x: unknown, y: unknown): void {
		const player = this.playing(userId);
		if (typeof x !== 'number' || typeof y !== 'number' || !Number.isInteger(x) || !Number.isInteger(y)) throw new SnowRefusal('no_way');
		if (player.doing === 'stunned') throw new SnowRefusal('not_now');
		const goal = snowGoal(this.arena, x, y, this.tileOf(player));
		if (!goal || !this.goTo(player, goal)) throw new SnowRefusal('no_way');
	}

	/** Sends a player to a tile: from the end of the step begun. */
	private goTo(player: Fighter, goal: SnowTile): boolean {
		const next = player.path[0];
		const before = player.path.at(-1);
		const rest = snowPath(this.arena, next ?? this.tileOf(player), goal, this.takenBy(player, true));
		if (!rest) return false;
		// Walking away ends making a snowball, without one.
		if (player.doing === 'making') this.does(player, 'normal', 0);
		// Stopped between two tiles (by a throw): to the middle of this one first, not across the corner of a tree.
		const between = player.x % SNOW.tile !== 0 || player.y % SNOW.tile !== 0;
		player.path = next ? [next, ...rest] : between ? [this.tileOf(player), ...rest] : rest;
		if (player.path.length && (before?.[0] !== goal[0] || before?.[1] !== goal[1])) player.moves++;
		return true;
	}

	/** Throws at a place (in tiles, parts of one too) or at an opponent. */
	throw(userId: number, input: { x?: unknown; y?: unknown; target?: unknown; how?: unknown }, now: number): void {
		const player = this.playing(userId);
		const how = SNOW_THROWS.find((each) => each === input.how) ?? 'auto';
		const target = typeof input.target === 'number' ? this.player(input.target) : undefined;
		if (target && target.team !== player.team) return this.launch(player, target.x, target.y, how, now);
		if (typeof input.x !== 'number' || typeof input.y !== 'number' || !Number.isFinite(input.x) || !Number.isFinite(input.y)) throw new SnowRefusal('no_way');
		const inside = (value: number) => Math.min(this.arena.size, Math.max(0, value)) * SNOW.tile;
		this.launch(player, inside(input.x), inside(input.y), how, now);
	}

	private launch(player: Fighter, x: number, y: number, how: SnowThrow, now: number): void {
		if (player.doing === 'stunned' || player.doing === 'making' || now - player.thrownAt < SNOW.throwEveryMs) throw new SnowRefusal('not_now');
		if (player.balls <= 0) throw new SnowRefusal('no_ball');
		if (Math.hypot(x - player.x, y - player.y) < SNOW.tile / 2) throw new SnowRefusal('no_way');
		const flight = snowFlight(player.x, player.y, x, y, how);
		player.path = [];
		player.direction = snowDirection(x - player.x, y - player.y, player.direction);
		player.balls--;
		player.thrownAt = now;
		player.moves++;
		player.throws++;
		this.balls.push({ ...flight, id: ++this.lastBall, by: player.id, thrower: player, at: this.clock, x: player.x, y: player.y, steps: 0 });
		this.event('throw', player.id, player.x, player.y, 3000);
	}

	make(userId: number): void {
		const player = this.playing(userId);
		if (player.doing !== 'normal' || player.balls >= SNOW.maxBalls) throw new SnowRefusal('not_now');
		player.path = [];
		this.does(player, 'making', SNOW.makeSteps);
		this.event('make', player.id, player.x, player.y, 0);
	}

	private does(player: Fighter, doing: SnowDoing, left: number): void {
		player.doing = doing;
		player.left = left;
	}

	// ---- the time

	advance(now: number): void {
		if (this.resting) {
			this.clock = now;
			return;
		}
		if (now - this.clock > MAX_CATCH_UP_MS) this.clock = now - MAX_CATCH_UP_MS;
		while (!this.resting && this.clock + SNOW.stepMs <= now) {
			this.clock += SNOW.stepMs;
			if (this.state === 'countdown') {
				if (this.clock < this.endsAt) continue;
				this.state = 'playing';
				this.startedAt = this.clock;
				this.endsAt = this.clock + this.rules.minutes * 60_000;
				this.event('go', 0, 0, 0, 0);
				continue;
			}
			this.step();
			if (this.clock >= this.endsAt) this.finish(this.clock);
		}
	}

	private step(): void {
		for (const player of this.players) {
			if (player.bot) {
				try {
					this.think(player);
				} catch (refused) {
					// What a robot may not do it does not do: no reason to stop the match of the others.
					if (!(refused instanceof SnowRefusal)) throw refused;
				}
			}
			this.timer(player);
			this.onTheWay(player);
		}
		this.balls = this.balls.filter((ball) => !this.fly(ball));

		if (--this.machineIn <= 0) {
			this.machineIn = SNOW.machineSteps;
			this.machines = this.machines.map((balls) => Math.min(SNOW.machineBalls, balls + 1));
		}
		for (const player of this.players) this.pick(player);
	}

	private timer(player: Fighter): void {
		if (player.left <= 0 || --player.left > 0) return;
		if (player.doing === 'making') player.balls = Math.min(SNOW.maxBalls, player.balls + 1);
		if (player.doing === 'stunned') {
			player.health = SNOW.health;
			this.does(player, 'safe', SNOW.safeSteps);
		} else this.does(player, 'normal', 0);
	}

	private onTheWay(player: Fighter): void {
		if (!player.path.length || player.doing === 'stunned' || player.doing === 'making') return;
		const [x, y] = player.path[0];
		const goal = player.path[player.path.length - 1];
		// On to the next tile: around whoever stands there by now.
		if (player.x % SNOW.tile === 0 && player.y % SNOW.tile === 0 && this.takenBy(player).has(snowIndex(x, y))) {
			player.path = snowPath(this.arena, this.tileOf(player), goal, this.takenBy(player)) ?? [];
			if (!player.path.length) return;
		}
		player.direction = snowDirection(player.path[0][0] * SNOW.tile - player.x, player.path[0][1] * SNOW.tile - player.y, player.direction);
		snowWalk(player, player.path, 1);
	}

	/** Takes a snowball from the machine or the pile one stands at. */
	private pick(player: Fighter): void {
		if (player.pickIn > 0) player.pickIn--;
		if (player.pickIn > 0 || player.path.length || player.balls >= SNOW.maxBalls || (player.doing !== 'normal' && player.doing !== 'safe')) return;
		const [x, y] = this.tileOf(player);
		for (const [things, stock] of [
			[this.arena.machines, this.machines],
			[this.arena.piles, this.piles]
		] as const) {
			const at = things.findIndex((thing, index) => stock[index] > 0 && snowPickSpots(this.arena, thing).some(([px, py]) => px === x && py === y));
			if (at < 0) continue;
			stock[at]--;
			player.balls++;
			player.pickIn = SNOW.pickSteps;
			this.event('pick', player.id, player.x, player.y, 0);
			return;
		}
	}

	/** Moves a snowball on; true: it is gone. */
	private fly(ball: Ball): boolean {
		ball.steps++;
		const x = ball.x + ball.vx * ball.steps;
		const y = ball.y + ball.vy * ball.steps;
		const height = snowHeight(ball, ball.steps);
		if (!this.strikes(ball, x, y, height)) return false;
		this.event('splash', ball.by, x, y, Math.max(0, height));
		return true;
	}

	private strikes(ball: Ball, x: number, y: number, height: number): boolean {
		const near = (things: SnowThing[], radius: number, stands: (index: number) => boolean = () => true) => things.findIndex(([, tx, ty], index) => stands(index) && snowOverlap(x, y, SNOW.ballRadius, tx * SNOW.tile, ty * SNOW.tile, radius));
		if (height < SNOW.treeHeight) {
			const tree = near(this.arena.trees, SNOW.treeRadius, (index) => this.trees[index] < SNOW.treeHits);
			if (tree >= 0) {
				this.trees[tree]++;
				this.event('tree', ball.by, x, y, height);
				return true;
			}
		}
		if (height < SNOW.machineRadius && near(this.arena.machines, SNOW.machineRadius) >= 0) return true;
		if (height < SNOW.playerHeight) {
			for (const player of this.players) {
				if (player === ball.thrower || player.doing === 'stunned' || player.doing === 'safe' || !snowOverlap(x, y, SNOW.ballRadius, player.x, player.y, SNOW.playerRadius)) continue;
				// A team mate stops it too, unhurt.
				if (player.team !== ball.thrower.team) this.hit(player, ball);
				return true;
			}
		}
		return height < 1 || height < (this.arena.height[snowIndex(snowToTile(x), snowToTile(y))] ?? 0);
	}

	private hit(player: Fighter, { thrower, vx, vy }: Ball): void {
		player.health--;
		thrower.hits++;
		let points: number = SNOW.hitPoints;
		if (player.health <= 0) {
			player.health = 0;
			player.path = [];
			this.does(player, 'stunned', SNOW.stunSteps);
			const from = snowDirection(-vx, -vy);
			// Hit in the face: over backwards. In the back: on the nose.
			player.back = [0, 1, 7].includes((from - player.direction + 8) % 8);
			thrower.stuns++;
			points += SNOW.stunPoints;
			this.event('stun', player.id, player.x, player.y, 0);
		} else this.event('hit', player.id, player.x, player.y, 0);
		thrower.points += points;
		this.points[thrower.team] += points;
	}

	// ---- the robots

	/** A robot plays by the same rules as everybody: it walks, makes snowballs and throws through the same doors. */
	private think(bot: Fighter): void {
		if (this.clock < bot.thinkAt || bot.doing === 'stunned' || bot.doing === 'making') return;
		bot.thinkAt = this.clock + 250 + Math.floor(this.random() * 300);
		const enemies = this.players.filter((other) => other.team !== bot.team && other.doing !== 'stunned' && other.doing !== 'safe');
		const far = (other: Fighter) => Math.hypot(other.x - bot.x, other.y - bot.y) / SNOW.tile;
		const enemy = enemies.sort((one, other) => far(one) - far(other))[0];
		const [bx, by] = this.tileOf(bot);

		if (bot.balls === 0 || (bot.balls < 3 && (!enemy || far(enemy) > 12))) {
			// Staying at a pile or machine that has some, else one of its own.
			if (this.stockAt(bx, by) > 0 && !bot.path.length) return;
			if (bot.path.length && bot.balls === 0 && this.random() < 0.5) return;
			const near = this.nearStock(bx, by);
			if (near && this.random() < 0.6 && this.goTo(bot, near)) return;
			if (bot.doing === 'normal') this.make(bot.id);
			return;
		}
		if (!enemy) return;

		if (far(enemy) <= 13 && this.clock >= bot.throwAt) {
			const how = (['auto', 'short', 'long'] as const).find((each) => this.clear(bot, enemy, each));
			if (how) {
				const off = () => (this.random() < BOT_AIM ? 0 : (this.random() - 0.5) * 3 * SNOW.tile);
				bot.throwAt = this.clock + 1200 + Math.floor(this.random() * 1900);
				this.launch(bot, enemy.x + off(), enemy.y + off(), how, this.clock);
				return;
			}
		}
		if (bot.path.length) return;
		// A few steps aside, or closer.
		const close = far(enemy) < 11;
		const [ex, ey] = close ? [bx, by] : this.tileOf(enemy);
		const reach = close ? 3 : 8;
		for (let tries = 0; tries < 6; tries++) {
			const tile: SnowTile = [ex + Math.round((this.random() * 2 - 1) * reach), ey + Math.round((this.random() * 2 - 1) * reach)];
			if (snowWalkable(this.arena, ...tile) && this.goTo(bot, tile)) return;
		}
	}

	private sources(): { spots: SnowTile[]; balls: number }[] {
		return [...this.arena.machines.map((thing, index) => ({ spots: snowPickSpots(this.arena, thing), balls: this.machines[index] })), ...this.arena.piles.map((thing, index) => ({ spots: snowPickSpots(this.arena, thing), balls: this.piles[index] }))];
	}

	private stockAt(x: number, y: number): number {
		return Math.max(0, ...this.sources().filter(({ spots }) => spots.some(([sx, sy]) => sx === x && sy === y)).map(({ balls }) => balls));
	}

	private nearStock(x: number, y: number): SnowTile | null {
		const far = ([sx, sy]: SnowTile) => Math.hypot(sx - x, sy - y);
		return this.sources().filter(({ balls }) => balls > 1).flatMap(({ spots }) => spots).filter((spot) => far(spot) < 9).sort((one, other) => far(one) - far(other))[0] ?? null;
	}

	/** Whether a throw gets past the blocks and trees to that player. */
	private clear(from: Fighter, to: Fighter, how: SnowThrow): boolean {
		const flight: SnowFlight = snowFlight(from.x, from.y, to.x, to.y, how);
		for (let steps = 1; steps < 60; steps++) {
			const x = from.x + flight.vx * steps;
			const y = from.y + flight.vy * steps;
			const height = snowHeight(flight, steps);
			if (height < SNOW.playerHeight && snowOverlap(x, y, SNOW.ballRadius, to.x, to.y, SNOW.playerRadius)) return true;
			if (height < 1 || height < (this.arena.height[snowIndex(snowToTile(x), snowToTile(y))] ?? 0)) return false;
			if (height < SNOW.treeHeight && this.arena.trees.some(([, tx, ty], index) => this.trees[index] < SNOW.treeHits && snowOverlap(x, y, SNOW.ballRadius, tx * SNOW.tile, ty * SNOW.tile, SNOW.treeRadius))) return false;
		}
		return false;
	}

	// ---- the end

	private finish(time: number): void {
		// Who is left alone on the ground has won, whatever the points.
		const left = [0, 1].filter((team) => this.teamOf(team).length);
		this.winner = left.length === 1 ? left[0] : this.points[0] === this.points[1] ? -1 : this.points[0] > this.points[1] ? 0 : 1;
		this.state = 'finished';
		this.balls = [];
		for (const player of this.players) player.path = [];
		this.event('end', 0, 0, 0, 0, time);
	}

	private busy(player: Fighter): boolean {
		return player.moves >= Math.max(1, ((this.clock - this.startedAt) / 60_000) * BUSY_A_MINUTE);
	}

	/** Whether a player really fought: moved about, and threw. */
	private fought(player: Fighter): boolean {
		return this.busy(player) && player.throws >= Math.max(1, Math.floor(((this.clock - this.startedAt) / 60_000) * THROWS_A_MINUTE));
	}

	/**
	 * What is to be written in the scores, each line once: who left in the middle has lost, and once the match is over
	 * how it went for the others. Not everything counts, or the scores could be had without playing:
	 * - a match that broke off before half its time counts for nobody (a friend who leaves at once gives no win);
	 * - who stood still or never threw gets nothing, nor who only had opponents like that;
	 * - a win needs another team of about their size (one player less at most).
	 */
	takeResults(): SnowResult | null {
		const players = this.quits.splice(0);
		const rivals: Record<number, number[]> = {};
		if (this.state === 'finished' && !this.recorded) {
			this.recorded = true;
			const size = (team: number) => this.lineup.filter((player) => player.team === team).length;
			const whole = this.clock - this.startedAt >= (this.endsAt - this.startedAt) / 2;
			for (const player of this.players) {
				if (player.bot || !whole || !this.lineup.includes(player) || !this.fought(player)) continue;
				const others = this.lineup.filter((other) => other.team !== player.team && (other.bot || this.fought(other)));
				if (!others.length) continue;
				players.push({ id: player.id, won: this.winner === player.team && size(player.team) <= size(1 - player.team) + 1, points: player.points, stuns: player.stuns });
				// Everybody on the other side, also who stood still among robots: a robot more does not make it another match.
				const people = this.lineup.filter((other) => other.team !== player.team && !other.bot);
				if (people.length) rivals[player.id] = people.map((other) => other.id);
			}
		}
		return players.length ? { players, rivals } : null;
	}

	// ---- what a player sees

	private event(type: SnowEvent['type'], id: number, x: number, y: number, z: number, at = this.clock): void {
		this.log.push({ seq: ++this.seq, at, type, id, x: Math.round(x), y: Math.round(y), z: Math.round(z) });
		if (this.log.length > LOG_SIZE) this.log.splice(0, this.log.length - LOG_SIZE);
	}

	summary(): SnowSummary {
		return { id: this.id, host: this.player(this.hostId())?.name ?? '', players: this.players.length, state: this.state, rules: { ...this.rules } };
	}

	show(userId: number, now: number): SnowGameView {
		const { players: _count, ...summary } = this.summary();
		return {
			...summary,
			// What is played on, also when the host has picked another for the next match.
			rules: { ...this.rules, arena: this.state === 'waiting' ? this.rules.arena : this.arena.name },
			youAreHost: this.hostId() === userId,
			endsAt: this.resting ? 0 : this.endsAt,
			tick: this.clock,
			points: [...this.points],
			winner: this.winner,
			players: [...this.players]
				.sort((one, other) => one.team - other.team || one.joined - other.joined)
				.map(({ id, name, look, bot, team, x, y, path, direction, health, balls, doing, left, thrownAt, back, points, hits, stuns }) => ({ id, name, look, bot, team, x, y, path: path.slice(0, id === userId ? 12 : SHOWN_AHEAD), direction, health, balls: id === userId ? balls : 0, doing, until: left ? this.clock + left * SNOW.stepMs : 0, thrownAt, back, points, hits, stuns })),
			balls: this.balls.map(({ id, by, at, x, y, vx, vy, life, kind }) => ({ id, by, at, x, y, vx, vy, life, kind })),
			trees: this.trees,
			machines: this.machines,
			piles: this.piles,
			log: this.log.filter((event) => now - event.at < LOG_MS)
		};
	}
}

/** The SnowStorm games of this server: who plays where, the scores of the matches that end. */
export class SnowTables {
	private readonly matches = new Map<number, SnowMatch>();
	private readonly matchOf = new Map<number, number>();
	private nextId = 1;
	/** Today's wins that counted, by winner and loser, and the matches that did. */
	private readonly winsOver = new Map<string, number>();
	private readonly matchesOver = new Map<string, number>();
	private winsDay = 0;

	constructor(
		private readonly random: () => number = Math.random,
		/** Called once for every match that ends, and for who leaves one. */
		private readonly onFinish: (players: SnowLine[]) => void = () => undefined
	) {}

	private joinable(): SnowMatch[] {
		return [...this.matches.values()].filter((match) => match.state === 'waiting' && match.players.length < SNOW.maxPlayers && match.hostId() !== 0);
	}

	/** The players (no robots) in a game that has begun, for the housekeeping. */
	playing(now: number): number {
		this.tidy(now);
		return [...this.matches.values()].filter((match) => match.state !== 'waiting' && match.state !== 'finished').reduce((sum, match) => sum + match.players.filter((player) => !player.bot).length, 0);
	}

	/** The games waiting for a player, for the Games page. */
	open(): number {
		return this.joinable().length;
	}

	view(user: SnowSeat, now: number): SnowView {
		// Seen first, so the one asking is never taken out as gone.
		this.find(user.id)?.seen(user.id, now);
		this.tidy(now);
		return { userId: user.id, now, game: this.find(user.id)?.show(user.id, now) ?? null, games: this.joinable().map((match) => match.summary()) };
	}

	act(user: SnowSeat, action: SnowAction, body: Record<string, unknown>, now: number): SnowView {
		this.find(user.id)?.seen(user.id, now);
		this.tidy(now);

		if (action === 'create' || action === 'robot') {
			this.leave(user.id, now);
			if (this.matches.size >= MAX_GAMES) throw new SnowRefusal('too_many_games');
			const match = new SnowMatch(this.nextId++, readSnowRules(body.rules, SNOW_DEFAULT_RULES), this.random);
			match.join(user, now);
			this.matches.set(match.id, match);
			this.matchOf.set(user.id, match.id);
			// Straight into a match against robots, which fill both teams up to `perTeam` players.
			if (action === 'robot') {
				const perTeam = typeof body.perTeam === 'number' && Number.isFinite(body.perTeam) ? Math.min(SNOW.perTeam, Math.max(1, Math.trunc(body.perTeam))) : 1;
				for (let count = 1; count < perTeam * 2; count++) match.addBot(user.id, now);
				match.start(user.id, now);
			}
		} else if (action === 'join') {
			const match = typeof body.gameId === 'number' ? this.matches.get(body.gameId) : undefined;
			if (!match) throw new SnowRefusal('no_table');
			if (this.matchOf.get(user.id) !== match.id) {
				if (match.state !== 'waiting') throw new SnowRefusal('already_started');
				if (match.players.length >= SNOW.maxPlayers) throw new SnowRefusal('table_full');
				this.leave(user.id, now);
				match.join(user, now);
				this.matchOf.set(user.id, match.id);
			}
		} else if (action === 'leave') this.leave(user.id, now);
		else {
			const match = this.find(user.id);
			if (!match) throw new SnowRefusal('no_table');
			if (action === 'team') match.setTeam(user.id, body.team);
			else if (action === 'rules') match.setRules(user.id, readSnowRules(body.rules, match.rules));
			else if (action === 'bot') match.addBot(user.id, now);
			else if (action === 'bot-remove') match.removeBot(user.id);
			else if (action === 'start') match.start(user.id, now);
			else if (action === 'walk') match.walk(user.id, body.x, body.y);
			else if (action === 'throw') match.throw(user.id, body, now);
			else if (action === 'make') match.make(user.id);
		}
		return this.view(user, now);
	}

	private find(userId: number): SnowMatch | undefined {
		const id = this.matchOf.get(userId);
		return id === undefined ? undefined : this.matches.get(id);
	}

	private leave(userId: number, now: number): void {
		const match = this.find(userId);
		this.matchOf.delete(userId);
		if (!match) return;
		match.advance(now);
		this.record(match, now);
		match.leave(userId, now);
		this.record(match, now);
		if (match.hostId() === 0) this.close(match);
	}

	private close(match: SnowMatch): void {
		this.matches.delete(match.id);
		for (const [userId, id] of this.matchOf) if (id === match.id) this.matchOf.delete(userId);
	}

	/** Moves every match on, takes out who has gone, closes the empty. */
	private tidy(now: number): void {
		for (const match of [...this.matches.values()]) {
			for (const player of [...match.players]) {
				if (player.bot || now - player.lastSeen <= GONE_MS) continue;
				// They left when they were last to be heard from: up to then the match is played, not after.
				this.matchOf.delete(player.id);
				match.advance(player.lastSeen + GONE_MS);
				this.record(match, now);
				match.leave(player.id, now);
			}
			match.advance(now);
			this.record(match, now);
			if (match.hostId() === 0) this.close(match);
		}
	}

	/** Passes on what counts. Against the same people a player wins a few times a day, not all day (two accounts of one player). */
	private record(match: SnowMatch, now: number): void {
		const result = match.takeResults();
		if (!result) return;
		const day = Math.floor(now / 86_400_000);
		if (day !== this.winsDay) {
			this.winsDay = day;
			this.winsOver.clear();
			this.matchesOver.clear();
		}
		const players = result.players.flatMap((player): SnowLine[] => {
			const rivals = result.rivals[player.id];
			if (!rivals) return [player];
			const pairs = rivals.map((rival) => `${player.id}:${rival}`);
			const usedUp = (counts: Map<string, number>, most: number) => pairs.every((pair) => (counts.get(pair) ?? 0) >= most);
			const count = (counts: Map<string, number>) => pairs.forEach((pair) => counts.set(pair, (counts.get(pair) ?? 0) + 1));
			if (player.won && usedUp(this.winsOver, WINS_OVER_ONE)) return [];
			// Beyond that a match not won is still one played, but gives nothing.
			if (usedUp(this.matchesOver, MATCHES_OVER_ONE)) return player.won ? [] : [{ id: player.id, won: false, points: 0 }];
			if (player.won) count(this.winsOver);
			count(this.matchesOver);
			return [player];
		});
		if (players.length) this.onFinish(players);
	}
}
