import { describe, expect, it } from 'vitest';
import { BIG_PARACHUTE, FASTFOOD, MISSILE, SHIELD, fastFoodFly } from '#lib/games/fastFood.ts';
import { FastFoodMatch, FastFoodRefusal, FastFoodTables, type FastFoodResult, type Plate } from './fastFood';

// The Polaris FastFoodMatchTest, ported: the same rules must hold here.
const NOW = 1_000_000;
const STEP = FASTFOOD.stepMs;
const go = () => NOW + FASTFOOD.countdownMs;

/** A repeatable random, as Java's `new Random(seed)` is in the original tests. */
const seeded = (seed: number) => () => {
	seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
	return seed / 2_147_483_648;
};

const refusal = (run: () => void): string => {
	try {
		run();
	} catch (caught) {
		if (caught instanceof FastFoodRefusal) return caught.code;
		throw caught;
	}
	return '';
};

/** Two players (1 and 2) at their tables, the game started (after the countdown). */
const game = (plates: number, powers: boolean) => {
	const match = new FastFoodMatch(1, { tables: 2, plates, bots: true, powers }, seeded(5));
	match.join(1, 'P1', '', NOW);
	match.join(2, 'P2', '', NOW);
	match.start(1, NOW);
	match.advance(go());
	return match;
};

const plate = (match: FastFoodMatch, userId: number) => match.player(userId)!.plate!;
const ended = (each: Plate) => each.phase === 'landed' || each.phase === 'crashed';

/** The height a plate needs to brake to a safe landing from its speed now. */
const need = (each: Plate) => {
	const brake = FASTFOOD.foods[each.food].brake * (each.big ? FASTFOOD.bigBrake : 1);
	return (each.v * each.v - FASTFOOD.safeSpeed * FASTFOOD.safeSpeed) / (2 * brake);
};

const fallTo = (match: FastFoodMatch, userId: number, height: number, now: number) => {
	while (plate(match, userId).y > height) match.advance((now += STEP));
	return now;
};

const settle = (match: FastFoodMatch, userId: number, now: number) => {
	const each = plate(match, userId);
	for (let i = 0; i < 3000 && !ended(each); i++) match.advance((now += STEP));
	return now;
};

/** Drops a plate and opens its parachute this much above the height it needs. */
const serve = (match: FastFoodMatch, userId: number, margin: number, now: number) => {
	match.drop(userId, now);
	const each = plate(match, userId);
	while (each.y > need(each) + margin) match.advance((now += STEP));
	match.chute(userId, -1, now);
	return settle(match, userId, now);
};

describe('Fast Food', () => {
	it('needs two players', () => {
		const match = new FastFoodMatch(1, { tables: 3, plates: 6, bots: true, powers: true }, seeded(1));
		match.join(1, 'P1', '', NOW);
		expect(refusal(() => match.start(1, NOW))).toBe('not_enough_players');
		match.addBot(1, NOW);
		match.start(1, NOW);
		expect(match.state).toBe('countdown');
		expect(match.hostId()).toBe(1);
	});

	it('loses a plate never braked, and brings the next after the plate timer', () => {
		const match = game(6, false);
		match.drop(1, go());
		const now = settle(match, 1, go());
		const lost = plate(match, 1);
		expect(lost.phase).toBe('crashed');
		expect(match.player(1)!.stars).toBe(0);
		match.advance(now + FASTFOOD.plateTimerMs + STEP);
		expect(plate(match, 1).id).not.toBe(lost.id);
		expect(plate(match, 1).phase).toBe('hanging');
	});

	it('serves a star with a parachute opened in time', () => {
		const match = game(6, false);
		serve(match, 1, 0.05, go());
		expect(plate(match, 1).phase).toBe('landed');
		expect(match.player(1)!.stars).toBe(1);
	});

	it('loses the plate with a parachute opened too late', () => {
		const match = game(6, false);
		let now = go();
		match.drop(1, now);
		const each = plate(match, 1);
		while (each.y > need(each) * 0.4) match.advance((now += STEP));
		match.chute(1, -1, now);
		settle(match, 1, now);
		expect(each.phase).toBe('crashed');
	});

	it('opens the parachute when the player saw it', () => {
		const match = game(6, false);
		let now = go();
		match.drop(1, now);
		const each = plate(match, 1);
		while (each.y > need(each) + 0.04) match.advance((now += STEP));
		const seen = now - go();
		// The click arrives 200 ms later, when opening now would be too late.
		now += 200;
		match.advance(now);
		match.chute(1, seen, now);
		settle(match, 1, now);
		expect(each.phase).toBe('landed');
	});

	it('counts a click too old only as late as allowed', () => {
		const match = game(6, false);
		let now = go();
		match.drop(1, now);
		now = fallTo(match, 1, 0.5, now);
		const elapsed = now - go();
		match.chute(1, 0, now);
		expect(plate(match, 1).phase).toBe('chute');
		expect(plate(match, 1).chuteAt).toBe(go() + Math.floor((elapsed - FASTFOOD.lagMs) / STEP) * STEP);
	});

	it('loses the plate dropped before the start, and waits the penalty', () => {
		const match = new FastFoodMatch(1, { tables: 2, plates: 6, bots: true, powers: false }, seeded(5));
		match.join(1, 'P1', '', NOW);
		match.join(2, 'P2', '', NOW);
		match.start(1, NOW);
		match.drop(1, NOW + 1000);
		const each = plate(match, 1);
		expect(each.falseStart).toBe(true);
		expect(refusal(() => match.chute(1, -1, NOW + 1200))).toBe('no_plate');
		const now = settle(match, 1, NOW + 1000);
		expect(each.phase).toBe('crashed');
		expect(match.log.some((event) => event.type === 'falsestart')).toBe(true);
		match.advance(now + FASTFOOD.plateTimerMs + STEP);
		expect(plate(match, 1).id).toBe(each.id);
		match.advance(now + FASTFOOD.plateTimerMs + FASTFOOD.falseStartPenaltyMs + STEP);
		expect(plate(match, 1).id).not.toBe(each.id);
	});

	it('bursts the parachute of the player in the lead with a missile', () => {
		const match = game(6, true);
		let now = go();
		match.player(1)!.held = MISSILE;
		match.drop(2, now);
		now = fallTo(match, 2, 0.75, now);
		match.chute(2, -1, now);
		match.usePower(1, now);
		expect(match.player(1)!.held).toBe(0);
		now += FASTFOOD.missileMs + STEP;
		match.advance(now);
		const each = plate(match, 2);
		expect(each.phase).toBe('broken');
		settle(match, 2, now);
		expect(each.phase).toBe('crashed');
	});

	it('stops a missile with a shield', () => {
		const match = game(6, true);
		let now = go();
		match.player(1)!.held = MISSILE;
		match.player(2)!.held = SHIELD;
		match.usePower(2, now);
		match.drop(2, now);
		now = fallTo(match, 2, 0.8, now);
		match.chute(2, -1, now);
		match.usePower(1, now);
		now += FASTFOOD.missileMs + STEP;
		match.advance(now);
		const each = plate(match, 2);
		expect(each.phase).toBe('chute');
		expect(each.shield).toBe(false);
		settle(match, 2, now);
		expect(each.phase).toBe('landed');
	});

	it('fires no missile without a plate in the air', () => {
		const match = game(6, true);
		match.player(1)!.held = MISSILE;
		expect(refusal(() => match.usePower(1, go()))).toBe('no_target');
	});

	it('opens the big parachute at the last moment', () => {
		const match = game(6, true);
		let now = go();
		match.player(1)!.held = BIG_PARACHUTE;
		match.usePower(1, now);
		match.drop(1, now);
		const each = plate(match, 1);
		expect(each.big).toBe(true);
		now = fallTo(match, 1, 0.06, now);
		match.chute(1, -1, now);
		settle(match, 1, now);
		expect(each.phase).toBe('landed');
	});

	it('lets the first to serve all plates win, recorded once', () => {
		const match = game(3, false);
		let now = go();
		for (let served = 0; served < 3; served++) {
			while (plate(match, 1).phase !== 'hanging' || plate(match, 1).readyAt > now) match.advance((now += STEP));
			now = serve(match, 1, 0.08, now);
		}
		expect(match.state).toBe('finished');
		expect(match.winners).toEqual([1]);
		expect(match.takeRecord()).toBe(true);
		expect(match.takeRecord()).toBe(false);
	});

	it('lets robots play a whole game', () => {
		const match = new FastFoodMatch(1, { tables: 3, plates: 6, bots: true, powers: true }, seeded(11));
		match.join(1, 'P1', '', NOW);
		match.addBot(1, NOW);
		match.addBot(1, NOW);
		match.start(1, NOW);
		let now = NOW;
		while (match.state !== 'finished' && now < NOW + FASTFOOD.gameMs + 10_000) match.advance((now += 1000));
		expect(match.state).toBe('finished');
		expect(match.winners).toHaveLength(1);
		const winner = match.player(match.winners[0])!;
		expect(winner.bot).toBe(true);
		expect(winner.stars).toBe(6);
		expect(match.log.some((event) => event.type === 'land')).toBe(true);
	});

	it('keeps rules and seats within bounds', () => {
		const match = new FastFoodMatch(1, { tables: 3, plates: 6, bots: true, powers: true }, seeded(1));
		match.join(1, 'P1', '', NOW);
		match.addBot(1, NOW);
		match.addBot(1, NOW);
		expect(refusal(() => match.addBot(1, NOW))).toBe('table_full');
		match.setRules(1, { tables: 2, plates: 4, bots: true, powers: true });
		expect(match.players).toHaveLength(2);
		expect(match.players.every((player) => player.seat < 2)).toBe(true);
		expect(refusal(() => match.setRules(2, { tables: 3, plates: 6, bots: true, powers: true }))).toBe('not_host');
	});

	it('moves a plate in the browser as the server does', () => {
		const match = game(6, false);
		let now = go();
		match.drop(1, now);
		now = fallTo(match, 1, 0.6, now);
		const each = plate(match, 1);
		const ahead = fastFoodFly(each.food, each.y, each.v, 300, false, false);
		match.advance(now + 300);
		expect(ahead.y).toBeCloseTo(plate(match, 1).y, 9);
	});
});

describe('Fast Food tables', () => {
	const alice = { id: 1, name: 'Alice', look: 'hd-180-1' };
	const bob = { id: 2, name: 'Bob', look: 'hd-600-1' };

	it('creates, joins, plays with a robot and records the result', () => {
		const results: unknown[] = [];
		const tables = new FastFoodTables(seeded(3), (result) => results.push(result));
		let view = tables.act(alice, 'create', { rules: { tables: 3, plates: 3, bots: true, powers: false } }, NOW);
		const id = view.game!.id;
		expect(view.game!.youAreHost).toBe(true);
		view = tables.act(bob, 'join', { gameId: id }, NOW);
		expect(view.game!.players.map((player) => player.name)).toEqual(['Alice', 'Bob']);
		expect(view.game!.youAreHost).toBe(false);
		expect(refusal(() => tables.act(bob, 'start', {}, NOW))).toBe('not_host');
		tables.act(alice, 'bot', {}, NOW);
		tables.act(alice, 'start', {}, NOW);

		// Both humans keep asking; the robot wins in the end.
		let now = NOW;
		while (tables.view(alice, now).game!.state !== 'finished' && now < NOW + FASTFOOD.gameMs + 10_000) {
			now += 1000;
			tables.view(bob, now);
		}
		const end = tables.view(alice, now).game!;
		expect(end.state).toBe('finished');
		expect(results).toHaveLength(1);
		expect(tables.open()).toBe(0);
	});

	it('takes a player out who stopped asking, and closes a game without humans', () => {
		const tables = new FastFoodTables(seeded(3));
		const id = tables.act(alice, 'create', {}, NOW).game!.id;
		tables.act(bob, 'join', { gameId: id }, NOW);
		expect(tables.view(bob, NOW + 30_000).game!.players.map((player) => player.name)).toEqual(['Bob']);
		tables.act(bob, 'leave', {}, NOW + 30_000);
		expect(tables.view(alice, NOW + 30_000).games).toEqual([]);
	});

	it('lets go who has no table any more when the host takes one away', () => {
		const tables = new FastFoodTables(seeded(3));
		const id = tables.act(alice, 'create', { rules: { tables: 3 } }, NOW).game!.id;
		tables.act({ id: 3, name: 'Cid', look: '' }, 'join', { gameId: id }, NOW);
		tables.act(bob, 'join', { gameId: id }, NOW);
		tables.act(alice, 'rules', { rules: { tables: 2 } }, NOW);
		expect(tables.view(bob, NOW).game).toBeNull();
		expect(tables.open()).toBe(0);
		tables.act(alice, 'rules', { rules: { tables: 3 } }, NOW);
		expect(tables.open()).toBe(1);
		expect(tables.act(bob, 'join', { gameId: id }, NOW).game!.players.some((player) => player.you)).toBe(true);
	});

	it('counts a game left in the middle as lost, but not one left at once or never played', () => {
		const leaveAfter = (ms: number, drops: boolean) => {
			const results: FastFoodResult[] = [];
			const tables = new FastFoodTables(seeded(3), (result) => results.push(result));
			tables.act(alice, 'create', { rules: { tables: 2 } }, NOW);
			tables.act(bob, 'join', { gameId: 1 }, NOW);
			tables.act(alice, 'start', {}, NOW);
			tables.view(alice, go() + STEP);
			if (drops) tables.act(bob, 'drop', {}, go() + STEP);
			tables.view(alice, go() + ms);
			tables.act(bob, 'leave', {}, go() + ms);
			return results;
		};
		expect(leaveAfter(12_000, true)).toEqual([{ players: [{ id: bob.id, won: false, stars: 0 }] }]);
		expect(leaveAfter(5000, true)).toEqual([]);
		expect(leaveAfter(12_000, false)).toEqual([]);
	});

	it('writes down a game that ended while a player was gone, for that player too', () => {
		const results: FastFoodResult[] = [];
		const tables = new FastFoodTables(seeded(3), (result) => results.push(result));
		tables.act(alice, 'create', { rules: { tables: 2 } }, NOW);
		tables.act(bob, 'join', { gameId: 1 }, NOW);
		tables.act(alice, 'start', {}, NOW);
		// Nobody is heard from during the last seconds; then Alice asks again.
		let now = NOW;
		for (const end = go() + FASTFOOD.gameMs - 5000; now < end; now += 1000) for (const each of [alice, bob]) tables.view(each, now);
		tables.view(alice, now + 25_000);
		expect(results.flatMap((result) => result.players.map((player) => player.id)).sort()).toEqual([alice.id, bob.id]);
	});
});
