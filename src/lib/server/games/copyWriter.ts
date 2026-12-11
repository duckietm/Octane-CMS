import { COPYWRITER_LETTERS, COPYWRITER_SEATS, type CopyWriterAction, type CopyWriterSummary, type CopyWriterTableView, type CopyWriterView } from '#lib/games/lostMonkey.ts';

/**
 * Copy Writer, from Lost Monkey, ported from the hotel (Polaris CopyWriter and the game hall's HallTable): the parrot
 * shows a row of letters on the five coins (A, B, X, Y, Z), one after the other; everybody then types it back. Each
 * round the row grows by one; a mistake, or the time running out, sends the monkey to sleep. The last one awake wins;
 * if the last ones fall asleep in the same round, they share the win. Alone, one plays until they fall asleep.
 */

/** A move refused at a table; its code says why (COPYWRITER_REFUSALS). */
export class CopyWriterRefusal extends Error {
	constructor(public readonly code: string) {
		super(code);
	}
}

const FIRST_LENGTH = 3;
const MAX_LENGTH = 30;
const INTRO_MS = 3000;
const RESULT_MS = 2500;

type Phase = 'intro' | 'show' | 'answer' | 'result' | 'end';

/** The rules only, seat by seat (0 to n - 1); the table keeps the players, the clock and the robots. */
export class CopyWriter {
	private seats = 0;
	private row = '';
	phase: Phase = 'intro';
	private phaseStart = -1;
	private clock = 0;
	awake: boolean[] = [];
	private answers: (string | null)[] = [];
	reached: number[] = [];
	finished = false;
	winners: number[] = [];

	constructor(private readonly random: () => number) {}

	start(seats: number): void {
		this.seats = seats;
		this.row = '';
		for (let index = 0; index < FIRST_LENGTH - 1; index++) this.row += this.letter();
		this.phase = 'intro';
		this.phaseStart = -1;
		this.awake = Array.from({ length: seats }, () => true);
		this.answers = Array.from({ length: seats }, () => null);
		this.reached = Array.from({ length: seats }, () => 0);
		this.finished = false;
		this.winners = [];
	}

	private letter(): string {
		return COPYWRITER_LETTERS[Math.floor(this.random() * COPYWRITER_LETTERS.length)];
	}

	/** The parrot's pace: a letter every 760 ms at first, down to 380 ms. */
	stepMs(): number {
		return Math.max(380, 760 - (this.row.length - FIRST_LENGTH) * 40);
	}

	showMs(): number {
		return 900 + this.row.length * this.stepMs();
	}

	answerMs(): number {
		return 4000 + this.row.length * 900;
	}

	/** The time goes by. */
	tick(now: number): void {
		this.clock = now;
		if (this.finished) return;

		if (this.phaseStart < 0) {
			this.phaseStart = now;
			return;
		}

		const elapsed = now - this.phaseStart;

		if (this.phase === 'intro') {
			if (elapsed >= INTRO_MS) this.nextRound(this.phaseStart + INTRO_MS);
		} else if (this.phase === 'show') {
			if (elapsed >= this.showMs()) this.enter('answer', this.phaseStart + this.showMs());
		} else if (this.phase === 'answer') {
			if (elapsed >= this.answerMs() || this.everybodyAnswered()) this.judge(Math.min(now, this.phaseStart + this.answerMs()));
		} else if (this.phase === 'result') {
			if (elapsed >= RESULT_MS) this.nextRound(this.phaseStart + RESULT_MS);
		}
	}

	private enter(next: Phase, at: number): void {
		this.phase = next;
		this.phaseStart = at;
	}

	private nextRound(at: number): void {
		if (this.row.length >= MAX_LENGTH) {
			this.end(this.awakeSeats());
			return;
		}

		this.row += this.letter();
		this.answers.fill(null);
		this.enter('show', at);
	}

	private everybodyAnswered(): boolean {
		for (let seat = 0; seat < this.seats; seat++) if (this.awake[seat] && this.answers[seat] === null) return false;
		return true;
	}

	private awakeSeats(): number[] {
		const list: number[] = [];
		for (let seat = 0; seat < this.seats; seat++) if (this.awake[seat]) list.push(seat);
		return list;
	}

	private judge(at: number): void {
		const before = this.awakeSeats();

		for (const seat of before) {
			if (this.answers[seat] === this.row) this.reached[seat] = this.row.length;
			else this.awake[seat] = false;
		}

		const after = this.awakeSeats();

		// One left (of several), or nobody: the end. Alone from the start, one plays until they fall asleep.
		if (after.length === 0) this.end(before);
		else if (after.length === 1 && this.seats > 1) this.end(after);
		else this.enter('result', at);
	}

	private end(top: number[]): void {
		this.winners = [...top];
		this.phase = 'end';
		this.finished = true;
	}

	play(seat: number, keys: unknown): void {
		if (!this.waitingFor(seat)) throw new CopyWriterRefusal('not_your_turn');

		const typed = typeof keys === 'string' ? keys.toUpperCase() : '';
		if (!typed || typed.length > this.row.length || ![...typed].every((letter) => COPYWRITER_LETTERS.includes(letter))) throw new CopyWriterRefusal('bad_move');

		this.answers[seat] = typed;
	}

	waitingFor(seat: number): boolean {
		return !this.finished && this.phase === 'answer' && seat < this.seats && this.awake[seat] && this.answers[seat] === null;
	}

	answered(seat: number): boolean {
		return this.answers[seat] !== null && this.answers[seat] !== undefined;
	}

	/** A robot's memory fails more and more as the row grows. */
	bot(seat: number): void {
		const expected = this.row;
		const chance = Math.max(0.15, 1.02 - 0.06 * expected.length);
		let typed = expected;

		if (this.random() > chance) {
			const wrong = Math.floor(this.random() * expected.length);
			typed = expected.slice(0, wrong) + (expected[wrong] === 'A' ? 'B' : 'A');
		}

		this.play(seat, typed);
	}

	forfeit(seat: number): void {
		if (seat >= this.seats || this.finished) return;
		this.awake[seat] = false;
		const left = this.awakeSeats();
		if (left.length <= 1 && this.seats > 1) this.end(left);
		else if (left.length === 0) this.end([]);
	}

	view() {
		const length = this.phase === 'intro' ? INTRO_MS : this.phase === 'show' ? this.showMs() : this.phase === 'answer' ? this.answerMs() : this.phase === 'result' ? RESULT_MS : 0;
		const shown = (this.phase !== 'intro' && this.phase !== 'answer') || this.finished;

		return {
			phase: this.phase,
			length: this.phase === 'intro' ? 0 : this.row.length,
			// The row is sent while the parrot shows it (the page plays it), and after: not while one types it.
			row: shown ? this.row : '',
			stepMs: this.stepMs(),
			answerMs: this.answerMs(),
			timeLeft: this.phaseStart < 0 ? length : Math.max(0, this.phaseStart + length - this.clock),
			elapsed: this.phaseStart < 0 ? 0 : Math.max(0, this.clock - this.phaseStart)
		};
	}

	/** For the tests. */
	rowNow(): string {
		return this.row;
	}
}

/** Somebody at a table; a robot has a negative id. */
interface Seat {
	userId: number;
	name: string;
	/** The monkey's colour (0 to 8): a player's own from their island, else one nobody at the table has. */
	colour: number;
	bot: boolean;
	joined: number;
	lastSeen: number;
	timeouts: number;
	wins: number;
	gone: boolean;
}

export interface CopyWriterPlayer {
	id: number;
	name: string;
	/** Their island monkey's colour, -1 without one. */
	colour: number;
}

/** A game played to its end, for the scores: its people (not the robots), whether they won, the longest row they typed back. */
export interface CopyWriterResult {
	players: { id: number; won: boolean; reached: number }[];
}

const MAX_TIMEOUTS = 3;
const BOT_NAMES = ['Bongo', 'Coco', 'Mango', 'Kiki', 'Zazu', 'Pip', 'Lulu'];
/** The monkeys' colours that tell apart best, in the order robots (and players whose colour is taken) get them. */
const COLOURS = [0, 3, 7, 5, 8, 4, 6, 2, 1];

/** A table: its players in their seats (people and robots), the game they play, the robots' moves. The first player still here hosts. */
export class CopyWriterTable {
	readonly seats: Seat[] = [];
	state: 'waiting' | 'playing' | 'finished' = 'waiting';
	game: CopyWriter | null = null;
	round = 0;
	private joins = 0;
	private nextBotId = -1;
	/** The last game's result, until it is counted. */
	private pending: CopyWriterResult | null = null;
	private note = '';
	private readonly waitingSince = new Map<number, number>();
	private readonly botAt = new Map<number, number>();

	constructor(
		readonly id: number,
		public size: number,
		private readonly random: () => number,
		/** How long a player has to type the row back before a move is played for them (the game's own clock is shorter). */
		private readonly turnMs = 60_000
	) {
		this.size = clampSize(size);
	}

	join(userId: number, name: string, colour: number, now: number): void {
		if (this.seat(userId)) return;
		if (this.state === 'playing') throw new CopyWriterRefusal('already_started');
		this.backToWaiting();
		if (this.seats.length >= this.size) throw new CopyWriterRefusal('table_full');
		this.seats.push({ userId, name, colour: this.freeColour(colour), bot: false, joined: ++this.joins, lastSeen: now, timeouts: 0, wins: 0, gone: false });
	}

	addBot(hostId: number, now: number): void {
		this.requireHost(hostId);
		if (this.state === 'playing') throw new CopyWriterRefusal('already_started');
		this.backToWaiting();
		if (this.seats.length >= this.size) throw new CopyWriterRefusal('table_full');

		const name = BOT_NAMES.find((each) => !this.seats.some((seat) => seat.name === each));
		if (!name) throw new CopyWriterRefusal('table_full');

		this.seats.push({ userId: this.nextBotId--, name, colour: this.freeColour(-1), bot: true, joined: ++this.joins, lastSeen: now, timeouts: 0, wins: 0, gone: false });
	}

	/** This colour if nobody at the table has it, else the first one nobody has. */
	private freeColour(wanted: number): number {
		const taken = new Set(this.seats.filter((seat) => !seat.gone).map((seat) => seat.colour));
		if (wanted >= 0 && wanted <= 8 && !taken.has(wanted)) return wanted;
		return COLOURS.find((colour) => !taken.has(colour)) ?? COLOURS[this.seats.length % COLOURS.length];
	}

	removeBot(hostId: number): void {
		this.requireHost(hostId);
		if (this.state === 'playing') throw new CopyWriterRefusal('already_started');
		this.backToWaiting();

		for (let index = this.seats.length - 1; index >= 0; index--) {
			if (this.seats[index].bot) {
				this.seats.splice(index, 1);
				return;
			}
		}

		throw new CopyWriterRefusal('no_bot');
	}

	setSize(hostId: number, size: number): void {
		this.requireHost(hostId);
		if (this.state === 'playing') throw new CopyWriterRefusal('already_started');
		this.backToWaiting();

		this.size = clampSize(size);
		while (this.seats.length > this.size) {
			let gone = this.seats.length - 1;
			for (let index = 0; index < this.seats.length; index++) if (this.seats[index].bot) gone = index;
			this.seats.splice(gone, 1);
		}
	}

	leave(userId: number, now: number): void {
		const seat = this.seat(userId);
		if (!seat) return;

		if (this.state === 'playing' && this.game) {
			this.game.forfeit(this.seats.indexOf(seat));
			this.note = `left:${seat.name}`;
			this.afterMove(now, -1);
		}

		// A game goes on (or its results stay) without them: their seat stays, asleep, until the next game.
		if (this.state !== 'waiting') {
			seat.gone = true;
			return;
		}

		this.seats.splice(this.seats.indexOf(seat), 1);
	}

	seen(userId: number, now: number): void {
		const seat = this.seat(userId);
		if (seat) seat.lastSeen = now;
	}

	start(hostId: number, now: number): void {
		this.requireHost(hostId);
		if (this.state === 'playing') throw new CopyWriterRefusal('already_started');

		for (let index = this.seats.length - 1; index >= 0; index--) if (this.seats[index].gone) this.seats.splice(index, 1);
		if (this.seats.length < COPYWRITER_SEATS.min) throw new CopyWriterRefusal('not_enough_players');

		// Each new game, the seats turn round.
		if (this.round > 0) this.seats.unshift(this.seats.pop()!);

		this.game = new CopyWriter(this.random);
		this.game.start(this.seats.length);
		this.state = 'playing';
		this.round++;
		this.pending = null;
		this.note = '';
		this.waitingSince.clear();
		this.botAt.clear();
		for (const seat of this.seats) seat.timeouts = 0;

		this.advance(now);
	}

	move(userId: number, keys: unknown, now: number): void {
		const seat = this.seat(userId);
		if (!seat) throw new CopyWriterRefusal('no_table');
		if (this.state !== 'playing' || !this.game) throw new CopyWriterRefusal('not_started');

		const index = this.seats.indexOf(seat);
		this.game.tick(now);
		if (!this.game.waitingFor(index)) throw new CopyWriterRefusal('not_your_turn');

		this.game.play(index, keys);
		seat.timeouts = 0;
		this.afterMove(now, index);
		this.advance(now);
	}

	/** The time goes by: robots type when they have thought, a player out of time gets a move played for them. */
	advance(now: number): void {
		const game = this.game;
		if (this.state !== 'playing' || !game) return;

		game.tick(now);
		if (game.finished) this.afterMove(now, -1);

		for (let guard = 0; guard < 16 && this.state === 'playing'; guard++) {
			let moved = false;

			for (let index = 0; index < this.seats.length && this.state === 'playing'; index++) {
				const seat = this.seats[index];

				if (!game.waitingFor(index)) {
					this.waitingSince.delete(index);
					this.botAt.delete(index);
					continue;
				}

				if (!this.waitingSince.has(index)) this.waitingSince.set(index, now);
				const since = this.waitingSince.get(index)!;

				if (seat.bot) {
					if (!this.botAt.has(index)) this.botAt.set(index, since + 700 + Math.floor(this.random() * 1300));
					if (now >= this.botAt.get(index)!) {
						game.bot(index);
						moved = true;
					}
				} else if (seat.gone || now - since >= this.turnMs) {
					seat.timeouts++;
					if (seat.gone || seat.timeouts >= MAX_TIMEOUTS) {
						this.note = `timeout:${seat.name}`;
						game.forfeit(index);
					} else game.bot(index);
					moved = true;
				}

				if (moved) {
					this.afterMove(now, index);
					break;
				}
			}

			if (!moved) break;
			game.tick(now);
			if (game.finished) this.afterMove(now, -1);
		}
	}

	/** After a move, the one who moved waits afresh (-1: everybody); a game over is counted. */
	private afterMove(now: number, mover: number): void {
		if (mover < 0) {
			this.waitingSince.clear();
			this.botAt.clear();
		} else {
			this.waitingSince.delete(mover);
			this.botAt.delete(mover);
		}

		if (!this.game?.finished || this.state !== 'playing') return;

		this.state = 'finished';
		const game = this.game;
		for (const winner of game.winners) this.seats[winner].wins++;

		// Counted even when somebody leaves right after (their leaving may be what ended it).
		const players = this.seats.map((seat, index) => ({ seat, index })).filter(({ seat }) => !seat.bot).map(({ seat, index }) => ({ id: seat.userId, won: game.winners.includes(index), reached: game.reached[index] ?? 0 }));
		this.pending = players.length ? { players } : null;
	}

	/** The people of the last game, once. */
	takeRecord(): CopyWriterResult | null {
		const result = this.pending;
		this.pending = null;
		return result;
	}

	/** A finished game's board no longer fits when the seats change. */
	private backToWaiting(): void {
		if (this.state === 'finished') {
			this.state = 'waiting';
			this.game = null;
			for (let index = this.seats.length - 1; index >= 0; index--) if (this.seats[index].gone) this.seats.splice(index, 1);
		}
	}

	private requireHost(userId: number): void {
		if (this.hostId() !== userId) throw new CopyWriterRefusal('not_host');
	}

	seat(userId: number): Seat | undefined {
		return this.seats.find((seat) => seat.userId === userId && !seat.gone);
	}

	/** The host: the first player who came and is still here (robots never host). */
	hostId(): number {
		let host: Seat | undefined;
		for (const seat of this.seats) if (!seat.bot && !seat.gone && (!host || seat.joined < host.joined)) host = seat;
		return host?.userId ?? 0;
	}

	summary(): CopyWriterSummary {
		return { id: this.id, host: this.seats.find((seat) => seat.userId === this.hostId())?.name ?? '', players: this.seats.filter((seat) => !seat.gone).length, size: this.size, state: this.state };
	}

	show(userId: number): CopyWriterTableView {
		const board = this.game?.view();
		return {
			id: this.id,
			state: this.state,
			size: this.size,
			host: this.hostId() === userId,
			round: this.round,
			phase: board?.phase ?? '',
			length: board?.length ?? 0,
			row: board?.row ?? '',
			stepMs: board?.stepMs ?? 760,
			timeLeft: board?.timeLeft ?? 0,
			elapsed: board?.elapsed ?? 0,
			answerMs: board?.answerMs ?? 0,
			note: this.note,
			winners: this.state === 'finished' && this.game ? this.game.winners.map((index) => this.seats[index]?.userId ?? 0) : [],
			players: this.seats.map((seat, index) => ({
				userId: seat.userId,
				name: seat.name,
				colour: seat.colour,
				bot: seat.bot,
				wins: seat.wins,
				you: seat.userId === userId,
				awake: this.game ? (this.game.awake[index] ?? true) : true,
				answered: this.game ? this.game.phase === 'answer' && this.game.answered(index) : false,
				reached: this.game?.reached[index] ?? 0
			}))
		};
	}
}

const clampSize = (size: number) => Math.max(COPYWRITER_SEATS.min, Math.min(COPYWRITER_SEATS.max, Number.isFinite(size) ? Math.trunc(size) : COPYWRITER_SEATS.default));

const MAX_TABLES = 10;
/** A player not heard of for this long has gone. */
const GONE_MS = 20_000;

/** The Copy Writer tables of this server, kept in memory; everything moves on when somebody asks (no timers). */
export class CopyWriterTables {
	private readonly tables = new Map<number, CopyWriterTable>();
	private readonly tableOf = new Map<number, number>();
	private nextId = 1;

	constructor(
		private readonly random: () => number = Math.random,
		public onFinish: (result: CopyWriterResult) => void = () => undefined
	) {}

	/** The tables waiting for players, for the Games page. */
	open(): number {
		return [...this.tables.values()].filter((table) => table.state !== 'playing').length;
	}

	view(user: CopyWriterPlayer, now: number): CopyWriterView {
		// Seen first, so the one asking is never taken out as gone.
		this.find(user.id)?.seen(user.id, now);
		this.tidy(now);
		const table = this.find(user.id);
		return { userId: user.id, table: table ? table.show(user.id) : null, tables: [...this.tables.values()].map((each) => each.summary()) };
	}

	act(user: CopyWriterPlayer, action: CopyWriterAction, body: { tableId?: unknown; size?: unknown; keys?: unknown }, now: number): CopyWriterView {
		this.find(user.id)?.seen(user.id, now);
		this.tidy(now);

		if (action === 'create') {
			this.leave(user.id, now);
			if (this.tables.size >= MAX_TABLES) throw new CopyWriterRefusal('too_many_tables');
			const table = new CopyWriterTable(this.nextId++, typeof body.size === 'number' ? body.size : COPYWRITER_SEATS.default, this.random);
			table.join(user.id, user.name, user.colour, now);
			this.tables.set(table.id, table);
			this.tableOf.set(user.id, table.id);
		} else if (action === 'join') {
			const table = typeof body.tableId === 'number' ? this.tables.get(body.tableId) : undefined;
			if (!table) throw new CopyWriterRefusal('no_table');
			if (this.tableOf.get(user.id) !== table.id) {
				if (table.state === 'playing') throw new CopyWriterRefusal('already_started');
				if (table.summary().players >= table.size) throw new CopyWriterRefusal('table_full');
				this.leave(user.id, now);
				table.join(user.id, user.name, user.colour, now);
				this.tableOf.set(user.id, table.id);
			}
		} else if (action === 'leave') {
			this.leave(user.id, now);
		} else {
			const table = this.find(user.id);
			if (!table) throw new CopyWriterRefusal('no_table');
			table.advance(now);

			if (action === 'size') table.setSize(user.id, typeof body.size === 'number' ? body.size : table.size);
			else if (action === 'bot') table.addBot(user.id, now);
			else if (action === 'bot-remove') table.removeBot(user.id);
			else if (action === 'start') table.start(user.id, now);
			else if (action === 'type') table.move(user.id, body.keys, now);

			this.record(table);
		}

		return this.view(user, now);
	}

	private find(userId: number): CopyWriterTable | undefined {
		const id = this.tableOf.get(userId);
		return id === undefined ? undefined : this.tables.get(id);
	}

	private leave(userId: number, now: number): void {
		const table = this.find(userId);
		this.tableOf.delete(userId);
		if (!table) return;

		table.advance(now);
		table.leave(userId, now);
		this.record(table);
		if (table.hostId() === 0) this.close(table);
	}

	private close(table: CopyWriterTable): void {
		this.tables.delete(table.id);
		for (const [userId, id] of this.tableOf) if (id === table.id) this.tableOf.delete(userId);
	}

	/** Moves every table on (robots type even while their humans look away), takes out who has gone, closes the empty. */
	private tidy(now: number): void {
		for (const table of [...this.tables.values()]) {
			for (const seat of [...table.seats]) {
				if (!seat.bot && !seat.gone && now - seat.lastSeen > GONE_MS) {
					this.tableOf.delete(seat.userId);
					table.advance(now);
					table.leave(seat.userId, now);
				}
			}

			table.advance(now);
			this.record(table);
			if (table.hostId() === 0) this.close(table);
		}
	}

	private record(table: CopyWriterTable): void {
		const result = table.takeRecord();
		if (result) this.onFinish(result);
	}
}
