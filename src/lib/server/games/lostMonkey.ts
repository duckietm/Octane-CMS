import { newSeed, replayScore } from '#lib/games/lostmonkey/replay.ts';
import { ISLAND_GAMES } from '#lib/games/lostmonkey/rules.ts';
import { LOSTMONKEY_FURNI, LOSTMONKEY_GAMES, LOSTMONKEY_PET, LOSTMONKEY_LEVELS, LOSTMONKEY_NAME, lostMonkeyBadge, lostMonkeyLevel, type LostMonkeyAction, type LostMonkeyGame, type LostMonkeyIslandView, type LostMonkeyScoreNote } from '#lib/games/lostMonkey.ts';

/**
 * Lost Monkey's islands, ported from the hotel (Polaris LostMonkeyIsland and LostMonkeyManager): each player's island,
 * kept in the database and in memory while it is played, the actions on it (pick bananas, feed, wash, the TV, sleep,
 * buy bananas, build and launch the rocket), and the island's games (Jungle Jam, Banana Drama, Copy Writer): started
 * here with a seed, played in the browser, and played again here from the page's moves to score them (their coins, and
 * their points in the Games page's scores). A score the page merely claims counts for nothing.
 */

/** An action refused on an island; its code says why (LOSTMONKEY_REFUSALS). */
export class LostMonkeyRefusal extends Error {
	constructor(public readonly code: string) {
		super(code);
	}
}

const TREES = 3;
const BUNCHES = 3;
/** A tree grows a bunch back in this time. */
const REGROW_MS = 15 * 60_000;
/** The needs go from 100 to 0 in these times (hunger, energy awake, hygiene, fun). */
const HUNGER_MS = 10 * 3_600_000;
const ENERGY_MS = 14 * 3_600_000;
const HYGIENE_MS = 18 * 3_600_000;
const FUN_MS = 8 * 3_600_000;
/** Asleep, the energy comes back from 0 to 100 in this time. */
const SLEEP_MS = 20 * 60_000;
const TV_COOLDOWN_MS = 30_000;
const BANANA_HUNGER = 20;
const BANANA_PRICE = 4;
/** The coins each part of the rocket costs, from the bare workbench to the rocket ready to fly. */
const PARTS = [25, 40, 60, 80, 110, 150, 200];
export const ROCKET_READY = PARTS.length;
const LAUNCH_REWARD = 100;
/** The coins the island's games can give a day. */
export const DAILY_COINS = 400;
/** The most coins one game gives (a tenth of its score). */
export const GAME_COINS = 80;
/** The treasure chest's coins, once a day (besides the games' DAILY_COINS). */
export const CHEST_COINS = 15;
const DAY_MS = 86_400_000;

const clamp = (value: number) => Math.max(0, Math.min(100, value));
const floorMod = (value: number, by: number) => ((Math.trunc(value) % by) + by) % by;

/** A player's island: the monkey's needs (0 to 100, going down with time), its bananas and coins, the trees, the rocket. Pure rules: the time is given. */
export class LostMonkeyIsland {
	hunger = 80;
	energy = 90;
	hygiene = 90;
	fun = 70;
	bananas = 3;
	coins = 20;
	rocket = 0;
	launches = 0;
	colour = 0;
	/** The monkey's name, chosen with its colour on the first visit. */
	name = '';
	created = false;
	asleep = false;
	tvAt = 0;
	treeAt = [0, 0, 0];
	treeBunches = [BUNCHES, BUNCHES, BUNCHES];
	updated = 0;
	coinDay = 0;
	coinsToday = 0;
	/** The day the chest was last opened (-1: never). */
	chestDay = -1;
	/** The experience: every coin earned (games, chest, launches) is a point; the level comes from it. */
	xp = 0;
	/** The levels whose badge the hotel has given. */
	badgeLevel = 0;
	/** The furni of LOSTMONKEY_FURNI the hotel has given (their item names). */
	furni: string[] = [];

	/** A new island, its trees full. */
	static fresh(now: number, colour: number): LostMonkeyIsland {
		const island = new LostMonkeyIsland();
		island.updated = now;
		island.colour = floorMod(colour, 9);
		island.treeAt = [now, now, now];
		return island;
	}

	/** The time passes: the needs go down (the energy comes back while asleep), the trees grow. */
	advance(now: number): void {
		const elapsed = Math.max(0, now - this.updated);
		if (elapsed <= 0) return;

		this.hunger = clamp(this.hunger - (100 * elapsed) / HUNGER_MS);
		this.hygiene = clamp(this.hygiene - (100 * elapsed) / HYGIENE_MS);
		this.fun = clamp(this.fun - (100 * elapsed) / FUN_MS);
		this.energy = clamp(this.asleep ? this.energy + (100 * elapsed) / SLEEP_MS : this.energy - (100 * elapsed) / ENERGY_MS);

		// Rested, the monkey wakes up on its own.
		if (this.asleep && this.energy >= 100) this.asleep = false;

		for (let tree = 0; tree < TREES; tree++) {
			while (this.treeBunches[tree] < BUNCHES && now - this.treeAt[tree] >= REGROW_MS) {
				this.treeBunches[tree]++;
				this.treeAt[tree] += REGROW_MS;
			}
			if (this.treeBunches[tree] >= BUNCHES) this.treeAt[tree] = now;
		}

		this.updated = now;
	}

	private awake(): void {
		if (this.asleep) throw new LostMonkeyRefusal('asleep');
	}

	/** Picks the bunches of a tree: three bananas a bunch. */
	harvest(tree: number): void {
		this.awake();
		if (!Number.isInteger(tree) || tree < 0 || tree >= TREES) throw new LostMonkeyRefusal('no_tree');
		if (this.treeBunches[tree] === 0) throw new LostMonkeyRefusal('no_bananas');
		if (this.treeBunches[tree] === BUNCHES) this.treeAt[tree] = this.updated;

		this.bananas += this.treeBunches[tree] * 3;
		this.treeBunches[tree] = 0;
	}

	feed(): void {
		this.awake();
		if (this.bananas <= 0) throw new LostMonkeyRefusal('no_bananas');
		if (this.hunger >= 100) throw new LostMonkeyRefusal('not_hungry');

		this.bananas--;
		this.hunger = clamp(this.hunger + BANANA_HUNGER);
		this.fun = clamp(this.fun + 2);
	}

	wash(): void {
		this.awake();
		this.hygiene = 100;
	}

	watchTv(now: number): void {
		this.awake();
		if (now - this.tvAt < TV_COOLDOWN_MS) throw new LostMonkeyRefusal('too_soon');

		this.tvAt = now;
		this.fun = clamp(this.fun + 30);
		this.energy = clamp(this.energy - 3);
	}

	sleep(): void {
		this.asleep = true;
	}

	wake(): void {
		this.asleep = false;
	}

	buyBananas(count: number): void {
		this.awake();
		if (!Number.isInteger(count) || count <= 0 || count > 20) throw new LostMonkeyRefusal('bad_count');
		if (this.coins < count * BANANA_PRICE) throw new LostMonkeyRefusal('no_coins');

		this.coins -= count * BANANA_PRICE;
		this.bananas += count;
	}

	/** The next part of the rocket, bought with coins. */
	buildRocket(): void {
		this.awake();
		if (this.rocket >= ROCKET_READY) throw new LostMonkeyRefusal('rocket_ready');
		if (this.coins < PARTS[this.rocket]) throw new LostMonkeyRefusal('no_coins');

		this.coins -= PARTS[this.rocket];
		this.rocket++;
	}

	/** The treasure chest, once a day: its coins. */
	openChest(day: number): number {
		this.awake();
		if (this.chestDay === day) throw new LostMonkeyRefusal('chest_empty');

		this.chestDay = day;
		this.coins += CHEST_COINS;
		this.xp += CHEST_COINS;
		return CHEST_COINS;
	}

	/** The rocket flies: the monkey sees the world and comes back for another one. */
	launch(): void {
		this.awake();
		if (this.rocket < ROCKET_READY) throw new LostMonkeyRefusal('rocket_not_ready');

		this.rocket = 0;
		this.launches++;
		this.coins += LAUNCH_REWARD;
		this.xp += LAUNCH_REWARD;
		this.fun = 100;
	}

	/** One of the island's games is played: it tires and amuses the monkey. */
	play(): void {
		this.awake();
		if (this.energy < 10) throw new LostMonkeyRefusal('too_tired');

		this.energy = clamp(this.energy - 8);
		this.fun = clamp(this.fun + 15);
	}

	/** The coins of a game, a tenth of its score, within the day's limit; answers the coins given. */
	reward(score: number, day: number): number {
		if (day !== this.coinDay) {
			this.coinDay = day;
			this.coinsToday = 0;
		}

		const coins = Math.max(0, Math.min(DAILY_COINS - this.coinsToday, Math.min(GAME_COINS, Math.trunc(score / 10))));
		this.coins += coins;
		this.coinsToday += coins;
		this.xp += coins;
		return coins;
	}

	setColour(colour: number): void {
		this.colour = floorMod(Number.isFinite(colour) ? colour : 0, 9);
	}

	/** The first visit: the monkey gets its colour and its name. */
	create(colour: number, name: string): void {
		const clean = (name ?? '').trim().replace(/\s+/g, ' ');
		if (!LOSTMONKEY_NAME.test(clean)) throw new LostMonkeyRefusal('bad_name');

		this.setColour(colour);
		this.name = clean;
		this.created = true;
	}

	/** The monkey's level, from 1; 0 before it is chosen. */
	level(): number {
		return this.created ? lostMonkeyLevel(this.xp) : 0;
	}

	/** The furni due and not given yet: those of the levels reached, and the gift of this month. */
	furniDue(now: number): string[] {
		if (!this.created) return [];
		const month = new Date(now).getUTCMonth() + 1;
		return LOSTMONKEY_FURNI.filter((each) => !this.furni.includes(each.item) && (each.level !== undefined ? this.level() >= each.level : each.month === month)).map((each) => each.item);
	}

	/** The monkey's mood, from 0 (happy) to 4 (miserable): the lowest of its needs. */
	mood(): number {
		const lowest = Math.min(this.hunger, this.energy, this.hygiene, this.fun);
		return lowest >= 70 ? 0 : lowest >= 50 ? 1 : lowest >= 30 ? 2 : lowest >= 15 ? 3 : 4;
	}

	/** What is saved. */
	toJson() {
		return {
			hunger: this.hunger,
			energy: this.energy,
			hygiene: this.hygiene,
			fun: this.fun,
			bananas: this.bananas,
			coins: this.coins,
			rocket: this.rocket,
			launches: this.launches,
			colour: this.colour,
			name: this.name,
			created: this.created,
			asleep: this.asleep,
			tvAt: this.tvAt,
			trees: [...this.treeBunches],
			treeAt: [...this.treeAt],
			updated: this.updated,
			coinDay: this.coinDay,
			coinsToday: this.coinsToday,
			chestDay: this.chestDay,
			xp: this.xp,
			badgeLevel: this.badgeLevel,
			furni: [...this.furni]
		};
	}

	/** An island saved before; a damaged one starts again. */
	static fromJson(raw: unknown, now: number): LostMonkeyIsland {
		const island = LostMonkeyIsland.fresh(now, 0);
		const json = (raw ?? {}) as Record<string, unknown>;
		const number = (key: string): number => {
			const value = json[key];
			if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(key);
			return value;
		};

		try {
			island.hunger = clamp(number('hunger'));
			island.energy = clamp(number('energy'));
			island.hygiene = clamp(number('hygiene'));
			island.fun = clamp(number('fun'));
			island.bananas = Math.max(0, Math.trunc(number('bananas')));
			island.coins = Math.max(0, Math.trunc(number('coins')));
			island.rocket = Math.max(0, Math.min(ROCKET_READY, Math.trunc(number('rocket'))));
			island.launches = Math.max(0, Math.trunc(number('launches')));
			island.colour = floorMod(number('colour'), 9);
			island.name = typeof json.name === 'string' ? json.name : '';
			island.created = json.created === true;
			island.asleep = json.asleep === true;
			island.tvAt = number('tvAt');
			island.updated = number('updated');
			island.coinDay = typeof json.coinDay === 'number' ? json.coinDay : 0;
			island.coinsToday = typeof json.coinsToday === 'number' ? json.coinsToday : 0;
			island.chestDay = typeof json.chestDay === 'number' ? json.chestDay : -1;
			// An island from before the levels: the coins its rockets brought in count.
			island.xp =
				typeof json.xp === 'number' && json.xp >= 0
					? Math.trunc(json.xp)
					: island.launches * (PARTS.reduce((sum, part) => sum + part, 0) + LAUNCH_REWARD) + PARTS.slice(0, island.rocket).reduce((sum, part) => sum + part, 0);
			island.furni = Array.isArray(json.furni) ? json.furni.filter((item): item is string => LOSTMONKEY_FURNI.some((each) => each.item === item)) : [];
			island.badgeLevel = typeof json.badgeLevel === 'number' ? Math.max(0, Math.min(LOSTMONKEY_LEVELS.length, Math.trunc(json.badgeLevel))) : 0;

			const trees = json.trees;
			const grown = json.treeAt;
			if (!Array.isArray(trees) || !Array.isArray(grown)) throw new Error('trees');

			for (let tree = 0; tree < TREES && tree < trees.length; tree++) {
				island.treeBunches[tree] = Math.max(0, Math.min(BUNCHES, Math.trunc(Number(trees[tree]) || 0)));
				island.treeAt[tree] = Number(grown[tree]) || now;
			}
		} catch {
			return LostMonkeyIsland.fresh(now, 0);
		}

		return island;
	}

	/** What the player sees: the state, and when the trees grow their next bunch. */
	view(now: number, day = Math.floor(now / DAY_MS)): LostMonkeyIslandView {
		const saved = this.toJson();
		return {
			hunger: saved.hunger,
			energy: saved.energy,
			hygiene: saved.hygiene,
			fun: saved.fun,
			bananas: saved.bananas,
			coins: saved.coins,
			rocket: saved.rocket,
			launches: saved.launches,
			colour: saved.colour,
			name: saved.name,
			created: saved.created,
			asleep: saved.asleep,
			trees: saved.trees,
			coinsToday: saved.coinsToday,
			nextBunch: this.treeBunches.map((bunches, tree) => (bunches >= BUNCHES ? 0 : Math.max(0, this.treeAt[tree] + REGROW_MS - now))),
			parts: [...PARTS],
			rocketReady: ROCKET_READY,
			bananaPrice: BANANA_PRICE,
			mood: this.mood(),
			dailyCoins: DAILY_COINS,
			gameCoins: GAME_COINS,
			launchReward: LAUNCH_REWARD,
			level: this.level(),
			xp: this.xp,
			badgeLevel: this.badgeLevel,
			furni: [...this.furni],
			chestFull: this.chestDay !== day,
			chestCoins: CHEST_COINS,
			chestIn: this.chestDay !== day ? 0 : Math.max(0, (day + 1) * DAY_MS - now),
			tvIn: Math.max(0, this.tvAt + TV_COOLDOWN_MS - now)
		};
	}
}

/** Where the islands are kept (the database; a map in the tests). */
export interface LostMonkeyStore {
	load(userId: number): Promise<string | null>;
	save(userId: number, state: string): Promise<void>;
}

/** A game of the island played to its end, for the scores: a win from WIN_SCORE. */
export interface LostMonkeyScore {
	userId: number;
	game: LostMonkeyGame;
	score: number;
	won: boolean;
}

/** The shortest and longest game that counts, and the score that counts as a win. */
/** A game's end as the player sees it. */
type Scored = { coins: number; counted: number; note?: LostMonkeyScoreNote };

const SHORTEST_MS = 15_000;
/** How much faster than the server's a page's clock may run over a game. */
const CLOCK_SLACK_MS = 1000;
const LONGEST_MS = 10 * 60_000;
export const WIN_SCORE = 1500;

/**
 * The most a game played this long can give: the game's best score, in proportion for a game stopped early (the time
 * on the server is a little longer than on the page, which only gives some room).
 */
export const mostScore = (game: LostMonkeyGame, playedMs: number): number => {
	const rules = ISLAND_GAMES[game];
	return Math.ceil(rules.best * Math.min(1, playedMs / rules.ms));
};
/** The islands kept in memory at most (the oldest go first: they are in the database). */
const KEPT = 2000;

export class LostMonkeyIslands {
	private readonly islands = new Map<number, LostMonkeyIsland>();
	private readonly loading = new Map<number, Promise<LostMonkeyIsland>>();
	private readonly plays = new Map<number, { at: number; game: LostMonkeyGame; seed: number }>();
	/** The players whose badges are being given now (one at a time, so a double click never gives one twice). */
	private readonly giving = new Set<number>();
	/** Gives a badge in the hotel (throws when it can not now: it is tried again at the next action). */
	giveBadge: ((userId: number, code: string) => Promise<void>) | null = null;
	/** Gives a furni in the hotel, by its item name (throws when it can not now: it is tried again at the next action). */
	giveFurni: ((userId: number, item: string) => Promise<void>) | null = null;
	/** Gives the monkey as a pet in the hotel, with its name and colour (throws when it can not now). */
	givePet: ((userId: number, name: string, colour: number) => Promise<void>) | null = null;
	/** The rewards that failed already (their error is written once). */
	private readonly failed = new Set<string>();

	constructor(
		private readonly store: LostMonkeyStore,
		/** Called for every island game that ends in time. */
		public onScore: (score: LostMonkeyScore) => void = () => undefined,
		/** Each game's seed (random; the tests give their own). */
		private readonly seeds: () => number = newSeed
	) {}

	/** The players in one of the island's games now, for the Games page; a game left without its end stops counting when its time is up. */
	playing(now: number): number {
		return [...this.plays.values()].filter((play) => now - play.at <= LONGEST_MS).length;
	}

	private async island(userId: number, now: number): Promise<LostMonkeyIsland> {
		let island = this.islands.get(userId);

		if (!island) {
			let pending = this.loading.get(userId);
			if (!pending) {
				// An island that can not be read now is not a new one: a fresh island would be saved over it.
				pending = this.store.load(userId).then((state) => {
					if (state === null) return LostMonkeyIsland.fresh(now, userId);
					try {
						return LostMonkeyIsland.fromJson(JSON.parse(state), now);
					} catch {
						return LostMonkeyIsland.fresh(now, userId);
					}
				});
				this.loading.set(userId, pending);
			}

			try {
				island = this.islands.get(userId) ?? (await pending);
			} finally {
				this.loading.delete(userId);
			}

			if (!this.islands.has(userId)) {
				if (this.islands.size >= KEPT) this.islands.delete(this.islands.keys().next().value!);
				this.islands.set(userId, island);
			}
			island = this.islands.get(userId)!;
		}

		island.advance(now);
		return island;
	}

	/** The colour of the player's monkey, -1 before they chose one (for Copy Writer). */
	async colourOf(userId: number, now: number): Promise<number> {
		const island = await this.island(userId, now);
		return island.created ? island.colour : -1;
	}

	async view(userId: number, now: number): Promise<LostMonkeyIslandView> {
		return (await this.island(userId, now)).view(now);
	}

	async act(userId: number, action: LostMonkeyAction, body: Record<string, unknown>, now: number, day = Math.floor(now / DAY_MS)): Promise<LostMonkeyIslandView> {
		const island = await this.island(userId, now);
		let scored: Scored | undefined;
		let seed: number | undefined;

		if (!island.created && action !== 'create') throw new LostMonkeyRefusal('not_created');

		if (action === 'create') island.create(intOf(body, 'colour'), typeof body.name === 'string' ? body.name : '');
		else if (action === 'colour') island.setColour(intOf(body, 'colour'));
		else if (action === 'harvest') island.harvest(intOf(body, 'tree'));
		else if (action === 'feed') island.feed();
		else if (action === 'wash') island.wash();
		else if (action === 'tv') island.watchTv(now);
		else if (action === 'sleep') island.sleep();
		else if (action === 'wake') island.wake();
		else if (action === 'bananas') island.buyBananas(intOf(body, 'count'));
		else if (action === 'build') island.buildRocket();
		else if (action === 'launch') island.launch();
		else if (action === 'chest') island.openChest(day);
		else if (action === 'play') seed = this.play(userId, island, body, now);
		else if (action === 'score') scored = this.score(userId, island, body, now, day);

		await this.store.save(userId, JSON.stringify(island.toJson()));
		const given = await this.rewards(userId, island, now);
		const view = { ...island.view(now, day), ...(given.badges.length > 0 && { newBadges: given.badges }), ...(given.furni.length > 0 && { newFurni: given.furni }) };
		if (seed !== undefined) return { ...view, gameSeed: seed };
		return scored ? { ...view, coinsWon: scored.coins, scoreCounted: scored.counted, ...(scored.note && { scoreNote: scored.note }) } : view;
	}

	/**
	 * The rewards due and not given yet: the badges of the levels reached (in order) and the furni (each on its own).
	 * Answers what was given; one that fails waits for the next action.
	 */
	private async rewards(userId: number, island: LostMonkeyIsland, now: number): Promise<{ badges: number[]; furni: string[] }> {
		const given = { badges: [] as number[], furni: [] as string[] };
		const giveBadge = this.giveBadge;
		const giveFurni = this.giveFurni;
		const badgesDue = giveBadge !== null && island.badgeLevel < island.level();
		const furniDue = giveFurni !== null || this.givePet !== null ? island.furniDue(now) : [];
		if ((!badgesDue && furniDue.length === 0) || this.giving.has(userId)) return given;

		this.giving.add(userId);
		try {
			while (giveBadge && island.badgeLevel < island.level()) {
				const level = island.badgeLevel + 1;
				try {
					await giveBadge(userId, lostMonkeyBadge(level));
				} catch (cause) {
					this.warn(`the badge of level ${level}`, cause);
					break;
				}
				island.badgeLevel = level;
				given.badges.push(level);
			}
			for (const item of furniDue) {
				try {
					if (item === LOSTMONKEY_PET) {
						if (!this.givePet) continue;
						await this.givePet(userId, island.name, island.colour);
					} else {
						if (!giveFurni) continue;
						await giveFurni(userId, item);
					}
				} catch (cause) {
					this.warn(`the furni ${item}`, cause);
					continue;
				}
				island.furni.push(item);
				given.furni.push(item);
			}
			if (given.badges.length + given.furni.length > 0) await this.store.save(userId, JSON.stringify(island.toJson()));
		} finally {
			this.giving.delete(userId);
		}
		return given;
	}

	/** A reward the hotel did not take: said once per reward and cause (it is tried again at each action). */
	private warn(what: string, cause: unknown): void {
		const message = (cause as Error)?.message ?? String(cause);
		if (this.failed.has(`${what}:${message}`)) return;
		this.failed.add(`${what}:${message}`);
		console.error(`[games] could not give the Lost Monkey reward ${what} (tried again at the next action):`, message);
	}

	/** A game starts: answers its seed (its chance), with which the page plays it and the server plays it again. */
	private play(userId: number, island: LostMonkeyIsland, body: Record<string, unknown>, now: number): number {
		const game = LOSTMONKEY_GAMES.find((each) => each === body.game);
		if (!game) throw new LostMonkeyRefusal('no_game');

		island.play();
		const seed = this.seeds();
		this.plays.set(userId, { at: now, game, seed });
		return seed;
	}

	/** A game's end: its score, no more than it could have grown in the time played; only a game of a sensible length counts. */
	private score(userId: number, island: LostMonkeyIsland, body: Record<string, unknown>, now: number, day: number): Scored {
		const play = this.plays.get(userId);
		if (!play) throw new LostMonkeyRefusal('no_game');
		this.plays.delete(userId);

		const played = now - play.at;
		if (played < SHORTEST_MS || played > LONGEST_MS) return { coins: 0, counted: 0, note: 'short' };

		// The score is the server's own: the game played again from its seed and the page's moves, never longer than
		// the time that passed here (a page's clock starts after the server's, so it is always a little shorter).
		const endAt = body.endAt;
		if (typeof endAt !== 'number' || endAt > played + CLOCK_SLACK_MS) return { coins: 0, counted: 0, note: 'moves' };
		const replayed = replayScore(play.game, play.seed, body.moves, endAt);
		if (replayed === null) return { coins: 0, counted: 0, note: 'moves' };

		const score = Math.min(replayed, mostScore(play.game, played));
		this.onScore({ userId, game: play.game, score, won: score >= WIN_SCORE });
		const coins = island.reward(score, day);
		const tenth = Math.trunc(score / 10);
		return { coins, counted: score, note: coins >= tenth ? undefined : coins < Math.min(tenth, GAME_COINS) ? 'daily' : 'game' };
	}
}

const intOf = (body: Record<string, unknown>, key: string): number => {
	const value = body[key];
	return typeof value === 'number' && Number.isFinite(value) ? Math.trunc(value) : -1;
};
