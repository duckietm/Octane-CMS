import { SPLASHDUEL, SPLASHDUEL_DEFAULT_RULES, readSplashDuelRules, type SplashDuelAction, type SplashDuelEvent, type SplashDuelGameView, type SplashDuelPose, type SplashDuelRules, type SplashDuelState, type SplashDuelSummary, type SplashDuelView } from '#lib/games/splashDuel.ts';

/**
 * Splash Duel on the server: the games are kept in this server's memory and move on in steps of `stepMs` whenever
 * somebody asks how theirs stands (no timers). A browser only says "swing left / right", "block" or "steady";
 * everything else (the balance, the hits, the falls, the robot) is decided here.
 */

export class SplashDuelRefusal extends Error {
	constructor(public readonly code: string) {
		super(code);
	}
}

export interface SplashDuelSeat {
	id: number;
	name: string;
	look: string;
}

const LOG_SIZE = 40;
const MAX_GAMES = 20;
/** A player whose browser has not asked for the game for this long has left it. */
const GONE_MS = 20_000;
/** The most a match catches up on at once: more than a player may be silent, so silence never stops the match. */
const MAX_CATCH_UP_MS = GONE_MS + 5000;
/** A match left within its first moments counts for nobody: no lost match, and no win for who stays. */
const LEAVE_FREE_MS = 10_000;
/** A push is not a jump: it moves the lean over a moment, slowing down at this rate (a second). */
const PUSH_FADE = 6;

const BOT_NAMES = ['Captain Puddle', 'Feather Fred', 'Sir Splash', 'Lady Fluff'];
const BOT_LOOKS = ['hr-828-45.hd-180-1.ch-3215-92.lg-3023-110.sh-305-62', 'hr-515-33.hd-600-1.ch-635-73.lg-716-82.sh-735-68', 'hr-893-48.hd-180-2.ch-3030-81.lg-275-82.sh-290-91', 'hr-890-45.hd-600-1.ch-665-92.lg-720-82.sh-907-62'];

export interface Duelist {
	userId: number;
	name: string;
	look: string;
	bot: boolean;
	joined: number;
	seat: number;
	wins: number;
	balance: number;
	/** The push still moving the lean (a second). */
	push: number;
	pose: SplashDuelPose;
	side: number;
	poseEndsAt: number;
	hitAt: number;
	blockAt: number;
	steadyAt: number;
	lastSeen: number;
	/** The robot: when it swings next, and the swing it answers (its windup's end) with when it blocks it. */
	botSwingAt: number;
	botAnswered: number;
	botBlockAt: number;
}

interface LoggedEvent extends Omit<SplashDuelEvent, 'ago'> {
	at: number;
}

export class SplashDuelMatch {
	readonly players: Duelist[] = [];
	readonly log: LoggedEvent[] = [];
	state: SplashDuelState = 'waiting';
	phaseEndsAt = 0;
	roundStartedAt = 0;
	round = 0;
	winner = 0;
	/** Who left in the middle of it: lost. */
	private quits: SplashDuelResult['players'] = [];
	private startedAt = 0;
	private clock = 0;
	private seq = 0;
	private joins = 0;
	private nextBotId = -1;
	private recorded = false;

	constructor(
		readonly id: number,
		public rules: SplashDuelRules,
		private readonly random: () => number = Math.random
	) {}

	// ---- the plank

	join(userId: number, name: string, look: string, now: number): void {
		if (this.player(userId)) return;
		if (this.state !== 'waiting' && this.state !== 'finished') throw new SplashDuelRefusal('already_started');
		if (this.players.length >= 2) throw new SplashDuelRefusal('table_full');

		this.players.push(this.newPlayer(userId, name, look, false, now));
		this.event('join', userId, 0, now);
	}

	addBot(hostId: number, now: number): void {
		this.requireHost(hostId);
		if (this.state !== 'waiting' && this.state !== 'finished') throw new SplashDuelRefusal('already_started');
		if (this.players.length >= 2) throw new SplashDuelRefusal('table_full');

		const name = BOT_NAMES[Math.floor(this.random() * BOT_NAMES.length)];
		const id = this.nextBotId--;
		this.players.push(this.newPlayer(id, name, BOT_LOOKS[Math.floor(this.random() * BOT_LOOKS.length)], true, now));
		this.event('join', id, 0, now);
	}

	removeBot(hostId: number): void {
		this.requireHost(hostId);
		if (this.state !== 'waiting' && this.state !== 'finished') throw new SplashDuelRefusal('already_started');

		const robot = this.players.findIndex((player) => player.bot);
		if (robot < 0) throw new SplashDuelRefusal('no_bot');
		this.players.splice(robot, 1);
	}

	setRules(hostId: number, next: SplashDuelRules): void {
		this.requireHost(hostId);
		if (this.state !== 'waiting' && this.state !== 'finished') throw new SplashDuelRefusal('already_started');
		this.rules = next;
	}

	leave(userId: number, now: number): void {
		const player = this.player(userId);
		if (!player) return;

		this.players.splice(this.players.indexOf(player), 1);
		this.event('leave', userId, player.seat, now);

		// Gone in the middle of a match: the one who stays wins it.
		if (this.state === 'countdown' || this.state === 'playing' || this.state === 'between') {
			this.winner = this.players[0]?.userId ?? 0;
			if (this.clock - this.startedAt < LEAVE_FREE_MS) this.recorded = true;
			// Or everybody would leave the matches they are losing.
			else if (!player.bot) this.quits.push({ id: userId, won: false, rounds: 0 });
			this.finish(now);
		}
	}

	seen(userId: number, now: number): void {
		const player = this.player(userId);
		if (player) player.lastSeen = now;
	}

	start(hostId: number, now: number): void {
		this.requireHost(hostId);
		if (this.state !== 'waiting' && this.state !== 'finished') throw new SplashDuelRefusal('already_started');
		if (this.players.length < 2) throw new SplashDuelRefusal('not_enough_players');

		this.log.length = 0;
		this.winner = 0;
		this.round = 0;
		this.recorded = false;
		this.startedAt = this.clock = now;
		for (const player of this.players) player.wins = 0;
		this.newRound(now);
	}

	// ---- what a player does

	/** Swings the pillow to a side (-1 left, 1 right): it lands `windupMs` later, unless blocked then. */
	hit(userId: number, side: number, now: number): void {
		const player = this.ready(userId, now);
		if (now < player.hitAt) throw new SplashDuelRefusal('not_ready');

		player.pose = 'windup';
		player.side = side < 0 ? -1 : 1;
		player.poseEndsAt = now + SPLASHDUEL.windupMs;
		player.hitAt = now + SPLASHDUEL.windupMs + SPLASHDUEL.hitCooldownMs;
		// Swinging that hard sways you a little too.
		player.push += SPLASHDUEL.swingSway * PUSH_FADE * player.side;
		this.event('swing', userId, player.side, now);
	}

	block(userId: number, now: number): void {
		const player = this.ready(userId, now);
		if (now < player.blockAt) throw new SplashDuelRefusal('not_ready');

		player.pose = 'block';
		player.poseEndsAt = now + SPLASHDUEL.blockMs;
		player.blockAt = now + SPLASHDUEL.blockCooldownMs;
		this.event('block', userId, 0, now);
	}

	steady(userId: number, now: number): void {
		const player = this.ready(userId, now);
		if (now < player.steadyAt) throw new SplashDuelRefusal('not_ready');

		player.pose = 'steady';
		player.poseEndsAt = now + SPLASHDUEL.steadyMs;
		player.steadyAt = now + SPLASHDUEL.steadyMs + SPLASHDUEL.steadyCooldownMs;
		this.event('steady', userId, 0, now);
	}

	// ---- the time

	advance(now: number): void {
		if (this.state === 'waiting' || this.state === 'finished') {
			this.clock = now;
			return;
		}

		if (now - this.clock > MAX_CATCH_UP_MS) this.clock = now - MAX_CATCH_UP_MS;

		while (this.clock + SPLASHDUEL.stepMs <= now) {
			const time = this.clock + SPLASHDUEL.stepMs;
			this.clock = time;

			if (this.state === 'countdown') {
				if (time >= this.phaseEndsAt) {
					this.state = 'playing';
					this.roundStartedAt = time;
					this.phaseEndsAt = time + SPLASHDUEL.roundMs;
					this.event('go', 0, this.round, time);
				}
				continue;
			}

			if (this.state === 'between') {
				if (time >= this.phaseEndsAt) this.newRound(time);
				continue;
			}

			if (this.state !== 'playing') return;

			this.stepBots(time);
			this.stepPoses(time);
			this.stepBalance(time);

			if (this.state === 'playing' && time >= this.phaseEndsAt) {
				// Too long: whoever leans furthest goes in.
				const [first, second] = this.players;
				this.fall(Math.abs(first.balance) >= Math.abs(second.balance) ? first : second, time);
			}
		}
	}

	/** How fast the lean grows by itself now, a second. */
	wobble(time: number): number {
		return SPLASHDUEL.wobble + (SPLASHDUEL.wobbleGrowth * Math.max(0, time - this.roundStartedAt)) / 1000;
	}

	private stepPoses(time: number): void {
		for (const player of this.players) {
			if (player.pose === 'idle' || player.pose === 'fallen' || time < player.poseEndsAt) continue;

			if (player.pose === 'windup') {
				const target = this.opponent(player);
				player.pose = 'idle';
				if (!target || target.pose === 'fallen') continue;

				if (target.pose === 'block') {
					target.push += SPLASHDUEL.blockedPush * PUSH_FADE * player.side;
					player.pose = 'stunned';
					player.poseEndsAt = time + SPLASHDUEL.stunMs;
					this.event('blocked', player.userId, player.side, time);
				} else {
					target.push += SPLASHDUEL.hitPush * PUSH_FADE * player.side;
					this.event('hit', player.userId, player.side, time);
				}
				continue;
			}

			player.pose = 'idle';
		}
	}

	private stepBalance(time: number): void {
		const dt = SPLASHDUEL.stepMs / 1000;
		const wobble = this.wobble(time);

		for (const player of this.players) {
			if (player.pose === 'fallen') continue;

			// Now and then a little shake, either way.
			if (this.random() < dt / 0.8) player.push += (this.random() * 2 - 1) * SPLASHDUEL.shake * PUSH_FADE;

			player.balance += (player.balance * wobble + player.push) * dt;
			player.push *= Math.exp(-PUSH_FADE * dt);

			if (player.pose === 'steady') {
				const back = Math.min(Math.abs(player.balance), (SPLASHDUEL.steadyAmount * SPLASHDUEL.stepMs) / SPLASHDUEL.steadyMs);
				player.balance -= Math.sign(player.balance) * back;
			}

			if (Math.abs(player.balance) >= SPLASHDUEL.fall) {
				this.fall(player, time);
				return;
			}
		}
	}

	/**
	 * The robot: guards against most swings (after a moment to see them), steadies when it leans too far, and swings
	 * to the side its opponent already leans to.
	 */
	private stepBots(time: number): void {
		for (const bot of this.players) {
			if (!bot.bot || bot.pose === 'fallen') continue;
			const other = this.opponent(bot);
			if (!other) continue;

			if (other.pose === 'windup' && bot.botAnswered !== other.poseEndsAt) {
				bot.botAnswered = other.poseEndsAt;
				bot.botBlockAt = this.random() < 0.6 ? other.poseEndsAt - SPLASHDUEL.windupMs + 180 + Math.floor(this.random() * 220) : -1;
			}

			if (bot.pose !== 'idle') continue;

			if (bot.botBlockAt >= 0 && time >= bot.botBlockAt && other.pose === 'windup' && time >= bot.blockAt) {
				bot.botBlockAt = -1;
				this.block(bot.userId, time);
			} else if (Math.abs(bot.balance) > 0.5 && time >= bot.steadyAt && other.pose !== 'windup') {
				this.steady(bot.userId, time);
			} else if (time >= bot.hitAt && time >= bot.botSwingAt && other.pose !== 'windup') {
				const side = Math.abs(other.balance) > 0.05 ? Math.sign(other.balance) : this.random() < 0.5 ? -1 : 1;
				bot.botSwingAt = time + 500 + Math.floor(this.random() * 1400);
				this.hit(bot.userId, side, time);
			}
		}
	}

	// ---- the rounds

	private newRound(time: number): void {
		this.round++;
		for (const player of this.players) {
			player.balance = (this.random() * 2 - 1) * 0.05;
			player.push = 0;
			player.pose = 'idle';
			player.side = 1;
			player.poseEndsAt = 0;
			player.hitAt = player.blockAt = player.steadyAt = 0;
			player.botSwingAt = time + SPLASHDUEL.countdownMs + 600 + Math.floor(this.random() * 800);
			player.botAnswered = 0;
			player.botBlockAt = -1;
		}
		this.state = 'countdown';
		this.phaseEndsAt = time + SPLASHDUEL.countdownMs;
		this.event('countdown', 0, this.round, time);
	}

	private fall(player: Duelist, time: number): void {
		player.pose = 'fallen';
		player.balance = Math.sign(player.balance || 1) * SPLASHDUEL.fall;
		player.push = 0;
		this.event('fall', player.userId, Math.sign(player.balance), time);

		const other = this.opponent(player);
		if (!other) return this.finish(time);

		other.wins++;
		this.event('round', other.userId, this.round, time);

		if (other.wins >= this.rules.rounds) {
			this.winner = other.userId;
			this.phaseEndsAt = time;
			this.finish(time);
			return;
		}

		this.state = 'between';
		this.phaseEndsAt = time + SPLASHDUEL.betweenMs;
	}

	private finish(time: number): void {
		this.state = 'finished';
		this.event('end', this.winner, 0, time);
	}

	/** What is to be written in the scores, each line once: who left in the middle has lost, and how a finished match went for the others. */
	takeResults(): SplashDuelResult | null {
		const players = this.quits.splice(0);
		if (this.takeRecord()) for (const player of this.players) if (!player.bot) players.push({ id: player.userId, won: this.winner === player.userId, rounds: player.wins });
		return players.length ? { players } : null;
	}

	/** True once for a finished match: its scores are to be written. */
	takeRecord(): boolean {
		if (this.state !== 'finished' || this.recorded) return false;
		this.recorded = true;
		return true;
	}

	// ---- helpers

	private newPlayer(userId: number, name: string, look: string, bot: boolean, now: number): Duelist {
		const seat = this.players.some((player) => player.seat === 0) ? 1 : 0;
		return { userId, name, look, bot, joined: ++this.joins, seat, wins: 0, balance: 0, push: 0, pose: 'idle', side: 1, poseEndsAt: 0, hitAt: 0, blockAt: 0, steadyAt: 0, lastSeen: now, botSwingAt: 0, botAnswered: 0, botBlockAt: -1 };
	}

	private opponent(player: Duelist): Duelist | undefined {
		return this.players.find((other) => other !== player);
	}

	/** The player, free to act now (the match moved on to `now` already). */
	private ready(userId: number, now: number): Duelist {
		const player = this.player(userId);
		if (!player) throw new SplashDuelRefusal('no_table');
		if (this.state !== 'playing') throw new SplashDuelRefusal('not_started');
		if (player.pose !== 'idle') throw new SplashDuelRefusal('busy');
		return player;
	}

	private requireHost(userId: number): void {
		if (this.hostId() !== userId) throw new SplashDuelRefusal('not_host');
	}

	private event(type: SplashDuelEvent['type'], userId: number, a: number, at: number): void {
		this.log.push({ seq: ++this.seq, at, type, userId, a });
		if (this.log.length > LOG_SIZE) this.log.splice(0, this.log.length - LOG_SIZE);
	}

	player(userId: number): Duelist | undefined {
		return this.players.find((player) => player.userId === userId);
	}

	/** The host: the first player who came and is still here (robots never host). */
	hostId(): number {
		let host: Duelist | null = null;
		for (const player of this.players) if (!player.bot && (!host || player.joined < host.joined)) host = player;
		return host?.userId ?? 0;
	}

	// ---- what a player sees

	summary(): SplashDuelSummary {
		return { id: this.id, host: this.player(this.hostId())?.name ?? '', players: this.players.length, state: this.state, rules: { ...this.rules } };
	}

	show(userId: number, now: number): SplashDuelGameView {
		const { players: _count, ...summary } = this.summary();
		const wobble = this.state === 'playing' ? this.wobble(now) : 0;
		return {
			...summary,
			youAreHost: this.hostId() === userId,
			round: this.round,
			timeLeft: this.state === 'countdown' || this.state === 'playing' || this.state === 'between' ? Math.max(0, this.phaseEndsAt - now) : 0,
			winner: this.winner,
			players: [...this.players]
				.sort((a, b) => a.seat - b.seat)
				.map((player) => ({
					userId: player.userId,
					name: player.name,
					look: player.look,
					bot: player.bot,
					you: player.userId === userId,
					seat: player.seat,
					wins: player.wins,
					balance: player.balance,
					drift: player.pose === 'fallen' || this.state !== 'playing' ? 0 : player.balance * wobble + player.push,
					pose: player.pose,
					side: player.side,
					poseLeft: player.pose === 'idle' || player.pose === 'fallen' ? 0 : Math.max(0, player.poseEndsAt - now),
					hitIn: Math.max(0, player.hitAt - now),
					blockIn: Math.max(0, player.blockAt - now),
					steadyIn: Math.max(0, player.steadyAt - now)
				})),
			log: this.log.map(({ at, ...event }) => ({ ...event, ago: Math.max(0, now - at) }))
		};
	}
}

export interface SplashDuelResult {
	/** The human players: whether they won and the rounds they won. */
	players: { id: number; won: boolean; rounds: number }[];
}

/** The Splash Duel games of this server: who plays where, the scores of the matches that end. */
export class SplashDuelTables {
	private readonly matches = new Map<number, SplashDuelMatch>();
	private readonly matchOf = new Map<number, number>();
	private nextId = 1;

	constructor(
		private readonly random: () => number = Math.random,
		/** Called once for every match that ends. */
		public onFinish: (result: SplashDuelResult) => void = () => undefined
	) {}

	/** The players (no robots) in a game that has begun, for the housekeeping. */
	playing(now: number): number {
		this.tidy(now);
		return [...this.matches.values()].filter((match) => match.state !== 'waiting' && match.state !== 'finished').reduce((sum, match) => sum + match.players.filter((player) => !player.bot).length, 0);
	}

	/** The games waiting for a player, for the Games page. */
	open(): number {
		return [...this.matches.values()].filter((match) => match.state === 'waiting' && match.players.length < 2).length;
	}

	view(user: SplashDuelSeat, now: number): SplashDuelView {
		// Seen first, so the one asking is never taken out as gone.
		this.find(user.id)?.seen(user.id, now);
		this.tidy(now);
		const match = this.find(user.id);

		if (match) {
			match.advance(now);
			this.record(match);
		}

		return {
			userId: user.id,
			now,
			game: match ? match.show(user.id, now) : null,
			// Only the games a player could join (a game against a robot is nobody else's business).
			games: [...this.matches.values()].filter((each) => each.state === 'waiting' && !each.players.some((player) => player.bot)).map((each) => each.summary())
		};
	}

	act(user: SplashDuelSeat, action: SplashDuelAction, body: { gameId?: unknown; rules?: unknown; side?: unknown }, now: number): SplashDuelView {
		this.find(user.id)?.seen(user.id, now);
		this.tidy(now);

		if (action === 'create' || action === 'robot') {
			this.leave(user.id, now);
			if (this.matches.size >= MAX_GAMES) throw new SplashDuelRefusal('too_many_games');
			const match = new SplashDuelMatch(this.nextId++, readSplashDuelRules(body.rules, SPLASHDUEL_DEFAULT_RULES), this.random);
			match.join(user.id, user.name, user.look, now);
			this.matches.set(match.id, match);
			this.matchOf.set(user.id, match.id);
			// Straight into a match against a robot.
			if (action === 'robot') {
				match.addBot(user.id, now);
				match.start(user.id, now);
			}
		} else if (action === 'join') {
			const match = typeof body.gameId === 'number' ? this.matches.get(body.gameId) : undefined;
			if (!match) throw new SplashDuelRefusal('no_table');
			if (this.matchOf.get(user.id) !== match.id) {
				if (match.state !== 'waiting') throw new SplashDuelRefusal('already_started');
				if (match.players.length >= 2) throw new SplashDuelRefusal('table_full');
				this.leave(user.id, now);
				match.join(user.id, user.name, user.look, now);
				this.matchOf.set(user.id, match.id);
			}
		} else if (action === 'leave') {
			this.leave(user.id, now);
		} else {
			const match = this.find(user.id);
			if (!match) throw new SplashDuelRefusal('no_table');
			match.advance(now);

			if (action === 'rules') match.setRules(user.id, readSplashDuelRules(body.rules, match.rules));
			else if (action === 'bot') match.addBot(user.id, now);
			else if (action === 'bot-remove') match.removeBot(user.id);
			else if (action === 'start') match.start(user.id, now);
			else if (action === 'hit') match.hit(user.id, body.side === -1 ? -1 : 1, now);
			else if (action === 'block') match.block(user.id, now);
			else if (action === 'steady') match.steady(user.id, now);

			this.record(match);
		}

		return this.view(user, now);
	}

	private find(userId: number): SplashDuelMatch | undefined {
		const id = this.matchOf.get(userId);
		return id === undefined ? undefined : this.matches.get(id);
	}

	private leave(userId: number, now: number): void {
		const match = this.find(userId);
		this.matchOf.delete(userId);
		if (!match) return;

		match.advance(now);
		// A match that just ended is written down with both still in it.
		this.record(match);
		match.leave(userId, now);
		this.record(match);
		if (match.hostId() === 0) this.close(match);
	}

	private close(match: SplashDuelMatch): void {
		this.matches.delete(match.id);
		for (const [userId, id] of this.matchOf) if (id === match.id) this.matchOf.delete(userId);
	}

	/** Moves every match on (a robot plays on while its human looks away), takes out who has gone, closes the empty. */
	private tidy(now: number): void {
		for (const match of [...this.matches.values()]) {
			for (const player of [...match.players]) {
				if (!player.bot && now - player.lastSeen > GONE_MS) {
					this.matchOf.delete(player.userId);
					// They left when they were last to be heard from: up to then the match is played, not after.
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

	private record(match: SplashDuelMatch): void {
		const result = match.takeResults();
		if (result) this.onFinish(result);
	}
}
