import { describe, expect, it } from 'vitest';
import { SPLASHDUEL } from '#lib/games/splashDuel.ts';
import { SplashDuelMatch, SplashDuelRefusal, SplashDuelTables, type SplashDuelResult } from './splashDuel';

const T0 = 1_000_000;
const ANN = { id: 1, name: 'Ann', look: 'hd-1' };
const BOB = { id: 2, name: 'Bob', look: 'hd-2' };
/** No shake, no robot luck: every random number is the middle. */
const still = () => 0.5;

const refused = (run: () => unknown): string => {
	try {
		run();
	} catch (error) {
		if (error instanceof SplashDuelRefusal) return error.code;
		throw error;
	}
	return '';
};

/** Ann and Bob on the plank, the countdown over. */
const duel = (rounds = 2) => {
	const match = new SplashDuelMatch(1, { rounds }, still);
	match.join(ANN.id, ANN.name, ANN.look, T0);
	match.join(BOB.id, BOB.name, BOB.look, T0);
	match.start(ANN.id, T0);
	const now = T0 + SPLASHDUEL.countdownMs + SPLASHDUEL.stepMs;
	match.advance(now);
	for (const player of match.players) player.balance = 0;
	return { match, now, ann: match.player(ANN.id)!, bob: match.player(BOB.id)! };
};

describe('Splash Duel', () => {
	it('starts with two players after a countdown', () => {
		const match = new SplashDuelMatch(1, { rounds: 2 }, still);
		match.join(ANN.id, ANN.name, ANN.look, T0);
		expect(refused(() => match.start(ANN.id, T0))).toBe('not_enough_players');
		match.join(BOB.id, BOB.name, BOB.look, T0);
		expect(refused(() => match.start(BOB.id, T0))).toBe('not_host');
		match.start(ANN.id, T0);
		expect(match.state).toBe('countdown');
		expect(refused(() => match.hit(ANN.id, 1, T0 + 100))).toBe('not_started');
		match.advance(T0 + SPLASHDUEL.countdownMs + SPLASHDUEL.stepMs);
		expect(match.state).toBe('playing');
		expect(match.round).toBe(1);
	});

	it('a swing lands after its windup and pushes the other to its side', () => {
		const { match, now, bob } = duel();
		match.hit(ANN.id, -1, now);
		expect(refused(() => match.hit(ANN.id, -1, now + 10))).toBe('busy');
		match.advance(now + SPLASHDUEL.windupMs - SPLASHDUEL.stepMs);
		expect(bob.push).toBe(0);
		match.advance(now + SPLASHDUEL.windupMs + 300);
		expect(bob.balance).toBeLessThan(-0.2);
		expect(match.log.some((event) => event.type === 'hit' && event.userId === ANN.id)).toBe(true);
	});

	it('a block in time stops the swing and leaves the swinger dizzy', () => {
		const { match, now, ann, bob } = duel();
		match.hit(ANN.id, 1, now);
		match.block(BOB.id, now + SPLASHDUEL.windupMs - 200);
		match.advance(now + SPLASHDUEL.windupMs + 300);
		expect(Math.abs(bob.balance)).toBeLessThan(0.1);
		expect(ann.pose).toBe('stunned');
		expect(match.log.some((event) => event.type === 'blocked')).toBe(true);
		// A block can not be held all the time.
		expect(refused(() => match.block(BOB.id, now + SPLASHDUEL.windupMs + 300))).toBe('not_ready');
	});

	it('a lean grows by itself, and steadying brings it back', () => {
		const { match, now, ann } = duel();
		ann.balance = 0.3;
		match.advance(now + 1000);
		expect(ann.balance).toBeGreaterThan(0.38);
		const leaning = ann.balance;
		match.steady(ANN.id, now + 1000);
		match.advance(now + 1000 + SPLASHDUEL.steadyMs);
		expect(ann.balance).toBeLessThan(leaning - 0.3);
	});

	it('leaning too far is a fall: the other wins the round, then the next round starts', () => {
		const { match, now, ann, bob } = duel();
		bob.balance = 0.95;
		match.advance(now + 1000);
		expect(bob.pose).toBe('fallen');
		expect(ann.wins).toBe(1);
		expect(match.state).toBe('between');
		match.advance(now + 1000 + SPLASHDUEL.betweenMs + SPLASHDUEL.stepMs);
		expect(match.state).toBe('countdown');
		expect(match.round).toBe(2);
		expect(bob.pose).toBe('idle');
		expect(Math.abs(bob.balance)).toBeLessThan(0.1);
	});

	it('the first to win its rounds wins the match', () => {
		const { match, now, bob } = duel(1);
		bob.balance = -0.99;
		match.advance(now + 500);
		expect(match.state).toBe('finished');
		expect(match.winner).toBe(ANN.id);
		expect(match.takeRecord()).toBe(true);
		expect(match.takeRecord()).toBe(false);
	});

	it('a round that lasts too long ends with whoever leans furthest', () => {
		const { match, now, ann, bob } = duel(1);
		// Both stood firm all round: the time decides.
		ann.balance = 0.01;
		bob.balance = -0.02;
		match.roundStartedAt = now;
		match.phaseEndsAt = now + 40;
		match.advance(now + 60);
		expect(match.state).toBe('finished');
		expect(match.winner).toBe(ANN.id);
		expect(bob.pose).toBe('fallen');
	});

	it('a player who leaves in the middle hands the match to the other', () => {
		const { match, now } = duel();
		match.leave(BOB.id, now + 100);
		expect(match.state).toBe('finished');
		expect(match.winner).toBe(ANN.id);
	});

	it('the robot plays a whole match against a player who does nothing', () => {
		const tables = new SplashDuelTables(Math.random);
		const results: SplashDuelResult[] = [];
		tables.onFinish = (result) => results.push(result);
		const view = tables.act(ANN, 'robot', { rules: { rounds: 1 } }, T0);
		expect(view.game?.players.map((player) => player.bot)).toEqual([false, true]);
		expect(view.game?.state).toBe('countdown');

		let now = T0;
		while (now < T0 + 120_000 && results.length === 0) {
			now += 1000;
			tables.view(ANN, now);
		}
		expect(results).toEqual([{ players: [{ id: ANN.id, won: false, rounds: 0 }] }]);
	});

	it('lists the games waiting for a player, not those against a robot', () => {
		const tables = new SplashDuelTables(still);
		tables.act(ANN, 'create', {}, T0);
		tables.act({ id: 3, name: 'Cid', look: '' }, 'robot', {}, T0);
		const lobby = tables.view(BOB, T0);
		expect(lobby.games.map((game) => game.host)).toEqual(['Ann']);
		expect(tables.open()).toBe(1);

		const joined = tables.act(BOB, 'join', { gameId: lobby.games[0].id }, T0);
		expect(joined.game?.players.map((player) => player.name)).toEqual(['Ann', 'Bob']);
		expect(refused(() => tables.act({ id: 4, name: 'Dee', look: '' }, 'join', { gameId: lobby.games[0].id }, T0))).toBe('table_full');
	});

	it('a player who stops asking has left', () => {
		const tables = new SplashDuelTables(still);
		tables.act(ANN, 'create', {}, T0);
		tables.act(BOB, 'join', { gameId: 1 }, T0);
		expect(tables.view(BOB, T0 + 30_000).game?.players.map((player) => player.name)).toEqual(['Bob']);
	});
});

describe('Splash Duel badge notes', () => {
	it('tells a player once about the badges given', () => {
		const tables = new SplashDuelTables(still);
		tables.notify(ANN.id, ['SPLASH1']);
		tables.notify(ANN.id, ['SPLASH10']);
		tables.notify(BOB.id, []);
		expect(tables.view(ANN, T0).badges).toEqual(['SPLASH1', 'SPLASH10']);
		expect(tables.view(ANN, T0).badges).toBeUndefined();
		expect(tables.view(BOB, T0).badges).toBeUndefined();
	});
});
