import {
	AIR,
	SPLATARENA,
	SPLATARENA_ARENAS,
	SPLATARENA_DEFAULT_RULES,
	SPLATARENA_POWERS,
	arenaSize,
	blankBoard,
	boardPoints,
	facingOf,
	makeTile,
	readSplatArenaRules,
	teamSize,
	tileLevel,
	tileOwner,
	type SplatArenaAction,
	type SplatArenaEvent,
	type SplatArenaGameView,
	type SplatArenaPower,
	type SplatArenaRules,
	type SplatArenaState,
	type SplatArenaSummary,
	type SplatArenaView
} from '#lib/games/splatArena.ts';

/**
 * Splat Arena on the server: the matches are kept in this server's memory and move on in steps of `stepMs` whenever
 * somebody asks how theirs stands (no timers). A browser only says where its player heads and when to use a
 * power-up; the bouncing, the painting, the power-ups and the robots are all decided here.
 *
 * What counts in the scores is decided here too (takeResults), so that nobody climbs them without playing: see there.
 */

export class SplatArenaRefusal extends Error {
	constructor(public readonly code: string) {
		super(code);
	}
}

export interface SplatArenaSeat {
	id: number;
	name: string;
	look: string;
}

const LOG_SIZE = 60;
const MAX_GAMES = 20;
/** A player whose browser has not asked for the game for this long has left it. */
const GONE_MS = 20_000;
/** The most a match catches up on at once: more than a player may be silent, so silence never stops the robots. */
const MAX_CATCH_UP_MS = GONE_MS + 5000;

/** Somebody who plays sends their player another way at least this often a minute; who does less stands still. */
const BUSY_A_MINUTE = 3;
/** Leaving within the first moments is no lost match. */
const LEAVE_FREE_MS = 10_000;
/** The wins a day that count against the same player. */
const WINS_OVER_ONE = 5;

const BOT_NAMES = ['Bouncy Bea', 'Captain Drip', 'Pixel Pete', 'Splotch', 'Doodle Dan', 'Inky Ivy', 'Roller Rex', 'Mucky Mo', 'Dotty Dora', 'Splashy Sam', 'Tipsy Tint', 'Brushy Ben'];
const BOT_LOOKS = ['hr-828-45.hd-180-1.ch-3215-92.lg-3023-110.sh-305-62', 'hr-515-33.hd-600-1.ch-635-73.lg-716-82.sh-735-68', 'hr-893-48.hd-180-2.ch-3030-81.lg-275-82.sh-290-91', 'hr-890-45.hd-600-1.ch-665-92.lg-720-82.sh-907-62'];

export interface Bouncer {
	userId: number;
	name: string;
	look: string;
	bot: boolean;
	joined: number;
	team: number;
	lastSeen: number;
	fromX: number;
	fromY: number;
	toX: number;
	toY: number;
	/** When the bounce under way lands, and how long it takes. */
	hopEndsAt: number;
	hopMs: number;
	facing: number;
	/** Where the player heads: a way to keep going (dx, dy), or a tile to go to. */
	headX: number;
	headY: number;
	target: { x: number; y: number } | null;
	power: SplatArenaPower | null;
	turboUntil: number;
	frozenUntil: number;
	dazedUntil: number;
	shieldUntil: number;
	/** The robot: when it uses its power-up. */
	botUseAt: number;
	/** How often the player was sent another way this match. */
	moves: number;
	/** The tiles they locked this match. */
	locks: number;
}

interface LoggedEvent extends Omit<SplatArenaEvent, 'ago'> {
	at: number;
}

const reach = (ax: number, ay: number, bx: number, by: number) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

export class SplatArenaMatch {
	readonly players: Bouncer[] = [];
	readonly log: LoggedEvent[] = [];
	state: SplatArenaState = 'waiting';
	board: number[];
	powers: { x: number; y: number; kind: SplatArenaPower }[] = [];
	phaseEndsAt = 0;
	winners: number[] = [];
	private nextPowerAt = 0;
	private clock = 0;
	private seq = 0;
	private joins = 0;
	private nextBotId = -1;
	private recorded = false;
	/** Who started this match, those who left since too. */
	private lineup: Bouncer[] = [];
	private startedAt = 0;
	/** The lost matches of who left in the middle, to be written. */
	private quits: SplatArenaLine[] = [];

	constructor(
		readonly id: number,
		public rules: SplatArenaRules,
		private readonly random: () => number = Math.random
	) {
		this.board = blankBoard(rules.arena);
	}

	/** How many tiles the arena is wide and deep. */
	private get size(): { width: number; height: number } {
		return arenaSize(this.rules.arena);
	}

	private index(x: number, y: number): number {
		return y * this.size.width + x;
	}

	// ---- the arena

	/** The players in a team. */
	private teamOf(team: number): Bouncer[] {
		return this.players.filter((player) => player.team === team);
	}

	/** The team with the fewest players, the first of them. */
	private smallestTeam(): number {
		const counts = Array.from({ length: this.rules.teams }, (_, team) => this.teamOf(team).length);
		return counts.indexOf(Math.min(...counts));
	}

	/** Goes to another team, before the match. */
	setTeam(userId: number, team: number): void {
		const player = this.player(userId);
		if (!player) throw new SplatArenaRefusal('no_table');
		if (this.state !== 'waiting' && this.state !== 'finished') throw new SplatArenaRefusal('already_started');
		if (player.team === team) return;
		if (!Number.isInteger(team) || team < 0 || team >= this.rules.teams || this.teamOf(team).length >= teamSize(this.rules.teams)) throw new SplatArenaRefusal('team_full');
		player.team = team;
	}

	join(userId: number, name: string, look: string, now: number): void {
		if (this.player(userId)) return;
		if (this.state !== 'waiting' && this.state !== 'finished') throw new SplatArenaRefusal('already_started');
		if (this.players.length >= SPLATARENA.maxPlayers) throw new SplatArenaRefusal('table_full');

		this.players.push(this.newPlayer(userId, name, look, false, now));
		this.event('join', userId, 0, now);
	}

	addBot(hostId: number, now: number): void {
		this.requireHost(hostId);
		if (this.state !== 'waiting' && this.state !== 'finished') throw new SplatArenaRefusal('already_started');
		if (this.players.length >= SPLATARENA.maxPlayers) throw new SplatArenaRefusal('table_full');

		const taken = new Set(this.players.map((player) => player.name));
		const names = BOT_NAMES.filter((name) => !taken.has(name));
		const name = names[Math.floor(this.random() * names.length)] ?? 'Robot';
		const id = this.nextBotId--;
		this.players.push(this.newPlayer(id, name, BOT_LOOKS[Math.floor(this.random() * BOT_LOOKS.length)], true, now));
		this.event('join', id, 0, now);
	}

	removeBot(hostId: number): void {
		this.requireHost(hostId);
		if (this.state !== 'waiting' && this.state !== 'finished') throw new SplatArenaRefusal('already_started');

		const robot = this.players.findLastIndex((player) => player.bot);
		if (robot < 0) throw new SplatArenaRefusal('no_bot');
		this.players.splice(robot, 1);
	}

	setRules(hostId: number, next: SplatArenaRules): void {
		this.requireHost(hostId);
		if (this.state !== 'waiting' && this.state !== 'finished') throw new SplatArenaRefusal('already_started');
		this.rules = next;
		// Another number of teams: who has no team left, or no place in it, goes to the smallest.
		const moving = this.players.filter((player) => player.team >= next.teams || this.teamOf(player.team).indexOf(player) >= teamSize(next.teams));
		for (const player of moving) player.team = -1;
		for (const player of moving) player.team = this.smallestTeam();
		this.board = blankBoard(next.arena);
	}

	leave(userId: number, now: number): void {
		const player = this.player(userId);
		if (!player) return;

		this.players.splice(this.players.indexOf(player), 1);
		this.event('leave', userId, player.team, now);

		// Away in the middle of it: lost, or everybody would leave the matches they are losing.
		if (this.state === 'playing' && !player.bot && this.clock - this.startedAt >= LEAVE_FREE_MS && this.busy(player)) this.quits.push({ id: userId, won: false, points: 0 });

		// Gone in the middle of a match: it ends when only one team is left.
		if ((this.state === 'countdown' || this.state === 'playing') && this.teamsPlaying() < 2) this.finish(now);
	}

	/** How many teams have players. */
	private teamsPlaying(): number {
		return new Set(this.players.map((player) => player.team)).size;
	}

	/** A team's first tiles: its start, then the ones near it, side by side rather than one behind the other. */
	private startTiles(team: number, dx: number, dy: number): { x: number; y: number }[] {
		const [sx, sy] = SPLATARENA_ARENAS[this.rules.arena].starts[team];
		const bounces = this.bouncesFrom(sx, sy);
		const { width } = this.size;
		return bounces
			.flatMap((far, at) => {
				const x = at % width;
				const y = Math.floor(at / width);
				return far >= 0 && this.paintable(x, y) ? [{ x, y, far: far + 2 * Math.abs((x - sx) * dx + (y - sy) * dy) }] : [];
			})
			.sort((a, b) => a.far - b.far);
	}

	seen(userId: number, now: number): void {
		const player = this.player(userId);
		// Gone too long in the middle of a match: out of it, coming back does not help.
		if (!player || ((this.state === 'countdown' || this.state === 'playing') && now - player.lastSeen > GONE_MS)) return;
		player.lastSeen = now;
	}

	start(hostId: number, now: number): void {
		this.requireHost(hostId);
		if (this.state !== 'waiting' && this.state !== 'finished') throw new SplatArenaRefusal('already_started');
		if (this.teamsPlaying() < 2) throw new SplatArenaRefusal('not_enough_players');

		this.log.length = 0;
		this.winners = [];
		this.recorded = false;
		this.clock = now;
		this.board = blankBoard(this.rules.arena);
		this.powers = [];

		const { starts } = SPLATARENA_ARENAS[this.rules.arena];
		const middle = [0, 1].map((axis) => starts.reduce((sum, start) => sum + start[axis], 0) / starts.length);
		for (let team = 0; team < this.rules.teams; team++) {
			const [x, y] = starts[team];
			// Facing the middle of the arena.
			const way = [middle[0] - x, middle[1] - y];
			const far = Math.max(...way.map(Math.abs)) * 0.6;
			const [dx, dy] = way.map((tiles) => (Math.abs(tiles) > far ? Math.sign(tiles) : 0));
			const tiles = this.startTiles(team, dx, dy);
			this.teamOf(team).forEach((player, place) => this.place(player, tiles[place], facingOf(dx, dy)));
		}

		this.lineup = [...this.players];
		this.startedAt = now + SPLATARENA.countdownMs;
		this.state = 'countdown';
		this.phaseEndsAt = now + SPLATARENA.countdownMs;
		this.event('countdown', 0, 0, now);
	}

	// ---- what a player does

	/** Keeps bouncing that way (dx, dy each -1, 0 or 1; both 0: on the spot). */
	move(userId: number, dx: number, dy: number): void {
		const player = this.playing(userId);
		const headX = Math.sign(dx);
		const headY = Math.sign(dy);
		if ((headX || headY) && (player.target || headX !== player.headX || headY !== player.headY)) player.moves++;
		player.headX = headX;
		player.headY = headY;
		player.target = null;
	}

	/** Bounces to that tile, the shortest way, and stays there. */
	goto(userId: number, x: number, y: number): void {
		const player = this.playing(userId);
		const { width, height } = this.size;
		const target = { x: Math.min(width - 1, Math.max(0, Math.trunc(x))), y: Math.min(height - 1, Math.max(0, Math.trunc(y))) };
		if (target.x !== (player.target?.x ?? player.toX) || target.y !== (player.target?.y ?? player.toY)) player.moves++;
		player.target = target;
		player.headX = player.headY = 0;
	}

	use(userId: number, now: number): void {
		const player = this.playing(userId);
		if (!player.power) throw new SplatArenaRefusal('no_power');
		if (now < player.frozenUntil) throw new SplatArenaRefusal('frozen');

		const kind = player.power;
		player.power = null;
		const x = player.toX;
		const y = player.toY;

		if (kind === 'bomb') {
			for (let dy = -SPLATARENA.bombReach; dy <= SPLATARENA.bombReach; dy++) for (let dx = -SPLATARENA.bombReach; dx <= SPLATARENA.bombReach; dx++) this.paint(player, x + dx, y + dy, now);
		} else if (kind === 'turbo') {
			player.turboUntil = now + SPLATARENA.turboMs;
		} else if (kind === 'shield') {
			player.shieldUntil = now + SPLATARENA.shieldMs;
		} else if (kind === 'freeze') {
			for (const other of this.enemies(player)) if (reach(x, y, other.toX, other.toY) <= SPLATARENA.freezeReach) other.frozenUntil = now + SPLATARENA.freezeMs;
		} else if (kind === 'gust') {
			for (const other of this.enemies(player)) {
				if (reach(x, y, other.toX, other.toY) > SPLATARENA.gustReach) continue;
				// Blown a tile further away (unless there is no tile there, or somebody), and dazed for a moment.
				let dx = Math.sign(other.toX - x);
				const dy = Math.sign(other.toY - y);
				if (!dx && !dy) dx = this.random() < 0.5 ? -1 : 1;
				const nx = other.toX + dx;
				const ny = other.toY + dy;
				other.fromX = other.toX;
				other.fromY = other.toY;
				if (this.walkable(nx, ny) && !this.occupied(nx, ny, other)) {
					other.toX = nx;
					other.toY = ny;
				}
				other.target = null;
				other.dazedUntil = now + SPLATARENA.dazeMs;
				other.hopMs = SPLATARENA.hopMs;
				other.hopEndsAt = now + SPLATARENA.hopMs;
			}
		}

		this.event('use', userId, SPLATARENA_POWERS.indexOf(kind), now);
	}

	// ---- the time

	advance(now: number): void {
		if (this.state === 'waiting' || this.state === 'finished') {
			this.clock = now;
			return;
		}

		if (now - this.clock > MAX_CATCH_UP_MS) this.clock = now - MAX_CATCH_UP_MS;

		while (this.clock + SPLATARENA.stepMs <= now) {
			const time = this.clock + SPLATARENA.stepMs;
			this.clock = time;

			if (this.state === 'countdown') {
				if (time >= this.phaseEndsAt) {
					this.state = 'playing';
					this.phaseEndsAt = time + this.rules.minutes * 60_000;
					this.nextPowerAt = time + SPLATARENA.powerEveryMs / 2;
					// Everybody lands on their own first tile on the first beat.
					for (const player of this.players) {
						player.hopMs = SPLATARENA.hopMs;
						player.hopEndsAt = time + SPLATARENA.hopMs;
					}
					this.event('go', 0, 0, time);
				}
				continue;
			}

			if (this.state !== 'playing') return;

			this.stepBots(time);
			for (const player of this.players) if (time >= player.hopEndsAt) this.land(player, time);
			this.spawnPower(time);

			if (time >= this.phaseEndsAt) this.finish(time);
		}
	}

	/** A bounce lands: the tile is painted, a power-up taken, and the next bounce begins. */
	private land(player: Bouncer, time: number): void {
		const x = player.toX;
		const y = player.toY;
		const stuck = time < player.frozenUntil || time < player.dazedUntil;

		if (!stuck) {
			this.paint(player, x, y, time);
			const found = this.powers.findIndex((power) => power.x === x && power.y === y);
			if (found >= 0 && !player.power) {
				player.power = this.powers[found].kind;
				this.powers.splice(found, 1);
				this.event('pickup', player.userId, SPLATARENA_POWERS.indexOf(player.power), time);
				if (player.bot) player.botUseAt = time + 600 + Math.floor(this.random() * 1600);
			}
		}

		if (player.bot && !stuck) this.botAim(player);

		let next = { x, y };
		if (!stuck) {
			if (player.target && player.target.x === x && player.target.y === y) player.target = null;
			const dx = player.target ? Math.sign(player.target.x - x) : player.headX;
			const dy = player.target ? Math.sign(player.target.y - y) : player.headY;
			// To a tile: a step on the way there, around the open air. Else straight on, or along an edge or past somebody.
			const ways = [
				...(player.target ? this.waysTo(player.target, x, y, dx, dy) : []),
				[dx, dy],
				[dx, 0],
				[0, dy]
			];
			for (const [mx, my] of ways) {
				if ((!mx && !my) || !this.walkable(x + mx, y + my) || this.occupied(x + mx, y + my, player)) continue;
				next = { x: x + mx, y: y + my };
				player.facing = facingOf(mx, my, player.facing);
				break;
			}
		}

		player.fromX = x;
		player.fromY = y;
		player.toX = next.x;
		player.toY = next.y;
		player.hopMs = time < player.turboUntil ? SPLATARENA.turboHopMs : SPLATARENA.hopMs;
		player.hopEndsAt = Math.max(time, player.hopEndsAt) + player.hopMs;
	}

	/** One landing on a tile: blank or another's becomes yours, yours a step deeper (locked at the third). */
	private paint(player: Bouncer, x: number, y: number, time: number): void {
		if (!this.paintable(x, y)) return;
		const at = this.index(x, y);
		const tile = this.board[at];
		const owner = tileOwner(tile);
		const level = tileLevel(tile);
		if (owner >= 0 && level >= SPLATARENA.lockAt) return;

		if (owner === player.team) {
			this.board[at] = makeTile(player.team, level + 1);
			if (level + 1 >= SPLATARENA.lockAt) {
				player.locks++;
				this.event('lock', player.userId, at, time);
			}
			return;
		}

		if (owner >= 0 && this.shielded(owner, time)) return;
		this.board[at] = makeTile(player.team, 1);
	}

	/** Whether a team's tiles are shielded: one of its players used a shield. */
	private shielded(team: number, time: number): boolean {
		return this.players.some((player) => player.team === team && time < player.shieldUntil);
	}

	private spawnPower(time: number): void {
		if (time < this.nextPowerAt) return;
		this.nextPowerAt = time + SPLATARENA.powerEveryMs;
		if (this.powers.length >= SPLATARENA.maxPowers) return;

		const { width, height } = this.size;
		for (let tries = 0; tries < 40; tries++) {
			const x = Math.floor(this.random() * width);
			const y = Math.floor(this.random() * height);
			if (!this.paintable(x, y) || this.occupied(x, y) || this.powers.some((power) => power.x === x && power.y === y)) continue;
			this.powers.push({ x, y, kind: SPLATARENA_POWERS[Math.floor(this.random() * SPLATARENA_POWERS.length)] });
			return;
		}
	}

	// ---- the robots

	/**
	 * Where a robot goes next: the tile worth the most for the way there. A locked tile is worth nothing, another's
	 * (unshielded) tile and a tile of its own one landing from locked the most, a power-up while it holds none too.
	 */
	private botAim(bot: Bouncer): void {
		let best: { x: number; y: number } | null = null;
		let bestScore = -1;
		const now = this.clock;
		const { width, height } = this.size;
		const bounces = this.bouncesFrom(bot.toX, bot.toY);
		// Team mates spread out: not to where another robot of the team is heading.
		const taken = new Set(this.teamOf(bot.team).flatMap((mate) => (mate !== bot && mate.bot && mate.target ? [this.index(mate.target.x, mate.target.y)] : [])));

		for (let y = 0; y < height; y++) {
			for (let x = 0; x < width; x++) {
				if (!this.paintable(x, y) || bounces[this.index(x, y)] < 0 || taken.has(this.index(x, y))) continue;
				const tile = this.board[this.index(x, y)];
				const owner = tileOwner(tile);
				const level = tileLevel(tile);
				let value: number;
				if (owner >= 0 && level >= SPLATARENA.lockAt) value = 0;
				else if (owner === bot.team) value = level === SPLATARENA.lockAt - 1 ? 2.4 : 1.1;
				else if (owner >= 0) value = this.shielded(owner, now) ? 0 : 2;
				else value = 1.5;
				if (!bot.power && this.powers.some((power) => power.x === x && power.y === y)) value += 2.5;
				if (value <= 0 || (this.occupied(x, y, bot) && (x !== bot.toX || y !== bot.toY))) continue;

				const score = value / (1 + bounces[this.index(x, y)] * 0.55) + this.random() * 0.35;
				if (score > bestScore) {
					bestScore = score;
					best = { x, y };
				}
			}
		}

		bot.target = best;
		bot.headX = bot.headY = 0;
	}

	/** A robot uses its power-up when it is worth it (soon enough anyway). */
	private stepBots(time: number): void {
		for (const bot of this.players) {
			if (!bot.bot || !bot.power || time < bot.botUseAt || time < bot.frozenUntil) continue;
			const near = (within: number) => this.enemies(bot).some((other) => reach(bot.toX, bot.toY, other.toX, other.toY) <= within);
			const late = time > bot.botUseAt + 3000;
			if ((bot.power === 'gust' && !near(SPLATARENA.gustReach) && !late) || (bot.power === 'freeze' && !near(SPLATARENA.freezeReach) && !late)) continue;
			this.use(bot.userId, time);
		}
	}

	// ---- the end

	private finish(time: number): void {
		const points = boardPoints(this.board);
		const teams = [...new Set(this.players.map((player) => player.team))].sort();
		const best = Math.max(0, ...teams.map((team) => points[team]));
		this.winners = best > 0 ? teams.filter((team) => points[team] === best) : [];
		this.state = 'finished';
		this.powers = [];
		this.event('end', 0, this.winners[0] ?? 0, time);
	}

	/** Whether a player really played: sent about often enough for the time played. */
	private busy(player: Bouncer): boolean {
		return player.moves >= Math.max(1, ((this.clock - this.startedAt) / 60_000) * BUSY_A_MINUTE);
	}

	/**
	 * What is to be written in the scores, each line once: who left in the middle has lost, and once the match is over
	 * how it went for the others. Not everything counts, or the scores could be had without playing:
	 * - a match that broke off before half its time counts for nobody (a friend who leaves at once gives no win);
	 * - who stood still gets nothing, nor who only had opponents who stood still;
	 * - a win needs another team of about their size (one player less at most);
	 * - the points are shared by the team as it started, so nobody gets the points of team mates who left.
	 */
	takeResults(): SplatArenaResult | null {
		const players = this.quits.splice(0);
		const rivals: Record<number, number[]> = {};

		if (this.state === 'finished' && !this.recorded) {
			this.recorded = true;
			const points = boardPoints(this.board);
			const size = (team: number) => this.lineup.filter((player) => player.team === team).length;
			const whole = this.clock - this.startedAt >= this.rules.minutes * 30_000;

			for (const player of this.players) {
				if (player.bot || !whole || !this.lineup.includes(player) || !this.busy(player)) continue;
				const others = this.lineup.filter((other) => other.team !== player.team && (other.bot || this.busy(other)));
				if (!others.length) continue;
				const biggest = Math.max(...others.map((other) => size(other.team)));
				players.push({ id: player.userId, won: this.winners.includes(player.team) && size(player.team) <= biggest + 1, points: Math.round(points[player.team] / size(player.team)), locks: player.locks });
				// Everybody of the other teams, also who stood still among robots: a robot more does not make it another match.
				const people = this.lineup.filter((other) => other.team !== player.team && !other.bot);
				if (people.length) rivals[player.userId] = people.map((other) => other.userId);
			}
		}

		return players.length ? { players, rivals } : null;
	}

	// ---- helpers

	walkable(x: number, y: number): boolean {
		const { width, height } = this.size;
		return x >= 0 && y >= 0 && x < width && y < height && this.board[this.index(x, y)] !== AIR;
	}

	/** A tile, not stairs. */
	private paintable(x: number, y: number): boolean {
		return this.walkable(x, y) && this.board[this.index(x, y)] >= 0;
	}

	/** How many bounces every tile and stair is from (x, y), going around the open air; -1: no way there. */
	private bouncesFrom(x: number, y: number): number[] {
		const bounces = new Array<number>(this.board.length).fill(-1);
		if (!this.walkable(x, y)) return bounces;
		bounces[this.index(x, y)] = 0;
		const queue: [number, number][] = [[x, y]];
		for (const [cx, cy] of queue) {
			for (let ny = cy - 1; ny <= cy + 1; ny++) {
				for (let nx = cx - 1; nx <= cx + 1; nx++) {
					if (!this.walkable(nx, ny) || bounces[this.index(nx, ny)] >= 0) continue;
					bounces[this.index(nx, ny)] = bounces[this.index(cx, cy)] + 1;
					queue.push([nx, ny]);
				}
			}
		}
		return bounces;
	}

	/** The steps from (x, y) that bring `target` a bounce nearer, the one straight at it (dx, dy) first. */
	private waysTo(target: { x: number; y: number }, x: number, y: number, dx: number, dy: number): number[][] {
		const bounces = this.bouncesFrom(target.x, target.y);
		const here = bounces[this.index(x, y)];
		const ways: number[][] = [];
		for (let my = -1; my <= 1; my++) for (let mx = -1; mx <= 1; mx++) if (this.walkable(x + mx, y + my) && here > 0 && bounces[this.index(x + mx, y + my)] === here - 1) ways.push([mx, my]);
		const off = ([mx, my]: number[]) => Math.abs(mx - dx) + Math.abs(my - dy);
		return ways.sort((a, b) => off(a) - off(b));
	}

	/** Whether somebody (but `except`) stands on that tile or is on the way to it. */
	private occupied(x: number, y: number, except?: Bouncer): boolean {
		return this.players.some((player) => player !== except && ((player.toX === x && player.toY === y) || (player.fromX === x && player.fromY === y && this.clock < player.hopEndsAt - player.hopMs / 2)));
	}

	/** The players of the other teams. */
	private enemies(player: Bouncer): Bouncer[] {
		return this.players.filter((other) => other.team !== player.team);
	}

	private newPlayer(userId: number, name: string, look: string, bot: boolean, now: number): Bouncer {
		return { userId, name, look, bot, joined: ++this.joins, team: this.smallestTeam(), lastSeen: now, fromX: 0, fromY: 0, toX: 0, toY: 0, hopEndsAt: 0, hopMs: SPLATARENA.hopMs, facing: 2, headX: 0, headY: 0, target: null, power: null, turboUntil: 0, frozenUntil: 0, dazedUntil: 0, shieldUntil: 0, botUseAt: 0, moves: 0, locks: 0 };
	}

	/** Puts a player on their first tile, with nothing going on. */
	private place(player: Bouncer, { x, y }: { x: number; y: number }, facing: number): void {
		Object.assign(player, { fromX: x, fromY: y, toX: x, toY: y, headX: 0, headY: 0, target: null, power: null, turboUntil: 0, frozenUntil: 0, dazedUntil: 0, shieldUntil: 0, botUseAt: 0, moves: 0, locks: 0, facing });
	}

	private playing(userId: number): Bouncer {
		const player = this.player(userId);
		if (!player) throw new SplatArenaRefusal('no_table');
		if (this.state !== 'playing') throw new SplatArenaRefusal('not_started');
		return player;
	}

	private requireHost(userId: number): void {
		if (this.hostId() !== userId) throw new SplatArenaRefusal('not_host');
	}

	private event(type: SplatArenaEvent['type'], userId: number, a: number, at: number): void {
		this.log.push({ seq: ++this.seq, at, type, userId, a });
		if (this.log.length > LOG_SIZE) this.log.splice(0, this.log.length - LOG_SIZE);
	}

	player(userId: number): Bouncer | undefined {
		return this.players.find((player) => player.userId === userId);
	}

	/** The host: the first player who came and is still here (robots never host). */
	hostId(): number {
		let host: Bouncer | null = null;
		for (const player of this.players) if (!player.bot && (!host || player.joined < host.joined)) host = player;
		return host?.userId ?? 0;
	}

	// ---- what a player sees

	summary(): SplatArenaSummary {
		return { id: this.id, host: this.player(this.hostId())?.name ?? '', players: this.players.length, state: this.state, rules: { ...this.rules } };
	}

	show(userId: number, now: number): SplatArenaGameView {
		const { players: _count, ...summary } = this.summary();
		const points = boardPoints(this.board);
		const left = (until: number) => Math.max(0, until - now);
		return {
			...summary,
			youAreHost: this.hostId() === userId,
			timeLeft: this.state === 'countdown' || this.state === 'playing' ? left(this.phaseEndsAt) : 0,
			winners: [...this.winners],
			board: [...this.board],
			powers: this.powers.map((power) => ({ ...power })),
			players: [...this.players]
				.sort((a, b) => a.team - b.team || a.joined - b.joined)
				.map((player) => ({
					userId: player.userId,
					name: player.name,
					look: player.look,
					bot: player.bot,
					you: player.userId === userId,
					team: player.team,
					points: points[player.team],
					fromX: player.fromX,
					fromY: player.fromY,
					toX: player.toX,
					toY: player.toY,
					hopLeft: this.state === 'playing' ? left(player.hopEndsAt) : 0,
					hopMs: player.hopMs,
					facing: player.facing,
					power: player.power,
					turboLeft: left(player.turboUntil),
					frozenLeft: left(player.frozenUntil),
					dazedLeft: left(player.dazedUntil),
					shieldLeft: left(player.shieldUntil)
				})),
			log: this.log.map(({ at, ...event }) => ({ ...event, ago: Math.max(0, now - at) }))
		};
	}
}

/** A human player's match: whether their team won, and their share of its points (so a big team does not count more). */
export interface SplatArenaLine {
	id: number;
	won: boolean;
	points: number;
	/** The tiles they locked; only of who played the match to its end (it counts for the achievements). */
	locks?: number;
}

export interface SplatArenaResult {
	players: SplatArenaLine[];
	/** Of who played against people (among robots or not): those people. */
	rivals: Record<number, number[]>;
}

/** The Splat Arena games of this server: who plays where, the scores of the matches that end. */
export class SplatArenaTables {
	private readonly matches = new Map<number, SplatArenaMatch>();
	private readonly matchOf = new Map<number, number>();
	private nextId = 1;
	/** Today's wins that counted, by winner and loser. */
	private readonly winsOver = new Map<string, number>();
	private winsDay = 0;

	constructor(
		private readonly random: () => number = Math.random,
		/** Called once for every match that ends. */
		public onFinish: (result: SplatArenaResult) => void = () => undefined
	) {}

	/** The players (no robots) in a game that has begun, for the housekeeping. */
	playing(now: number): number {
		this.tidy(now);
		return [...this.matches.values()].filter((match) => match.state !== 'waiting' && match.state !== 'finished').reduce((sum, match) => sum + match.players.filter((player) => !player.bot).length, 0);
	}

	/** The games waiting for a player, for the Games page. */
	open(): number {
		return [...this.matches.values()].filter((match) => match.state === 'waiting' && match.players.length < SPLATARENA.maxPlayers).length;
	}

	view(user: SplatArenaSeat, now: number): SplatArenaView {
		// Seen first, so the one asking is never taken out as gone.
		this.find(user.id)?.seen(user.id, now);
		this.tidy(now);
		const match = this.find(user.id);

		if (match) {
			match.advance(now);
			this.record(match, now);
		}

		return {
			userId: user.id,
			now,
			game: match ? match.show(user.id, now) : null,
			// Only the games a player could join.
			games: [...this.matches.values()].filter((each) => each.state === 'waiting' && each.players.length < SPLATARENA.maxPlayers && each.hostId() !== 0).map((each) => each.summary())
		};
	}

	act(user: SplatArenaSeat, action: SplatArenaAction, body: { gameId?: unknown; rules?: unknown; perTeam?: unknown; team?: unknown; dx?: unknown; dy?: unknown; x?: unknown; y?: unknown }, now: number): SplatArenaView {
		this.find(user.id)?.seen(user.id, now);
		this.tidy(now);

		if (action === 'create' || action === 'robot') {
			this.leave(user.id, now);
			if (this.matches.size >= MAX_GAMES) throw new SplatArenaRefusal('too_many_games');
			const match = new SplatArenaMatch(this.nextId++, readSplatArenaRules(body.rules, SPLATARENA_DEFAULT_RULES), this.random);
			match.join(user.id, user.name, user.look, now);
			this.matches.set(match.id, match);
			this.matchOf.set(user.id, match.id);
			// Straight into a match against robots, which fill every team up to `perTeam` players.
			if (action === 'robot') {
				const perTeam = typeof body.perTeam === 'number' && Number.isFinite(body.perTeam) ? Math.min(teamSize(match.rules.teams), Math.max(1, Math.trunc(body.perTeam))) : 1;
				for (let count = 1; count < perTeam * match.rules.teams; count++) match.addBot(user.id, now);
				match.start(user.id, now);
			}
		} else if (action === 'join') {
			const match = typeof body.gameId === 'number' ? this.matches.get(body.gameId) : undefined;
			if (!match) throw new SplatArenaRefusal('no_table');
			if (this.matchOf.get(user.id) !== match.id) {
				if (match.state !== 'waiting') throw new SplatArenaRefusal('already_started');
				if (match.players.length >= SPLATARENA.maxPlayers) throw new SplatArenaRefusal('table_full');
				this.leave(user.id, now);
				match.join(user.id, user.name, user.look, now);
				this.matchOf.set(user.id, match.id);
			}
		} else if (action === 'leave') {
			this.leave(user.id, now);
		} else {
			const match = this.find(user.id);
			if (!match) throw new SplatArenaRefusal('no_table');
			match.advance(now);
			// Before the action: nothing done after the end changes how it ended.
			this.record(match, now);

			const number = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
			if (action === 'team') match.setTeam(user.id, number(body.team));
			else if (action === 'rules') match.setRules(user.id, readSplatArenaRules(body.rules, match.rules));
			else if (action === 'bot') match.addBot(user.id, now);
			else if (action === 'bot-remove') match.removeBot(user.id);
			else if (action === 'start') match.start(user.id, now);
			else if (action === 'move') match.move(user.id, number(body.dx), number(body.dy));
			else if (action === 'goto') match.goto(user.id, number(body.x), number(body.y));
			else if (action === 'use') match.use(user.id, now);

			this.record(match, now);
		}

		return this.view(user, now);
	}

	private find(userId: number): SplatArenaMatch | undefined {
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

	private close(match: SplatArenaMatch): void {
		this.matches.delete(match.id);
		for (const [userId, id] of this.matchOf) if (id === match.id) this.matchOf.delete(userId);
	}

	/** Moves every match on (robots play on while their humans look away), takes out who has gone, closes the empty. */
	private tidy(now: number): void {
		for (const match of [...this.matches.values()]) {
			for (const player of [...match.players]) {
				if (!player.bot && now - player.lastSeen > GONE_MS) {
					// It left when it was last to be heard from: up to then the match is played, not after.
					this.matchOf.delete(player.userId);
					match.advance(player.lastSeen + GONE_MS);
					this.record(match, now);
					match.leave(player.userId, now);
				}
			}

			match.advance(now);
			this.record(match, now);

			if (match.hostId() === 0) this.close(match);
		}
	}

	/** Passes on what counts. Against the same people a player wins a few times a day, not all day (two accounts of one player). */
	private record(match: SplatArenaMatch, now: number): void {
		const result = match.takeResults();
		if (!result) return;

		const day = Math.floor(now / 86_400_000);
		if (day !== this.winsDay) {
			this.winsDay = day;
			this.winsOver.clear();
		}

		const players = result.players.filter((player) => {
			const rivals = result.rivals[player.id];
			if (!player.won || !rivals) return true;
			const pairs = rivals.map((rival) => `${player.id}:${rival}`);
			if (pairs.every((pair) => (this.winsOver.get(pair) ?? 0) >= WINS_OVER_ONE)) return false;
			for (const pair of pairs) this.winsOver.set(pair, (this.winsOver.get(pair) ?? 0) + 1);
			return true;
		});
		if (players.length) this.onFinish({ ...result, players });
	}
}
