import { DEFAULT_RULES, fastestFlight, fly, PHYSICS, POWERS, readRules, type DishPhase, type GameEvent, type GameSummary, type GameView, type PlateDropAction, type PlateDropRules, type PlateDropView, type Power } from '#lib/games/plateDrop.ts';

/**
 * The Plate Drop tables, kept in this server's memory: who sits where, where every dish is, who won. The server
 * decides everything (a browser only says "drop", "open" or "use my power"), and it moves the games on whenever
 * somebody asks how theirs stands, in the game's own fixed steps: no timers, and nothing a browser claims is trusted.
 */

export class Refusal extends Error {
	constructor(public readonly code: string) {
		super(code);
	}
}

export interface Seat {
	id: number;
	name: string;
	look: string;
}

interface Dish {
	kind: number;
	phase: DishPhase;
	y: number;
	v: number;
	jumbo: boolean;
	readyAt: number;
	droppedAt: number;
}

interface Player extends Seat {
	robot: boolean;
	seat: number;
	served: number;
	broken: number;
	power: Power | null;
	shieldUntil: number;
	nextJumbo: boolean;
	dish: Dish | null;
	lastSeen: number;
	/** A robot's plan for its dish: when it drops, when it opens, when it uses a power. */
	plan: { dropAt: number; openAt: number; powerAt: number } | null;
}

interface Game {
	id: number;
	hostId: number;
	rules: PlateDropRules;
	state: GameSummary['state'];
	startsAt: number;
	clock: number;
	players: Player[];
	rockets: { from: number; to: number; hitAt: number }[];
	events: GameEvent[];
	seq: number;
	winner: number | null;
	finishedAt: number;
}

export interface Finished {
	winner: number;
	/** The human players, with how they did. */
	players: { id: number; served: number; broken: number }[];
}

const MAX_GAMES = 20;
const ROBOT_NAMES = ['Chef Bolt', 'Sous Byte', 'Pan Droid', 'Whisk-9'];
const ROBOT_LOOKS = ['hd-180-1.hr-828-61.ch-255-66.lg-280-110.sh-305-62', 'hd-600-1.hr-515-33.ch-635-70.lg-716-66.sh-735-68', 'hd-209-8.hr-831-45.ch-3030-82.lg-275-64.sh-295-62', 'hd-629-3.hr-890-35.ch-685-71.lg-705-81.sh-725-64'];
/** Left without a sign of life this long, a player is taken from the table (their browser closed). */
const AWAY_PLAYING_MS = 15_000;
const AWAY_WAITING_MS = 45_000;
const FINISHED_KEPT_MS = 90_000;
/** The most a game is moved on in one go after nobody asked for a while. */
const MAX_CATCH_UP_MS = 4000;

export class PlateDropTables {
	private readonly games = new Map<number, Game>();
	private readonly seatOf = new Map<number, number>();
	private nextId = 1;
	private robotId = -1;
	private readonly fastest = new Map<string, { open: number; total: number }>();

	constructor(
		private readonly random: () => number = Math.random,
		/** Called once for every game that ends with a winner. */
		public onFinish: (result: Finished) => void = () => undefined
	) {}

	// ---- what a player sees ----

	view(user: Seat, now: number): PlateDropView {
		this.seen(user.id, now);
		this.tidy(now);
		const game = this.gameOf(user.id);

		if (game) this.advance(game, now);

		return { game: game ? this.show(game, user.id, now) : null, games: game ? [] : [...this.games.values()].filter((each) => each.state === 'waiting').map((each) => this.summary(each)) };
	}

	act(user: Seat, action: PlateDropAction, payload: { gameId?: unknown; rules?: unknown }, now: number): PlateDropView {
		this.seen(user.id, now);
		this.tidy(now);
		const current = this.gameOf(user.id);
		if (current) this.advance(current, now);

		if (action === 'create') {
			if (current) this.leave(current, user.id, now);
			if (this.games.size >= MAX_GAMES) throw new Refusal('too_many');
			const game: Game = { id: this.nextId++, hostId: user.id, rules: readRules(payload.rules ?? DEFAULT_RULES), state: 'waiting', startsAt: 0, clock: now, players: [], rockets: [], events: [], seq: 0, winner: null, finishedAt: 0 };
			this.games.set(game.id, game);
			this.sit(game, user, false, now);
		} else if (action === 'join') {
			const game = typeof payload.gameId === 'number' ? this.games.get(payload.gameId) : undefined;
			if (!game) throw new Refusal('no_game');
			if (game !== current) {
				if (game.state !== 'waiting') throw new Refusal('started');
				if (game.players.length >= game.rules.seats) throw new Refusal('full');
				if (current) this.leave(current, user.id, now);
				this.sit(game, user, false, now);
			}
		} else if (!current) {
			throw new Refusal('no_game');
		} else if (action === 'leave') {
			this.leave(current, user.id, now);
		} else if (action === 'rules' || action === 'robot' || action === 'robot-remove' || action === 'start' || action === 'again') {
			if (current.hostId !== user.id) throw new Refusal('not_host');
			this.host(current, action, payload, now);
		} else {
			this.play(current, current.players.find((player) => player.id === user.id)!, action, now);
		}

		return this.view(user, now);
	}

	/** How many tables are open: for the hub. */
	open(): number {
		return this.games.size;
	}

	// ---- the table ----

	/** The one asking is there: noted before the silent ones are taken from their tables. */
	private seen(userId: number, now: number): void {
		const me = this.gameOf(userId)?.players.find((player) => player.id === userId);
		if (me) me.lastSeen = now;
	}

	private gameOf(userId: number): Game | undefined {
		const id = this.seatOf.get(userId);
		return id === undefined ? undefined : this.games.get(id);
	}

	private sit(game: Game, seat: Seat, robot: boolean, now: number): Player {
		const free = [0, 1, 2, 3].find((index) => !game.players.some((player) => player.seat === index)) ?? 0;
		const player: Player = { ...seat, robot, seat: free, served: 0, broken: 0, power: null, shieldUntil: 0, nextJumbo: false, dish: null, lastSeen: now, plan: null };
		game.players.push(player);
		game.players.sort((a, b) => a.seat - b.seat);
		if (!robot) this.seatOf.set(seat.id, game.id);
		this.note(game, 'joined', player.id);
		return player;
	}

	private leave(game: Game, playerId: number, now: number): void {
		const index = game.players.findIndex((player) => player.id === playerId);
		if (index < 0) return;

		game.players.splice(index, 1);
		this.seatOf.delete(playerId);
		this.note(game, 'left', playerId);
		game.rockets = game.rockets.filter((rocket) => rocket.from !== playerId && rocket.to !== playerId);

		const humans = game.players.filter((player) => !player.robot);
		if (humans.length === 0) {
			this.games.delete(game.id);
			return;
		}
		if (game.hostId === playerId) game.hostId = humans[0].id;

		// A game in play that is left with one player is theirs.
		if ((game.state === 'playing' || game.state === 'countdown') && game.players.length < 2) this.finish(game, game.players[0].id, now, false);
	}

	private host(game: Game, action: PlateDropAction, payload: { rules?: unknown }, now: number): void {
		if (action === 'again') {
			if (game.state !== 'finished') return;
			game.state = 'waiting';
			game.winner = null;
			game.rockets = [];
			for (const player of game.players) Object.assign(player, { served: 0, broken: 0, power: null, shieldUntil: 0, nextJumbo: false, dish: null, plan: null });
			return;
		}

		if (game.state !== 'waiting') throw new Refusal('started');

		if (action === 'rules') {
			const rules = readRules(payload.rules);
			// Never fewer seats than players, and robots leave when they are switched off.
			rules.seats = Math.max(rules.seats, game.players.filter((player) => !player.robot).length);
			if (!rules.robots) game.players = game.players.filter((player) => !player.robot);
			while (game.players.length > rules.seats) game.players.splice(game.players.findLastIndex((player) => player.robot), 1);
			game.rules = rules;
		} else if (action === 'robot') {
			if (!game.rules.robots) throw new Refusal('no_robots');
			if (game.players.length >= game.rules.seats) throw new Refusal('full');
			const number = game.players.filter((player) => player.robot).length;
			this.sit(game, { id: this.robotId--, name: ROBOT_NAMES[number % ROBOT_NAMES.length], look: ROBOT_LOOKS[number % ROBOT_LOOKS.length] }, true, now);
		} else if (action === 'robot-remove') {
			const index = game.players.findLastIndex((player) => player.robot);
			if (index < 0) throw new Refusal('no_robot');
			game.players.splice(index, 1);
		} else if (action === 'start') {
			if (game.players.length < 2) throw new Refusal('need_players');
			game.state = 'countdown';
			game.startsAt = now + PHYSICS.countdownMs;
			game.clock = game.startsAt;
			game.events = [];
		}
	}

	/** A player's own moves. One that comes at the wrong moment (a second click, a late answer) is simply ignored. */
	private play(game: Game, player: Player, action: PlateDropAction, now: number): void {
		if (game.state !== 'playing' || !player.dish) return;
		const dish = player.dish;

		if (action === 'drop') {
			if (dish.phase === 'ready' && now >= dish.readyAt) this.drop(player, now);
		} else if (action === 'chute') {
			if (dish.phase === 'falling') this.openChute(player);
		} else if (action === 'power') {
			this.usePower(game, player, now);
		}
	}

	private drop(player: Player, now: number): void {
		const dish = player.dish!;
		dish.phase = 'falling';
		dish.y = 1;
		dish.v = 0;
		dish.droppedAt = now;

		if (player.robot && player.plan) {
			// Robots open well before the last safe moment (so they are slower than a good player); now and then they wait too long.
			const late = this.random() < 0.2;
			const margin = late ? -(40 + this.random() * 160) : 150 + this.random() * 450;
			player.plan.openAt = now + Math.max(0, this.fastestOf(dish.kind, player.nextJumbo).open - margin);
		}
	}

	private openChute(player: Player): void {
		const dish = player.dish!;
		dish.phase = 'chute';
		dish.jumbo = player.nextJumbo;
		player.nextJumbo = false;
	}

	private usePower(game: Game, player: Player, now: number): void {
		const power = player.power;
		if (!power) return;

		if (power === 'rocket') {
			// At the leader among the others whose dish is in the air.
			const target = game.players
				.filter((other) => other.id !== player.id && other.dish && (other.dish.phase === 'falling' || other.dish.phase === 'chute'))
				.sort((a, b) => b.served - a.served || a.dish!.y - b.dish!.y)[0];
			if (!target) throw new Refusal('no_target');
			game.rockets.push({ from: player.id, to: target.id, hitAt: now + PHYSICS.rocketFlightMs });
			this.note(game, 'rocket', player.id, target.id);
		} else if (power === 'shield') {
			player.shieldUntil = now + PHYSICS.shieldMs;
			this.note(game, 'shield', player.id);
		} else {
			if (player.dish?.phase === 'chute') player.dish.jumbo = true;
			else player.nextJumbo = true;
			this.note(game, 'jumbo', player.id);
		}

		player.power = null;
	}

	// ---- time ----

	private advance(game: Game, now: number): void {
		if (game.state === 'countdown' && now >= game.startsAt) {
			game.state = 'playing';
			game.clock = game.startsAt;
			for (const player of game.players) this.serveNext(player, game.startsAt, 0);
		}

		if (game.state !== 'playing') return;

		if (now - game.clock > MAX_CATCH_UP_MS) game.clock = now - MAX_CATCH_UP_MS;

		while (game.state === 'playing' && game.clock + PHYSICS.stepMs <= now) {
			game.clock += PHYSICS.stepMs;
			this.step(game, game.clock);
		}
	}

	private step(game: Game, at: number): void {
		for (const player of game.players) {
			if (!player.robot || !player.dish || !player.plan) continue;
			if (player.dish.phase === 'ready' && at >= player.dish.readyAt && at >= player.plan.dropAt) this.drop(player, at);
			else if (player.dish.phase === 'falling' && at >= player.plan.openAt) this.openChute(player);
			if (player.power && at >= player.plan.powerAt) {
				try {
					this.usePower(game, player, at);
				} catch {
					// No dish to aim at yet: the robot tries again a little later.
					player.plan.powerAt = at + 600;
				}
			}
		}

		for (const rocket of game.rockets.filter((each) => each.hitAt <= at)) {
			const target = game.players.find((player) => player.id === rocket.to);
			if (target?.dish && (target.dish.phase === 'falling' || target.dish.phase === 'chute')) {
				if (target.shieldUntil > at) {
					target.shieldUntil = 0;
					this.note(game, 'blocked', target.id, rocket.from);
				} else {
					target.dish.phase = 'torn';
					target.dish.jumbo = false;
					this.note(game, 'hit', target.id, rocket.from);
				}
			}
		}
		game.rockets = game.rockets.filter((each) => each.hitAt > at);

		for (const player of game.players) {
			const dish = player.dish;
			if (!dish || dish.phase === 'ready') continue;

			const moved = fly(PHYSICS.dishes[dish.kind], dish.y, dish.v, PHYSICS.stepMs, dish.phase === 'chute', dish.jumbo);
			dish.y = moved.y;
			dish.v = moved.v;
			if (dish.y > 0) continue;

			// Served when it touches softly; perfect when it was nearly the fastest flight there is (opened at the last moment).
			const safe = dish.phase !== 'torn' && dish.v <= PHYSICS.safeSpeed;
			const perfect = safe && at - dish.droppedAt <= this.fastestOf(dish.kind, dish.jumbo).total + PHYSICS.perfectMs;

			if (!safe) {
				player.broken++;
				this.note(game, 'broken', player.id);
			} else {
				player.served++;
				this.note(game, perfect ? 'perfect' : 'served', player.id);
				if (perfect && game.rules.powers && !player.power) {
					const index = Math.floor(this.random() * POWERS.length) % POWERS.length;
					player.power = POWERS[index];
					this.note(game, 'power', player.id, index);
					if (player.plan) player.plan.powerAt = at + 2000 + this.random() * 4000;
				}
			}

			if (player.served >= game.rules.dishes) {
				this.finish(game, player.id, at, true);
				return;
			}

			this.serveNext(player, at, safe ? PHYSICS.nextDishMs : PHYSICS.brokenDishMs);
		}
	}

	private serveNext(player: Player, at: number, wait: number): void {
		const kind = Math.floor(this.random() * PHYSICS.dishes.length) % PHYSICS.dishes.length;
		player.dish = { kind, phase: 'ready', y: 1, v: 0, jumbo: false, readyAt: at + wait, droppedAt: 0 };
		if (player.robot) player.plan = { dropAt: at + wait + 500 + this.random() * 1300, openAt: Number.POSITIVE_INFINITY, powerAt: player.plan?.powerAt ?? Number.POSITIVE_INFINITY };
	}

	private finish(game: Game, winner: number, at: number, counts: boolean): void {
		game.state = 'finished';
		game.winner = winner;
		game.finishedAt = at;
		game.rockets = [];
		this.note(game, 'win', winner);
		// Only a game played to the end counts for the scores (not one everybody else walked away from).
		if (counts) this.onFinish({ winner, players: game.players.filter((player) => !player.robot).map((player) => ({ id: player.id, served: player.served, broken: player.broken })) });
	}

	private fastestOf(kind: number, jumbo: boolean): { open: number; total: number } {
		const key = `${kind}:${jumbo}`;
		let known = this.fastest.get(key);
		if (!known) this.fastest.set(key, (known = fastestFlight(PHYSICS.dishes[kind], jumbo)));
		return known;
	}

	private tidy(now: number): void {
		for (const game of [...this.games.values()]) {
			if (game.state === 'finished' && now - game.finishedAt > FINISHED_KEPT_MS) {
				for (const player of game.players) this.seatOf.delete(player.id);
				this.games.delete(game.id);
				continue;
			}

			const patience = game.state === 'playing' || game.state === 'countdown' ? AWAY_PLAYING_MS : AWAY_WAITING_MS;
			for (const player of game.players.filter((each) => !each.robot && now - each.lastSeen > patience)) {
				if (this.games.has(game.id)) this.leave(game, player.id, now);
			}
		}
	}

	private note(game: Game, type: GameEvent['type'], player: number, other = 0): void {
		game.events.push({ seq: ++game.seq, type, player, other });
		if (game.events.length > 30) game.events.splice(0, game.events.length - 30);
	}

	private summary(game: Game): GameSummary {
		return { id: game.id, host: game.players.find((player) => player.id === game.hostId)?.name ?? '', players: game.players.length, rules: game.rules, state: game.state };
	}

	private show(game: Game, viewer: number, now: number): GameView {
		return {
			id: game.id,
			host: game.players.find((player) => player.id === game.hostId)?.name ?? '',
			rules: game.rules,
			state: game.state,
			youAreHost: game.hostId === viewer,
			startsIn: game.state === 'countdown' ? Math.max(0, game.startsAt - now) : 0,
			winner: game.winner,
			players: game.players.map((player) => ({
				id: player.id,
				name: player.name,
				look: player.look,
				robot: player.robot,
				you: player.id === viewer,
				seat: player.seat,
				served: player.served,
				broken: player.broken,
				// Only your own power is yours to know.
				power: player.id === viewer ? player.power : null,
				shield: player.shieldUntil > now,
				dish: player.dish ? { kind: player.dish.kind, phase: player.dish.phase, y: player.dish.y, v: player.dish.v, jumbo: player.dish.jumbo || (player.dish.phase !== 'chute' && player.nextJumbo && player.id === viewer), readyIn: Math.max(0, player.dish.readyAt - now) } : null
			})),
			rockets: game.rockets.map((rocket) => ({ from: rocket.from, to: rocket.to, hitsIn: Math.max(0, rocket.hitAt - now) })),
			events: game.events
		};
	}
}

/** This server's tables. */
export const plateDropTables = new PlateDropTables();
