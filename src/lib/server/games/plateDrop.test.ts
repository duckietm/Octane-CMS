import { describe, expect, it } from 'vitest';
import { fastestFlight, fly, PHYSICS } from '#lib/games/plateDrop.ts';
import { PlateDropTables, Refusal, type Finished } from './plateDrop';

const ana = { id: 1, name: 'Ana', look: 'hd-1' };
const ben = { id: 2, name: 'Ben', look: 'hd-2' };
/** Always the first dish (soup), never a late robot. */
const tables = (random = () => 0.5) => new PlateDropTables(random);

/** Drops and lands one dish for a player, opening `open` ms after the drop; returns the time afterwards. */
const serve = (game: PlateDropTables, who: typeof ana, at: number, open: number, other?: typeof ana): number => {
	const ready = game.view(who, at).game!.players.find((player) => player.you)!.dish!.readyIn;
	let now = at + ready;
	game.act(who, 'drop', {}, now);
	now += open;
	game.act(who, 'chute', {}, now);
	for (let i = 0; i < 400; i++) {
		now += 100;
		if (other) game.view(other, now);
		const me = game.view(who, now).game!.players.find((player) => player.you)!;
		if (!me.dish || me.dish.phase === 'ready') break;
	}
	return now;
};

describe('the flight of a dish', () => {
	it('breaks without a parachute and lands softly with one', () => {
		for (const dish of PHYSICS.dishes) {
			expect(fly(dish, 1, 0, 60_000, false, false).v).toBeGreaterThan(PHYSICS.safeSpeed);
			expect(fly(dish, 1, 0, 60_000, true, false).v).toBeLessThanOrEqual(PHYSICS.safeSpeed);
		}
	});

	it('has a last safe moment to open, later with the big parachute', () => {
		for (const dish of PHYSICS.dishes) {
			const normal = fastestFlight(dish, false);
			const late = fly(dish, 1, 0, normal.open + 60, false, false);
			expect(fly(dish, late.y, late.v, 60_000, true, false).v).toBeGreaterThan(PHYSICS.safeSpeed);
			expect(fastestFlight(dish, true).open).toBeGreaterThan(normal.open);
		}
	});

	it('is the same in one go or in pieces (the browser and the server agree)', () => {
		const cake = PHYSICS.dishes[3];
		const once = fly(cake, 1, 0, 600, false, false);
		const first = fly(cake, 1, 0, 300, false, false);
		const second = fly(cake, first.y, first.v, 300, false, false);
		expect(second.y).toBeCloseTo(once.y, 10);
		expect(second.v).toBeCloseTo(once.v, 10);
	});
});

describe('a table', () => {
	it('needs two players, and only the host starts it', () => {
		const game = tables();
		game.act(ana, 'create', {}, 0);
		expect(() => game.act(ana, 'start', {}, 0)).toThrow(Refusal);
		const id = game.view(ben, 0).games[0].id;
		game.act(ben, 'join', { gameId: id }, 0);
		expect(() => game.act(ben, 'start', {}, 0)).toThrowError('not_host');
		expect(game.act(ana, 'start', {}, 0).game!.state).toBe('countdown');
		expect(game.view(ana, PHYSICS.countdownMs + 20).game!.state).toBe('playing');
	});

	it('refuses a full table and a game that started', () => {
		const game = tables();
		game.act(ana, 'create', { rules: { seats: 2, dishes: 3, robots: true, powers: true } }, 0);
		game.act(ana, 'robot', {}, 0);
		const id = game.view(ben, 0).games[0].id;
		expect(() => game.act(ben, 'join', { gameId: id }, 0)).toThrowError('full');
		game.act(ana, 'start', {}, 0);
		expect(() => game.act(ben, 'join', { gameId: id }, 10)).toThrowError('started');
	});

	it('ignores a drop before the dish is ready and a second parachute', () => {
		const game = tables();
		game.act(ana, 'create', {}, 0);
		game.act(ana, 'robot', {}, 0);
		game.act(ana, 'start', {}, 0);
		const start = PHYSICS.countdownMs;
		expect(game.act(ana, 'drop', {}, start - 500).game!.state).toBe('countdown');
		const dropped = game.act(ana, 'drop', {}, start + 40).game!.players.find((player) => player.you)!;
		expect(dropped.dish!.phase).toBe('falling');
		game.act(ana, 'chute', {}, start + 200);
		expect(game.act(ana, 'chute', {}, start + 300).game!.players.find((player) => player.you)!.dish!.phase).toBe('chute');
	});

	it('counts a soft landing, breaks a dish that never opened, and ends at the agreed number', () => {
		const results: Finished[] = [];
		const game = tables();
		game.onFinish = (result) => results.push(result);
		game.act(ana, 'create', { rules: { seats: 2, dishes: 3, robots: false, powers: false } }, 0);
		game.act(ben, 'join', { gameId: game.view(ben, 0).games[0].id }, 0);
		game.act(ana, 'start', {}, 0);
		let now = PHYSICS.countdownMs + 40;

		// Ben never opens: his dish breaks.
		game.act(ben, 'drop', {}, now);
		for (let i = 0; i < 3; i++) {
			now = serve(game, ana, now, 200, ben);
			game.view(ben, now);
		}

		const end = game.view(ana, now).game!;
		expect(end.state).toBe('finished');
		expect(end.winner).toBe(ana.id);
		expect(end.players.find((player) => player.id === ben.id)!.broken).toBeGreaterThan(0);
		expect(results).toEqual([{ winner: ana.id, players: expect.arrayContaining([expect.objectContaining({ id: ana.id, served: 3 })]) }]);
	});

	it('lets robots play a whole game by themselves once a player watches', () => {
		const game = tables(Math.random);
		game.act(ana, 'create', { rules: { seats: 3, dishes: 3, robots: true, powers: true } }, 0);
		game.act(ana, 'robot', {}, 0);
		game.act(ana, 'robot', {}, 0);
		game.act(ana, 'start', {}, 0);
		let now = 0;
		let state = 'countdown';
		while (state !== 'finished' && now < 600_000) {
			now += 400;
			state = game.view(ana, now).game!.state;
		}
		expect(state).toBe('finished');
		expect(game.view(ana, now).game!.winner).toBeLessThan(0);
	});

	it('gives the game to the one who stays, without counting it, and closes an empty table', () => {
		const results: Finished[] = [];
		const game = tables();
		game.onFinish = (result) => results.push(result);
		game.act(ana, 'create', {}, 0);
		game.act(ben, 'join', { gameId: game.view(ben, 0).games[0].id }, 0);
		game.act(ana, 'start', {}, 0);
		game.act(ben, 'leave', {}, 5000);
		expect(game.view(ana, 5000).game!.winner).toBe(ana.id);
		expect(results).toEqual([]);
		game.act(ana, 'leave', {}, 6000);
		expect(game.open()).toBe(0);
	});

	it('takes a player who went silent from the table', () => {
		const game = tables();
		game.act(ana, 'create', {}, 0);
		game.act(ben, 'join', { gameId: game.view(ben, 0).games[0].id }, 0);
		expect(game.view(ana, 60_000).game!.players.map((player) => player.id)).toEqual([ana.id]);
	});

	it('shows a player only their own power', () => {
		// 0.5 picks the pizza and the shield; a perfect landing earns the power.
		const game = tables(() => 0.5);
		game.act(ana, 'create', { rules: { seats: 2, dishes: 8, robots: false, powers: true } }, 0);
		game.act(ben, 'join', { gameId: game.view(ben, 0).games[0].id }, 0);
		game.act(ana, 'start', {}, 0);
		let now = PHYSICS.countdownMs + 40;
		// 0.5 picks the burger: opened at its last safe moment, the landing is perfect.
		now = serve(game, ana, now, fastestFlight(PHYSICS.dishes[2], false).open, ben);
		const power = game.view(ana, now).game!.players.find((player) => player.you)!.power;
		expect(power).toBe('shield');
		expect(game.view(ben, now).game!.players.find((player) => player.id === ana.id)!.power).toBeNull();
	});
});
