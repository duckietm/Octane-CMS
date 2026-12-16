import { describe, expect, it } from 'vitest';
import { readRules, readTrade } from './exchange';

const formOf = (fields: Record<string, string>) => {
	const form = new FormData();
	for (const [key, value] of Object.entries(fields)) form.set(key, value);
	return form;
};

describe('readTrade', () => {
	it('reads a buy or a sell with whole amounts', () => {
		expect(readTrade(formOf({ side: 'buy', amountIn: '500', minOut: '4' }))).toEqual({ side: 'buy', amountIn: 500, minOut: 4 });
		expect(readTrade(formOf({ side: 'sell', amountIn: '10', minOut: '900' }))).toEqual({ side: 'sell', amountIn: 10, minOut: 900 });
	});

	it('refuses another side, fractions, zero and amounts past the limit', () => {
		for (const fields of [
			{ side: 'steal', amountIn: '5', minOut: '1' },
			{ side: 'buy', amountIn: '1.5', minOut: '1' },
			{ side: 'buy', amountIn: '5', minOut: '0' },
			{ side: 'buy', amountIn: '3000000000', minOut: '1' },
			{ side: 'buy', amountIn: '', minOut: '1' }
		])
			expect(readTrade(formOf(fields))).toBeNull();
	});
});

describe('readRules', () => {
	const good = { enabled: 'on', target: '100', floor: '50', ceiling: '200', fee: '1.5', drift: '10', dailyLimit: '1000', depth: '10000' };

	it('turns percentages into basis points', () => {
		expect(readRules(formOf(good))).toEqual({ enabled: true, target: 100, floor: 50, ceiling: 200, feeBps: 150, driftBps: 1000, dailyLimit: 1000, depth: 10000, resetToTarget: false });
	});

	it('needs the target between the floor and the ceiling', () => {
		expect(readRules(formOf({ ...good, floor: '120' }))).toBe('The floor must be below the target, and the target below the ceiling.');
	});

	it('refuses a fee above 20 percent, an empty field and a shallow pool', () => {
		expect(typeof readRules(formOf({ ...good, fee: '25' }))).toBe('string');
		expect(typeof readRules(formOf({ ...good, target: '' }))).toBe('string');
		expect(typeof readRules(formOf({ ...good, depth: '10' }))).toBe('string');
	});
});
