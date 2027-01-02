import { BIG_PARACHUTE, FASTFOOD, FASTFOOD_DEFAULT_RULES, MISSILE, SHIELD, readFastFoodRules, type FastFoodAction, type FastFoodEvent, type FastFoodGameView, type FastFoodPhase, type FastFoodRules, type FastFoodState, type FastFoodSummary, type FastFoodView } from '#lib/games/fastFood.ts';

/**
 * Fast Food on the server, ported from Polaris (FastFoodMatch, FastFoodManager): the games are kept in this server's
 * memory and move on in the game's own 10 ms steps whenever somebody asks how theirs stands (no timers). A browser
 * only says "drop", "open (when I saw it)" or "use my power"; everything else is decided here.
 */

export class FastFoodRefusal extends Error {
	constructor(public readonly code: string) {
		super(code);
	}
}

export interface FastFoodSeat {
	id: number;
	name: string;
	look: string;
}

const LOG_SIZE = 60;
const MAX_GAMES = 10;
/** A player whose browser has not asked for the game for this long has left it. */
const GONE_MS = 20_000;
/** The most a game catches up on at once: more than a player may be silent, so silence never stops the game. */
const MAX_CATCH_UP_MS = GONE_MS + 5000;
/** Leaving within the first moments is no lost game. */
const LEAVE_FREE_MS = 10_000;

const BOT_NAMES = ['Granny Lasagna', 'Chef Toast', 'Crumble', 'Pistachio', 'Waffle'];
const BOT_LOOKS = [
	'hr-828-45.hd-180-1.ch-3215-92.lg-3023-110.sh-305-62',
	'hr-515-33.hd-600-1.ch-635-73.lg-716-82.sh-735-68',
	'hr-893-48.hd-180-2.ch-3030-81.lg-275-82.sh-290-91',
	'hr-890-45.hd-600-1.ch-665-92.lg-720-82.sh-907-62',
	'hr-170-42.hd-190-8.ch-215-66.lg-280-110.sh-300-64'
];

/** A plate: its food, where it is, and the moments that decide its fall. */
export interface Plate {
	id: number;
	food: number;
	phase: FastFoodPhase;
	readyAt: number;
	falseStart: boolean;
	releasedAt: number;
	chuteAt: number;
	brokenAt: number;
	big: boolean;
	shield: boolean;
	endedAt: number;
	/** The fall simulated so far (reset when the moments change). */
	simAt: number;
	y: number;
	v: number;
	impactAt: number;
	impactSpeed: number;
}

/** A player at their table; a robot has a negative id. */
export interface Player {
	userId: number;
	name: string;
	look: string;
	bot: boolean;
	joined: number;
	seat: number;
	stars: number;
	held: number;
	plate: Plate | null;
	/** The plates dropped this game: who drops none only stands there. */
	drops: number;
	lastSeen: number;
	/** A robot's plans for its plate. */
	botDropAt: number;
	botMargin: number;
	botPowerAt: number;
}

interface Missile {
	from: number;
	to: number;
	plateId: number;
	hitAt: number;
}

interface LoggedEvent extends Omit<FastFoodEvent, 'ago'> {
	at: number;
}

const inAir = (plate: Plate) => plate.phase === 'falling' || plate.phase === 'chute' || plate.phase === 'broken';
const ended = (plate: Plate) => plate.phase === 'landed' || plate.phase === 'crashed';

const resetFall = (plate: Plate) => {
	plate.simAt = -1;
	plate.y = 1;
	plate.v = 0;
	plate.impactAt = -1;
};

/** Runs a plate's fall up to `until` (from where it was simulated, or from its drop). */
export const flyPlate = (plate: Plate, until: number): void => {
	if (plate.releasedAt < 0) return;

	if (plate.simAt < 0) {
		plate.simAt = plate.releasedAt;
		plate.y = 1;
		plate.v = 0;
		plate.impactAt = -1;
	}

	const food = FASTFOOD.foods[plate.food];
	const dt = FASTFOOD.stepMs / 1000;

	while (plate.impactAt < 0 && plate.simAt + FASTFOOD.stepMs <= until) {
		const t = plate.simAt;
		const chute = plate.chuteAt >= 0 && plate.chuteAt <= t && (plate.brokenAt < 0 || t < plate.brokenAt);

		if (chute) plate.v = Math.max(plate.v - food.brake * (plate.big ? FASTFOOD.bigBrake : 1) * dt, plate.big ? FASTFOOD.bigTerminal : food.terminal);
		else plate.v += food.gravity * dt;

		plate.y -= plate.v * dt;
		plate.simAt = t + FASTFOOD.stepMs;

		if (plate.y <= 0) {
			plate.y = 0;
			plate.impactAt = plate.simAt;
			plate.impactSpeed = plate.v;
		}
	}
};

/** One game of Fast Food. Time goes by when somebody asks (`advance`), so the rules run the same in the tests. */
export class FastFoodMatch {
	readonly players: Player[] = [];
	readonly missiles: Missile[] = [];
	readonly log: LoggedEvent[] = [];
	state: FastFoodState = 'waiting';
	phaseEndsAt = 0;
	finishedAt = 0;
	winners: number[] = [];
	/** Who left in the middle of it: lost. */
	private quits: FastFoodResult['players'] = [];
	private startedAt = 0;
	private clock = 0;
	private seq = 0;
	private joins = 0;
	private nextPlateId = 1;
	private nextBotId = -1;
	private recorded = false;

	constructor(
		readonly id: number,
		public rules: FastFoodRules,
		private readonly random: () => number = Math.random
	) {}

	private int(bound: number): number {
		return Math.floor(this.random() * bound);
	}

	// ---- the tables

	join(userId: number, name: string, look: string, now: number): void {
		if (this.player(userId)) return;
		if (this.state === 'countdown' || this.state === 'playing') throw new FastFoodRefusal('already_started');
		if (this.players.length >= this.rules.tables) throw new FastFoodRefusal('table_full');

		this.players.push(this.newPlayer(userId, name, look, false, now));
		this.event('join', userId, 0, 0, 0, now);
	}

	addBot(hostId: number, now: number): void {
		this.requireHost(hostId);
		if (!this.rules.bots) throw new FastFoodRefusal('no_bots');
		if (this.state === 'countdown' || this.state === 'playing') throw new FastFoodRefusal('already_started');
		if (this.players.length >= this.rules.tables) throw new FastFoodRefusal('table_full');

		const name = BOT_NAMES.find((candidate) => !this.players.some((player) => player.name === candidate));
		if (!name) throw new FastFoodRefusal('table_full');

		const id = this.nextBotId--;
		this.players.push(this.newPlayer(id, name, BOT_LOOKS[this.int(BOT_LOOKS.length)], true, now));
		this.event('join', id, 0, 0, 0, now);
	}

	removeBot(hostId: number): void {
		this.requireHost(hostId);
		if (this.state === 'countdown' || this.state === 'playing') throw new FastFoodRefusal('already_started');

		for (let index = this.players.length - 1; index >= 0; index--) {
			if (this.players[index].bot) {
				this.players.splice(index, 1);
				return;
			}
		}

		throw new FastFoodRefusal('no_bot');
	}

	setRules(hostId: number, next: FastFoodRules): void {
		this.requireHost(hostId);
		if (this.state === 'countdown' || this.state === 'playing') throw new FastFoodRefusal('already_started');

		this.rules = next;
		if (!next.bots) this.players.splice(0, this.players.length, ...this.players.filter((player) => !player.bot));

		// Fewer tables: the last robots go, then the last to come.
		while (this.players.length > next.tables) {
			const robots = this.players.filter((player) => player.bot);
			const gone = robots.length ? robots[robots.length - 1] : this.players[this.players.length - 1];
			this.players.splice(this.players.indexOf(gone), 1);
		}

		for (const player of this.players) if (player.seat >= next.tables) player.seat = -1;
		for (const player of this.players) if (player.seat < 0) player.seat = this.freeSeat();

		this.state = 'waiting';
	}

	leave(userId: number, now: number): void {
		const player = this.player(userId);
		if (!player) return;

		this.players.splice(this.players.indexOf(player), 1);
		this.event('leave', userId, player.seat, 0, 0, now);

		// Away in the middle of it: lost, or everybody would leave the games they are losing.
		if (this.state === 'playing' && !player.bot && player.drops > 0 && this.clock - this.startedAt >= LEAVE_FREE_MS) this.quits.push({ id: userId, won: false, stars: 0 });

		// The game goes on for whoever stays, robots too; nobody left: it ends.
		if (this.state === 'playing' && this.players.length === 0) this.finish(now);
	}

	seen(userId: number, now: number): void {
		const player = this.player(userId);
		if (player) player.lastSeen = now;
	}

	start(hostId: number, now: number): void {
		this.requireHost(hostId);
		if (this.state === 'countdown' || this.state === 'playing') throw new FastFoodRefusal('already_started');
		if (this.players.length < 2) throw new FastFoodRefusal('not_enough_players');

		this.log.length = 0;
		this.missiles.length = 0;
		this.winners = [];
		this.recorded = false;
		this.clock = now;

		for (const player of this.players) {
			player.stars = 0;
			player.held = 0;
			player.drops = 0;
			player.botPowerAt = -1;
			this.newPlate(player, now + FASTFOOD.countdownMs);
		}

		this.state = 'countdown';
		this.phaseEndsAt = now + FASTFOOD.countdownMs;
		this.event('countdown', 0, 0, 0, 0, now);
	}

	// ---- what a player does

	/** Drops the plate (before the start: a false start, the plate falls empty). */
	drop(userId: number, now: number): void {
		const player = this.playing(userId);
		const plate = player.plate;

		if (!plate || plate.phase !== 'hanging') throw new FastFoodRefusal('no_plate');

		if (this.state === 'countdown') plate.falseStart = true;
		else if (plate.readyAt > now) throw new FastFoodRefusal('not_ready');

		this.release(player, plate, now);
	}

	/**
	 * Opens the parachute when the player saw it open: `elapsedMs` after the plate was dropped, as their screen counted,
	 * taken if it is at most `lagMs` before now (a negative `elapsedMs`: now).
	 */
	chute(userId: number, elapsedMs: number, now: number): void {
		const player = this.playing(userId);
		const plate = player.plate;

		if (!plate || plate.phase !== 'falling' || plate.falseStart) throw new FastFoodRefusal('no_plate');

		const elapsed = now - plate.releasedAt;
		const claimed = elapsedMs < 0 ? elapsed : Math.max(Math.max(0, elapsed - FASTFOOD.lagMs), Math.min(elapsed, elapsedMs));
		const at = plate.releasedAt + Math.floor(claimed / FASTFOOD.stepMs) * FASTFOOD.stepMs;

		if (plate.brokenAt >= 0 && plate.brokenAt <= at) throw new FastFoodRefusal('chute_broken');

		// Already on the table at that moment: too late.
		flyPlate(plate, at);
		if (plate.impactAt >= 0 && plate.impactAt <= at) throw new FastFoodRefusal('too_late');

		plate.chuteAt = at;
		resetFall(plate);
		flyPlate(plate, now);
		plate.phase = plate.brokenAt >= 0 && plate.brokenAt <= now ? 'broken' : 'chute';
		this.event('chute', userId, plate.id, plate.big ? 1 : 0, 0, now);
	}

	/** Uses the power-up held. */
	usePower(userId: number, now: number): void {
		const player = this.playing(userId);

		if (this.state !== 'playing') throw new FastFoodRefusal('not_started');
		if (player.held === 0) throw new FastFoodRefusal('no_power');

		const plate = player.plate;

		if (player.held === MISSILE) {
			const target = this.missileTarget(player);
			if (!target?.plate) throw new FastFoodRefusal('no_target');

			this.missiles.push({ from: player.userId, to: target.userId, plateId: target.plate.id, hitAt: now + FASTFOOD.missileMs });
			this.event('missile', player.userId, target.userId, target.plate.id, FASTFOOD.missileMs, now);
		} else if (player.held === SHIELD) {
			if (!plate || ended(plate) || plate.shield) throw new FastFoodRefusal('no_plate');
			plate.shield = true;
		} else if (player.held === BIG_PARACHUTE) {
			if (!plate || !(plate.phase === 'hanging' || plate.phase === 'falling') || plate.big) throw new FastFoodRefusal('no_plate');
			plate.big = true;
		} else {
			throw new FastFoodRefusal('no_power');
		}

		this.event('power', player.userId, player.held, plate?.id ?? 0, 0, now);
		player.held = 0;
	}

	/** The missile goes for the player in the lead whose plate is in the air. */
	private missileTarget(from: Player): Player | null {
		let best: Player | null = null;

		for (const player of this.players) {
			if (player === from || !player.plate || !inAir(player.plate) || player.plate.impactAt >= 0) continue;
			if (!best || player.stars > best.stars || (player.stars === best.stars && player.plate.y < best.plate!.y)) best = player;
		}

		return best;
	}

	// ---- the time

	advance(now: number): void {
		if (this.state === 'waiting' || this.state === 'finished') {
			this.clock = now;
			return;
		}

		if (now - this.clock > MAX_CATCH_UP_MS) this.clock = now - MAX_CATCH_UP_MS;

		while (this.clock + FASTFOOD.stepMs <= now) {
			const time = this.clock + FASTFOOD.stepMs;
			this.clock = time;

			if (this.state === 'countdown') {
				this.stepPlates(time);

				if (time >= this.phaseEndsAt) {
					this.state = 'playing';
					this.startedAt = time;
					this.phaseEndsAt = time + FASTFOOD.gameMs;
					this.event('go', 0, 0, 0, 0, time);
				}

				continue;
			}

			if (this.state !== 'playing') return;

			this.stepMissiles(time);
			this.stepPlates(time);
			this.stepBots(time);

			if (this.state !== 'playing') return;

			if (time >= this.phaseEndsAt) {
				this.finish(time);
				return;
			}
		}
	}

	private stepPlates(time: number): void {
		for (const player of [...this.players]) {
			const plate = player.plate;
			if (!plate) continue;

			if (ended(plate)) {
				if (this.state === 'playing' && time >= plate.endedAt + this.timerFor(plate)) this.newPlate(player, time);
				continue;
			}

			if (!inAir(plate)) continue;

			flyPlate(plate, time);

			if (plate.brokenAt >= 0 && plate.brokenAt <= time) plate.phase = 'broken';
			else if (plate.chuteAt >= 0 && plate.chuteAt <= time) plate.phase = 'chute';

			if (plate.impactAt >= 0 && time >= plate.impactAt + FASTFOOD.lagMs) this.decide(player, plate, time);
		}
	}

	private timerFor(plate: Plate): number {
		return plate.falseStart ? FASTFOOD.plateTimerMs + FASTFOOD.falseStartPenaltyMs : FASTFOOD.plateTimerMs;
	}

	private decide(player: Player, plate: Plate, time: number): void {
		plate.endedAt = time;
		plate.y = 0;
		plate.v = 0;

		if (!plate.falseStart && plate.impactSpeed <= FASTFOOD.safeSpeed + 1e-9) {
			plate.phase = 'landed';
			player.stars++;
			this.event('land', player.userId, plate.id, player.stars, plate.food, time);

			if (this.rules.powers && player.held === 0 && this.random() < FASTFOOD.powerChance) {
				player.held = 1 + this.int(3);
				player.botPowerAt = -1;
				this.event('powerup', player.userId, player.held, 0, 0, time);
			}

			if (player.stars >= this.rules.plates) {
				this.winners = [player.userId];
				this.finish(time);
			}
		} else {
			plate.phase = 'crashed';
			this.event(plate.falseStart ? 'falsestart' : 'crash', player.userId, plate.id, plate.food, 0, time);
		}
	}

	private stepMissiles(time: number): void {
		for (const missile of [...this.missiles]) {
			if (missile.hitAt > time) continue;

			this.missiles.splice(this.missiles.indexOf(missile), 1);

			const plate = this.player(missile.to)?.plate;
			if (!plate || plate.id !== missile.plateId || !inAir(plate) || plate.brokenAt >= 0) continue;

			flyPlate(plate, time);
			if (plate.impactAt >= 0 && plate.impactAt <= time) continue;

			if (plate.shield) {
				plate.shield = false;
				this.event('hit', missile.to, plate.id, 1, missile.from, time);
			} else {
				plate.brokenAt = time;
				plate.phase = 'broken';
				this.event('hit', missile.to, plate.id, 0, missile.from, time);
			}
		}
	}

	private newPlate(player: Player, readyAt: number): void {
		player.plate = {
			id: this.nextPlateId++,
			food: this.int(FASTFOOD.foods.length),
			phase: 'hanging',
			readyAt,
			falseStart: false,
			releasedAt: -1,
			chuteAt: -1,
			brokenAt: -1,
			big: false,
			shield: false,
			endedAt: -1,
			simAt: -1,
			y: 1,
			v: 0,
			impactAt: -1,
			impactSpeed: 0
		};

		if (player.bot) {
			player.botDropAt = readyAt + 250 + this.int(650);
			// How much higher than needed the robot opens: mostly safe, now and then too late.
			player.botMargin = this.random() < 0.1 ? -0.04 + this.random() * 0.04 : 0.02 + this.random() * 0.2;
		}
	}

	private release(player: Player, plate: Plate, now: number): void {
		player.drops++;
		plate.releasedAt = now;
		plate.phase = 'falling';
		resetFall(plate);
		this.event('drop', player.userId, plate.id, plate.food, plate.falseStart ? 1 : 0, now);
	}

	// ---- the robots

	private stepBots(time: number): void {
		for (const player of this.players) {
			const plate = player.plate;
			if (!player.bot || !plate) continue;

			if (plate.phase === 'hanging' && time >= plate.readyAt && time >= player.botDropAt) {
				if (player.held === BIG_PARACHUTE || player.held === SHIELD) this.usePower(player.userId, time);
				this.release(player, plate, time);
				continue;
			}

			if (plate.phase === 'falling' && plate.impactAt < 0) {
				const brake = FASTFOOD.foods[plate.food].brake * (plate.big ? FASTFOOD.bigBrake : 1);
				const need = Math.max(0, (plate.v * plate.v - FASTFOOD.safeSpeed * FASTFOOD.safeSpeed) / (2 * brake));

				if (plate.y <= need + player.botMargin) this.chute(player.userId, time - plate.releasedAt, time);
			}

			if (player.held === MISSILE) {
				if (player.botPowerAt < 0) player.botPowerAt = time + 500 + this.int(3000);
				if (time >= player.botPowerAt && this.missileTarget(player)) this.usePower(player.userId, time);
			}
		}
	}

	// ---- the end

	private finish(time: number): void {
		this.state = 'finished';
		this.finishedAt = time;
		this.missiles.length = 0;

		if (this.winners.length === 0 && this.players.length) {
			const best = Math.max(...this.players.map((player) => player.stars));
			this.winners = best > 0 ? this.players.filter((player) => player.stars === best).map((player) => player.userId) : [];
		}

		this.event('end', this.winners[0] ?? 0, 0, 0, 0, time);
	}

	/** What is to be written in the scores, each line once: who left in the middle has lost, and how a finished game went for the others. */
	takeResults(): FastFoodResult | null {
		const players = this.quits.splice(0);
		if (this.takeRecord()) for (const player of this.players) if (!player.bot) players.push({ id: player.userId, won: this.winners.includes(player.userId), stars: player.stars });
		return players.length ? { players } : null;
	}

	/** True once for a finished game: its scores are to be written. */
	takeRecord(): boolean {
		if (this.state !== 'finished' || this.recorded) return false;
		this.recorded = true;
		return true;
	}

	// ---- helpers

	private newPlayer(userId: number, name: string, look: string, bot: boolean, now: number): Player {
		return { userId, name, look, bot, joined: ++this.joins, seat: this.freeSeat(), stars: 0, held: 0, plate: null, drops: 0, lastSeen: now, botDropAt: -1, botMargin: 0, botPowerAt: -1 };
	}

	private freeSeat(): number {
		for (let seat = 0; seat < this.rules.tables; seat++) if (!this.players.some((player) => player.seat === seat)) return seat;
		throw new FastFoodRefusal('table_full');
	}

	private playing(userId: number): Player {
		const player = this.player(userId);
		if (!player) throw new FastFoodRefusal('no_table');
		if (this.state !== 'countdown' && this.state !== 'playing') throw new FastFoodRefusal('not_started');
		return player;
	}

	private requireHost(userId: number): void {
		if (this.hostId() !== userId) throw new FastFoodRefusal('not_host');
	}

	private event(type: FastFoodEvent['type'], userId: number, a: number, b: number, c: number, at: number): void {
		this.log.push({ seq: ++this.seq, at, type, userId, a, b, c });
		if (this.log.length > LOG_SIZE) this.log.splice(0, this.log.length - LOG_SIZE);
	}

	player(userId: number): Player | undefined {
		return this.players.find((player) => player.userId === userId);
	}

	/** The host: the first player who came and is still here (robots never host). */
	hostId(): number {
		let host: Player | null = null;
		for (const player of this.players) if (!player.bot && (!host || player.joined < host.joined)) host = player;
		return host?.userId ?? 0;
	}

	// ---- what a player sees

	summary(): FastFoodSummary {
		return { id: this.id, host: this.player(this.hostId())?.name ?? '', players: this.players.length, maxPlayers: this.rules.tables, state: this.state, rules: { ...this.rules } };
	}

	show(userId: number, now: number): FastFoodGameView {
		const { players: _count, ...summary } = this.summary();
		return {
			...summary,
			youAreHost: this.hostId() === userId,
			timeLeft: this.state === 'countdown' || this.state === 'playing' ? Math.max(0, this.phaseEndsAt - now) : 0,
			winners: [...this.winners],
			players: this.players.map((player) => {
				const plate = player.plate;
				return {
					userId: player.userId,
					name: player.name,
					look: player.look,
					bot: player.bot,
					you: player.userId === userId,
					seat: player.seat,
					stars: player.stars,
					held: player.held,
					plate: plate && {
						id: plate.id,
						food: plate.food,
						phase: plate.phase,
						y: plate.y,
						v: plate.v,
						ago: plate.simAt < 0 ? 0 : Math.max(0, now - plate.simAt),
						elapsed: plate.releasedAt < 0 ? -1 : now - plate.releasedAt,
						big: plate.big,
						shield: plate.shield,
						falseStart: plate.falseStart,
						touched: plate.impactAt >= 0,
						speed: plate.impactAt >= 0 ? plate.impactSpeed : plate.v,
						readyIn: Math.max(0, plate.readyAt - now),
						endedAgo: plate.endedAt < 0 ? -1 : now - plate.endedAt
					}
				};
			}),
			missiles: this.missiles.map((missile) => ({ from: missile.from, to: missile.to, hitIn: Math.max(0, missile.hitAt - now) })),
			log: this.log.map(({ at, ...event }) => ({ ...event, ago: Math.max(0, now - at) }))
		};
	}
}

export interface FastFoodResult {
	/** The human players: whether they won and the stars they served. */
	players: { id: number; won: boolean; stars: number }[];
}

/** The Fast Food games of this server (FastFoodManager): who plays where, the scores of the games that end. */
export class FastFoodTables {
	private readonly matches = new Map<number, FastFoodMatch>();
	private readonly matchOf = new Map<number, number>();
	private nextId = 1;

	constructor(
		private readonly random: () => number = Math.random,
		/** Called once for every game that ends, and for who leaves one. */
		public onFinish: (result: FastFoodResult) => void = () => undefined
	) {}

	/** The players (no robots) in a game that has begun, for the housekeeping. */
	playing(now: number): number {
		this.tidy(now);
		return [...this.matches.values()].filter((match) => match.state !== 'waiting' && match.state !== 'finished').reduce((sum, match) => sum + match.players.filter((player) => !player.bot).length, 0);
	}

	/** The games waiting for players, for the Games page. */
	open(): number {
		return [...this.matches.values()].filter((match) => match.state === 'waiting' && match.players.length < match.rules.tables).length;
	}

	view(user: FastFoodSeat, now: number): FastFoodView {
		// Seen first, so the one asking is never taken out as gone.
		this.find(user.id)?.seen(user.id, now);
		this.tidy(now);
		const match = this.find(user.id);

		if (match) {
			match.advance(now);
			this.record(match);
		}

		return { userId: user.id, now, game: match ? match.show(user.id, now) : null, games: [...this.matches.values()].map((each) => each.summary()) };
	}

	act(user: FastFoodSeat, action: FastFoodAction, body: { gameId?: unknown; rules?: unknown; elapsed?: unknown }, now: number): FastFoodView {
		this.find(user.id)?.seen(user.id, now);
		this.tidy(now);

		if (action === 'create') {
			this.leave(user.id, now);
			if (this.matches.size >= MAX_GAMES) throw new FastFoodRefusal('too_many_games');
			const match = new FastFoodMatch(this.nextId++, readFastFoodRules(body.rules, FASTFOOD_DEFAULT_RULES), this.random);
			match.join(user.id, user.name, user.look, now);
			this.matches.set(match.id, match);
			this.matchOf.set(user.id, match.id);
		} else if (action === 'join') {
			const match = typeof body.gameId === 'number' ? this.matches.get(body.gameId) : undefined;
			if (!match) throw new FastFoodRefusal('no_table');
			if (this.matchOf.get(user.id) !== match.id) {
				if (match.state === 'countdown' || match.state === 'playing') throw new FastFoodRefusal('already_started');
				if (match.players.length >= match.rules.tables) throw new FastFoodRefusal('table_full');
				this.leave(user.id, now);
				match.advance(now);
				match.join(user.id, user.name, user.look, now);
				this.matchOf.set(user.id, match.id);
			}
		} else if (action === 'leave') {
			this.leave(user.id, now);
		} else {
			const match = this.find(user.id);
			if (!match) throw new FastFoodRefusal('no_table');
			match.advance(now);

			if (action === 'rules') match.setRules(user.id, readFastFoodRules(body.rules, match.rules));
			else if (action === 'bot') match.addBot(user.id, now);
			else if (action === 'bot-remove') match.removeBot(user.id);
			else if (action === 'start') match.start(user.id, now);
			else if (action === 'drop') match.drop(user.id, now);
			else if (action === 'chute') match.chute(user.id, typeof body.elapsed === 'number' && Number.isFinite(body.elapsed) ? body.elapsed : -1, now);
			else if (action === 'power') match.usePower(user.id, now);

			this.record(match);
		}

		return this.view(user, now);
	}

	private find(userId: number): FastFoodMatch | undefined {
		const id = this.matchOf.get(userId);
		const match = id === undefined ? undefined : this.matches.get(id);
		// Without a table since the host took one away: out of the game, not left looking at it.
		if (match && !match.player(userId)) {
			this.matchOf.delete(userId);
			return undefined;
		}
		return match;
	}

	private leave(userId: number, now: number): void {
		const match = this.find(userId);
		this.matchOf.delete(userId);
		if (!match) return;

		match.advance(now);
		// A game that just ended is written down with everybody still in it.
		this.record(match);
		match.leave(userId, now);
		this.record(match);
		if (match.hostId() === 0) this.close(match);
	}

	private close(match: FastFoodMatch): void {
		this.matches.delete(match.id);
		for (const [userId, id] of this.matchOf) if (id === match.id) this.matchOf.delete(userId);
	}

	/** Moves every game on (robots play even while their humans look away), takes out who has gone, closes the old. */
	private tidy(now: number): void {
		for (const match of [...this.matches.values()]) {
			for (const player of [...match.players]) {
				if (!player.bot && now - player.lastSeen > GONE_MS) {
					this.matchOf.delete(player.userId);
					// They left when they were last to be heard from: up to then the game is played, not after.
					match.advance(player.lastSeen + GONE_MS);
					this.record(match);
					match.leave(player.userId, now);
				}
			}

			match.advance(now);
			this.record(match);

			if (match.hostId() === 0) this.close(match);
		}
	}

	private record(match: FastFoodMatch): void {
		const result = match.takeResults();
		if (result) this.onFinish(result);
	}
}
