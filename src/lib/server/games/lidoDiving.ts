import {
	LIDO,
	LIDO_BOOTHS,
	LIDO_CHEERS,
	LIDO_CUTS,
	LIDO_DOORS,
	LIDO_DRY,
	LIDO_GOALS,
	LIDO_JURY,
	LIDO_QUEUE,
	LIDO_SPAWN,
	LIDO_SUITS,
	LIDO_TRICKS,
	lidoBoothAt,
	lidoDirection,
	lidoDoorAt,
	lidoEntry,
	lidoHeight,
	lidoPath,
	lidoPoints,
	lidoSeatAt,
	lidoTileAt,
	lidoWalkable,
	newLidoDive,
	pressLidoDive,
	stepLidoDive,
	type LidoAction,
	type LidoArea,
	type LidoBest,
	type LidoCheer,
	type LidoCut,
	type LidoDive,
	type LidoGoal,
	type LidoResult,
	type LidoTile,
	type LidoView
} from '#lib/games/lidoDiving.ts';

/**
 * Lido Diving on the server: the public pool, where everybody walks around, changes into swimwear, queues for the
 * high board and rates the dives of the others. Kept in memory, without timers: every question first plays what
 * happened since the last one. The browser only says where one walks, which keys go down and what one rates; the
 * walking, the dive, its tricks and its points are worked out here.
 */

export class LidoRefusal extends Error {
	constructor(readonly code: string) {
		super(code);
	}
}

export interface LidoSeat {
	id: number;
	name: string;
	look: string;
}

/** A dive that counts: the jury's points, 0-10 with one decimal. */
export interface LidoScore {
	userId: number;
	score: number;
	great: boolean;
	/** All the tricks there are, in one dive. */
	allTricks: boolean;
}

/** The best dives as they are kept: those of a day (counted from 1970), and the best ever. */
export interface LidoBests {
	day: number;
	today: (LidoBest & { userId: number })[];
	record: LidoBest | null;
}

/** Nothing heard of a player for this long: gone (a page in the background still asks now and then). */
const GONE_MS = 20_000;
/** Longer than this is not played step by step: nobody was looking. */
const MOST_STEPS = 1200;

interface Player {
	id: number;
	name: string;
	look: string;
	area: LidoArea;
	at: LidoTile;
	path: LidoTile[];
	stepAt: number;
	direction: number;
	suit: string | null;
	cut: LidoCut;
	seen: number;
	/** Where they asked to be brought. */
	goal: LidoGoal | null;
	/** Standing in a stall or at the lift: they are asked for their swimwear. */
	changing: boolean;
	cheer: { kind: LidoCheer; at: number } | null;
}

type Result = Omit<LidoResult, 'crowd' | 'votes' | 'yours'> & { given: Map<number, number> };

const whole = (value: unknown, least: number, most: number): number | null => (typeof value === 'number' && Number.isInteger(value) && value >= least && value <= most ? value : null);

/** One Lido: its players, the queue and the dive going on. */
export class LidoPool {
	readonly players = new Map<number, Player>();
	private queue: number[] = [];
	private dive: LidoDive | null = null;
	/** The newest word of the diver's browser about its keys: an older one that arrives late is not listened to. */
	private revision = 0;
	private last: Result | null = null;
	private tick: number;

	constructor(
		now: number,
		private readonly random: () => number,
		private readonly nextId: () => number,
		private readonly onDive: (result: LidoResult, look: string, tried: boolean) => boolean
	) {
		this.tick = now;
	}

	join(seat: LidoSeat, now: number): void {
		this.players.set(seat.id, { id: seat.id, name: seat.name, look: seat.look, area: 'pool', at: LIDO_SPAWN, path: [], stepAt: now, direction: 2, suit: null, cut: 'swimsuit', seen: now, goal: null, changing: false, cheer: null });
	}

	leave(userId: number): void {
		if (this.dive?.userId === userId) {
			this.fall(this.dive);
			this.dive = null;
		}
		this.players.delete(userId);
		this.queue = this.queue.filter((each) => each !== userId);
	}

	/** Who leaves in the air falls on without a key: a bad dive counts too, however one gets away from it. */
	private fall(dive: LidoDive): void {
		const player = this.players.get(dive.userId);
		let at = this.tick;
		while (dive.phase === 'air') stepLidoDive(dive, (at += LIDO.tickMs));
		if (player && at > this.tick && dive.phase === 'splash') this.judge(dive, player, at);
	}

	/** Lets go who was not heard of any more. */
	prune(now: number): void {
		for (const player of this.players.values()) if (now - player.seen > GONE_MS) this.leave(player.id);
	}

	act(userId: number, action: LidoAction, input: Record<string, unknown>, now: number): void {
		const player = this.players.get(userId);
		if (!player) throw new LidoRefusal('not_in');

		if (this.dive?.userId === userId && this.dive.phase !== 'splash') {
			// On the board and in the air there is only the dive.
			if (action === 'run') this.run(input, now);
			else if (action === 'key' && typeof input.key === 'string') pressLidoDive(this.dive, input.key, now);
			return;
		}

		if (action === 'move') this.move(player, input, now);
		else if (action === 'go') {
			const goal = LIDO_GOALS.find((each) => each === input.to);
			if (goal) this.go(player, goal, now);
		} else if (action === 'stop') this.halt(player);
		else if (action === 'suit' || action === 'clothes') this.change(player, action === 'suit', input, now);
		else if (action === 'vote') this.vote(player, input, now);
		else if (action === 'cheer') {
			const kind = LIDO_CHEERS.find((each) => each === input.kind);
			// One after the other: who keeps pressing is not seen more.
			if (kind && (!player.cheer || now - player.cheer.at >= LIDO.cheerEveryMs)) player.cheer = { kind, at: now };
		}
	}

	private run(input: Record<string, unknown>, now: number): void {
		const revision = whole(input.revision, 0, 1_000_000);
		if (!this.dive || revision === null || revision < this.revision) return;
		this.revision = revision;
		this.dive.runUntil = input.pressed === true ? now + LIDO.runMs : 0;
	}

	/** Stops being brought somewhere, out of the queue; the step begun is walked to its end. */
	private halt(player: Player): void {
		player.goal = null;
		player.changing = false;
		player.path = player.path.slice(0, 1);
		this.queue = this.queue.filter((each) => each !== player.id);
	}

	/** On the way to a tile: from the end of the step begun. */
	private walk(player: Player, to: LidoTile, now: number): boolean {
		const next = player.path[0];
		const rest = lidoPath(player.area, next ?? player.at, to, player.suit !== null);
		if (!rest) return false;
		player.path = next ? [next, ...rest] : rest;
		if (!next) player.stepAt = now;
		return true;
	}

	private move(player: Player, input: Record<string, unknown>, now: number): void {
		const x = whole(input.x, 0, 48);
		const y = whole(input.y, 0, 48);
		if (x === null || y === null) return;
		// One on a seat, also when they are still on their way to it.
		if (lidoSeatAt(player.area, x, y) && [...this.players.values()].some((other) => other.id !== player.id && other.area === player.area && (other.path.at(-1) ?? other.at).join() === `${x},${y}`)) throw new LidoRefusal('seat_taken');
		if (!this.walk(player, [x, y], now)) throw new LidoRefusal('no_way');
		player.goal = null;
		player.changing = false;
		this.queue = this.queue.filter((each) => each !== player.id);
	}

	/** Brings a player on: called again in each room, and when the swimwear is on. */
	private go(player: Player, goal: LidoGoal, now: number): void {
		if (goal !== 'dive') this.queue = this.queue.filter((each) => each !== player.id);
		if (goal === 'dive' && this.queue.includes(player.id)) return;
		player.goal = goal;
		player.changing = false;

		if (goal === 'change' || (goal === 'dive' && !player.suit)) {
			// Beside the board there is no stall: there one changes on the spot.
			if (player.area === 'diving' || lidoBoothAt(player.area, player.at)) {
				if ((lidoHeight(player.area, ...player.at) ?? 0) < LIDO_DRY) {
					player.goal = null;
					throw new LidoRefusal('in_water');
				}
				player.path = player.path.slice(0, 1);
				player.changing = true;
				return;
			}
			const free = LIDO_BOOTHS.filter((booth) => ![...this.players.values()].some((other) => other.id !== player.id && other.area === 'pool' && other.at[0] === booth[0] && other.at[1] === booth[1]));
			if (this.walk(player, free[0] ?? LIDO_BOOTHS[0], now)) return;
		} else if (goal === 'door' || player.area === 'pool') {
			if (this.walk(player, LIDO_DOORS[player.area].tile, now)) return;
		} else {
			if (this.queue.length >= LIDO.maxQueue) {
				player.goal = null;
				throw new LidoRefusal('queue_full');
			}
			if (this.walk(player, LIDO_QUEUE[LIDO_QUEUE.length - 1], now)) return;
		}
		player.goal = null;
		throw new LidoRefusal('no_way');
	}

	private change(player: Player, on: boolean, input: Record<string, unknown>, now: number): void {
		// Only in a stall, or where they were asked at the board.
		if (!player.changing) return;
		if (this.dive?.userId === player.id || (lidoHeight(player.area, ...player.at) ?? 0) < LIDO_DRY || player.path.some(([x, y]) => (lidoHeight(player.area, x, y) ?? 0) < LIDO_DRY)) throw new LidoRefusal('in_water');
		player.changing = false;
		if (on) {
			player.suit = LIDO_SUITS.find((each) => each === input.suit) ?? LIDO_SUITS[0];
			player.cut = LIDO_CUTS.find((each) => each === input.cut) ?? LIDO_CUTS[0];
			if (player.goal === 'dive') return this.go(player, 'dive', now);
		} else {
			player.suit = null;
			this.queue = this.queue.filter((each) => each !== player.id);
		}
		player.goal = null;
	}

	/** What another player gives the last dive: once each, changed as often as they like while it is open. */
	private vote(player: Player, input: Record<string, unknown>, now: number): void {
		const points = whole(input.points, 1, 10);
		const { last } = this;
		if (points === null || !last || input.dive !== last.id || last.userId === player.id || now > last.until || player.area !== 'diving') throw new LidoRefusal('no_vote');
		last.given.set(player.id, points);
	}

	/** Plays on to now. */
	advance(now: number): void {
		const steps = Math.floor((now - this.tick) / LIDO.tickMs);
		if (steps > MOST_STEPS) this.tick = now - MOST_STEPS * LIDO.tickMs;
		while (now - this.tick >= LIDO.tickMs) {
			this.tick += LIDO.tickMs;
			for (const player of this.players.values()) this.onTheWay(player, this.tick);
			this.play(this.tick);
			this.line(this.tick);
		}
	}

	private onTheWay(player: Player, at: number): void {
		while (player.path.length && at - player.stepAt >= LIDO.walkMs) {
			const next = player.path[0];
			player.direction = lidoDirection(next[0] - player.at[0], next[1] - player.at[1], player.direction);
			player.at = next;
			player.path = player.path.slice(1);
			player.stepAt += LIDO.walkMs;
			if (this.arrive(player, player.stepAt)) break;
		}
	}

	/** On a tile that does something: the way to the other room, a stall, the end of the queue. True: stop walking. */
	private arrive(player: Player, at: number): boolean {
		if (lidoDoorAt(player.area, player.at)) {
			const door = LIDO_DOORS[player.area];
			player.area = door.to;
			player.at = door.out;
			player.direction = door.direction;
			player.path = [];
			player.stepAt = at;
			const goal = player.goal;
			player.goal = null;
			if (goal === 'dive') this.onward(player, 'dive', at);
			return true;
		}
		if (player.path.length) return false;
		if (lidoBoothAt(player.area, player.at)) {
			player.changing = true;
			player.direction = 2;
			return true;
		}
		if (player.area !== 'diving') return false;
		const [x, y] = player.at;
		const lift = x === LIDO_QUEUE[0][0] && y === LIDO_QUEUE[0][1];
		const end = LIDO_QUEUE[LIDO_QUEUE.length - 1];
		if (this.queue.includes(player.id) || !(lift || (player.goal === 'dive' && x === end[0] && y === end[1]))) return false;
		if (!player.suit) {
			// At the lift in clothes: swimwear first.
			player.goal = 'dive';
			player.changing = true;
		} else if (this.queue.length < LIDO.maxQueue) {
			player.goal = null;
			this.queue.push(player.id);
		} else player.goal = null;
		return true;
	}

	/** Brings on without anybody to tell when it can not: then they just stand there. */
	private onward(player: Player, goal: LidoGoal, at: number): void {
		try {
			this.go(player, goal, at);
		} catch (refused) {
			if (!(refused instanceof LidoRefusal)) throw refused;
		}
	}

	private play(at: number): void {
		const { dive } = this;
		if (!dive) return;
		if (dive.phase === 'splash') {
			if (at - dive.phaseAt >= LIDO.splashMs) this.dive = null;
			return;
		}
		stepLidoDive(dive, at);
		if ((dive.phase as string) === 'splash') this.land(dive, at);
	}

	/** In the water: the diver swims there, and the jury gives its points. */
	private land(dive: LidoDive, at: number): void {
		const player = this.players.get(dive.userId);
		if (!player) return;
		player.at = lidoTileAt('diving', dive.x, dive.y + 26, (height, x, y) => height < LIDO_DRY && lidoWalkable('diving', x, y), Infinity) ?? [23, 19];
		player.path = [];
		player.stepAt = at;
		player.direction = 4;
		this.last = this.judge(dive, player, at);
	}

	/** The jury's points for a dive that went into the water; they go to the scores. */
	private judge(dive: LidoDive, player: Player, at: number): Result {
		const entry = lidoEntry(dive, at);
		const worth = lidoPoints(dive.jump, dive.tricks.length, entry);
		// Each has their own taste, but no more than a point of it.
		const jury = LIDO_JURY.map(() => Math.min(10, Math.max(1, Math.round(worth + (this.random() - 0.5) * 1.6))));
		const score = Math.round((jury.reduce((sum, points) => sum + points, 0) / jury.length) * 10) / 10;
		const result: Result = { id: dive.id, userId: dive.userId, name: player.name, jump: dive.jump, tricks: dive.tricks, entry, jury, score, at, until: at + LIDO.voteMs, record: false, given: new Map() };
		// Just waiting until one falls off is no dive for the scores.
		result.record = this.onDive(this.told(result, 0), player.look, dive.jump > 0 || dive.tricks.length > 0);
		return result;
	}

	/** Each in the queue walks on to their place in it; the first at the lift goes up. */
	private line(at: number): void {
		this.queue.forEach((userId, index) => {
			const player = this.players.get(userId);
			const spot = LIDO_QUEUE[Math.min(LIDO_QUEUE.length - 1, index + (this.dive && this.dive.phase !== 'splash' ? 1 : 0))];
			if (!player || player.path.length || (player.at[0] === spot[0] && player.at[1] === spot[1])) return;
			this.walk(player, spot, at);
		});
		if (this.dive || (this.last && at < this.last.at + LIDO.nextMs)) return;
		const first = this.players.get(this.queue[0]);
		if (!first || first.path.length || first.at[0] !== LIDO_QUEUE[0][0] || first.at[1] !== LIDO_QUEUE[0][1]) return;
		this.queue.shift();
		this.revision = 0;
		this.dive = newLidoDive(this.nextId(), first.id, at);
	}

	private told({ given, ...result }: Result, userId: number): LidoResult {
		const votes = [...given.values()];
		return { ...result, crowd: votes.length ? Math.round((votes.reduce((sum, points) => sum + points, 0) / votes.length) * 10) / 10 : null, votes: votes.length, yours: given.get(userId) ?? null };
	}

	view(userId: number, now: number): LidoView['pool'] {
		const you = this.players.get(userId);
		if (!you) return null;
		you.seen = now;
		return {
			players: [...this.players.values()].map(({ id, name, look, area, at, path, stepAt, direction, suit, cut, cheer }) => ({ id, name, look, area, x: at[0], y: at[1], path, stepAt, direction, suit, cut, cheer: cheer && now - cheer.at < LIDO.cheerMs ? cheer : null })),
			queue: this.queue,
			dive: this.dive,
			tick: this.tick,
			last: this.last && now <= this.last.until ? this.told(this.last, userId) : null,
			changing: you.changing,
			going: you.goal === 'dive'
		};
	}
}

/** All the Lidos: when one is full the next opens. */
export class LidoPools {
	readonly pools: LidoPool[] = [];
	private best: LidoBests['today'] = [];
	private record: LidoBest | null = null;
	private loading: Promise<void> | null = null;
	private bestDay = 0;
	private lastId = 0;

	constructor(
		private readonly random: () => number = Math.random,
		private readonly onScore: (score: LidoScore) => void = () => undefined,
		private readonly load: (() => Promise<LidoBests>) | null = null
	) {}

	/** The best dives kept from before a restart, asked for once; when that fails the pool is open all the same, and it is tried again. */
	ready(): Promise<void> {
		this.loading ??= Promise.resolve(this.load?.()).then(
			(kept) => {
				if (!kept) return;
				if (kept.record && kept.record.score > (this.record?.score ?? 0)) this.record = kept.record;
				if (kept.day === this.bestDay || !this.bestDay) {
					this.bestDay = kept.day;
					for (const each of kept.today) this.rank(each);
				}
			},
			(cause) => {
				console.error('[games] could not read the best Lido dives:', (cause as Error).message);
				setTimeout(() => (this.loading = null), 60_000).unref?.();
			}
		);
		return this.loading;
	}

	private rank(dive: LidoBests['today'][number]): void {
		const known = this.best.find((each) => each.userId === dive.userId);
		if (!known || known.score < dive.score) this.best = [...this.best.filter((each) => each !== known), dive].sort((one, other) => other.score - one.score).slice(0, 5);
	}

	/** How many are in the Lido right now. */
	inside(now: number): number {
		this.tidy(now);
		return this.pools.reduce((sum, pool) => sum + pool.players.size, 0);
	}

	/** How many Lidos are open: one, until it is full. */
	open(now: number): number {
		this.tidy(now);
		return this.pools.length;
	}

	private tidy(now: number): void {
		for (const pool of this.pools) pool.prune(now);
		for (let index = this.pools.length - 1; index >= 0; index--) if (this.pools[index].players.size === 0) this.pools.splice(index, 1);
		const day = Math.floor(now / 86_400_000);
		if (day !== this.bestDay) {
			this.bestDay = day;
			this.best = [];
		}
	}

	private of(userId: number): LidoPool | undefined {
		return this.pools.find((pool) => pool.players.has(userId));
	}

	view(seat: LidoSeat, now: number): LidoView {
		const inside = this.inside(now);
		const pool = this.of(seat.id);
		pool?.advance(now);
		return { userId: seat.id, now, pool: pool?.view(seat.id, now) ?? null, inside, best: this.best.map(({ name, look, score }) => ({ name, look, score })), record: this.record };
	}

	act(seat: LidoSeat, action: LidoAction, input: Record<string, unknown>, now: number): LidoView {
		this.tidy(now);
		const pool = this.of(seat.id);
		if (action === 'join') {
			if (!pool) {
				let room = this.pools.find((each) => each.players.size < LIDO.maxPlayers);
				if (!room) {
					room = new LidoPool(now, this.random, () => ++this.lastId, (result, look, tried) => this.dived(result, look, tried));
					this.pools.push(room);
				}
				room.advance(now);
				room.join(seat, now);
			}
		} else if (action === 'leave') pool?.leave(seat.id);
		else {
			if (!pool) throw new LidoRefusal('not_in');
			pool.advance(now);
			pool.act(seat.id, action, input, now);
		}
		return this.view(seat, now);
	}

	/** A dive for the scores; true when it is the best ever. */
	private dived(result: LidoResult, look: string, tried: boolean): boolean {
		if (!tried) return false;
		this.rank({ userId: result.userId, name: result.name, look, score: result.score });
		const record = result.score > (this.record?.score ?? 0);
		if (record) this.record = { name: result.name, look, score: result.score };
		this.onScore({ userId: result.userId, score: result.score, great: result.score >= LIDO.greatScore, allTricks: LIDO_TRICKS.every((trick) => result.tricks.includes(trick)) });
		return record;
	}
}
